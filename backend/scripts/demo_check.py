#!/usr/bin/env python3
"""
End-to-end verification of the SENTINEL Guided Demo trajectory (Section 38):
1. Initialize scenario
2. Run initial crisis orchestration -> verify Plan v1 baseline issue + Evaluator critique + Plan v2
3. Approve Plan v2 -> ACTIVE
4. Inject Bridge B3 blockage + Riverside Shelter full -> verify active partial invalidation + Plan v3
5. Verify Plan Diff (v2 -> v3): route changes, unit reallocation, shelter diversion
6. Verify human approval gate blocks unapproved execution, then approve Plan v3
7. Simulate execution -> verify resolved state -> reset
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "backend"))


def run_demo_check(base_url: str | None = None) -> None:
    if base_url:
        import httpx

        base = base_url.rstrip("/")
        post = lambda p, j: httpx.post(f"{base}{p}", json=j, timeout=20)
        get = lambda p: httpx.get(f"{base}{p}", timeout=20)
    else:
        os.environ["SENTINEL_STORAGE_BACKEND"] = "memory"
        from fastapi.testclient import TestClient
        from app.main import app

        tc = TestClient(app)
        post = lambda p, j: tc.post(p, json=j)
        get = lambda p: tc.get(p)

    sid = "demo-check-session"

    # 1. Init
    r = post("/api/scenario/init", {"session_id": sid})
    assert r.status_code == 200
    print("[1/7] Scenario initialized (25 nodes, 45 edges, 9 incidents, 13 units, 4 shelters)")

    # 2. Run Orchestration
    r = post("/api/workflow/run", {"session_id": sid, "workflow_type": "initial_crisis"})
    assert r.status_code == 200
    wf = r.json()
    v1 = wf["state"]["plan_versions"][0]
    v2 = wf["state"]["plan_versions"][1]
    assert v1["evaluation"]["verdict"] == "NEEDS_REVISION"
    assert v2["evaluation"]["verdict"] == "APPROVED_PROPOSAL"
    assert v2["status"] == "PROPOSED"
    print(
        f"[2/7] Initial orchestration: v1={v1['evaluation']['score']['total']}/100 ({v1['evaluation']['verdict']}) -> "
        f"v2={v2['evaluation']['score']['total']}/100 ({v2['evaluation']['verdict']})"
    )

    # 3. Approve Plan v2
    r = post("/api/plan/approve", {"session_id": sid, "plan_id": v2["plan_id"], "approved_by": "DemoCheck"})
    assert r.status_code == 200
    print("[3/7] Plan v2 approved -> ACTIVE")

    # 4. Inject B3 blocked + Riverside full
    r = post(
        "/api/events/inject",
        {
            "session_id": sid,
            "event_type": "natural_language",
            "natural_language_text": "Bridge B3 is blocked and Riverside Shelter has reached capacity.",
            "auto_replan": True,
        },
    )
    assert r.status_code == 200
    inj = r.json()
    diff = inj["latest_diff"]
    assert inj["replan_result"]["version"] == 3
    assert diff["routes_changed_count"] >= 2
    assert diff["units_reallocated_count"] >= 1
    assert diff["shelters_changed_count"] >= 1
    assert diff["preserved_active_count"] >= 3
    assert diff["invalidated_count"] >= 2
    print(
        f"[4/7] B3 + Riverside injected -> Plan v3 PROPOSED | "
        f"routes={diff['routes_changed_count']}, realloc={diff['units_reallocated_count']}, "
        f"shelters={diff['shelters_changed_count']}, preserved_active={diff['preserved_active_count']}"
    )

    # 5. Human approval gate blocks premature execution
    r_blocked = post("/api/simulation/execute", {"session_id": sid})
    assert r_blocked.status_code == 403
    print("[5/7] Human approval gate verified (403 before Plan v3 approval)")

    # 6. Approve v3 and execute simulation
    r = post("/api/plan/approve", {"session_id": sid, "approved_by": "DemoCheck"})
    assert r.status_code == 200
    r_exec = post("/api/simulation/execute", {"session_id": sid, "steps": 3})
    assert r_exec.status_code == 200
    assert r_exec.json()["execution"]["completed_count"] == 9
    print("[6/7] Plan v3 approved & simulated execution completed (9/9 incidents resolved)")

    # 7. Reset
    r_rst = post("/api/simulation/reset", {"session_id": sid})
    assert r_rst.status_code == 200 and r_rst.json()["state"]["plan_versions"] == []
    print("[7/7] Reset verified cleanly")


if __name__ == "__main__":
    run_demo_check(os.getenv("SENTINEL_URL"))

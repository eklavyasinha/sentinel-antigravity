from __future__ import annotations

import os

os.environ["SENTINEL_STORAGE_BACKEND"] = "memory"

from fastapi.testclient import TestClient
from app.main import app


client = TestClient(app)


def test_full_api_demo_and_orchestration_workflow():
    # 1. Health check
    h = client.get("/api/health")
    assert h.status_code == 200
    h_data = h.json()
    assert h_data["status"] == "ok"
    assert h_data["retrieval_mode"] == "bm25"
    assert h_data["llm"]["default_execution_mode"] in ("RULES", "REPLAY", "HYBRID")

    sid = "api-demo-session"
    # 2. Init scenario
    init_res = client.post("/api/scenario/init", json={"session_id": sid})
    assert init_res.status_code == 200
    assert init_res.json()["state"]["session_id"] == sid

    # 3. Run initial crisis multi-agent orchestration (v1 -> critique -> v2)
    wf = client.post("/api/workflow/run", json={"session_id": sid, "workflow_type": "initial_crisis"})
    assert wf.status_code == 200
    wf_data = wf.json()
    assert wf_data["workflow_result"]["v1_score"] < 80.0
    assert wf_data["workflow_result"]["v2_score"] >= 95.0

    state = wf_data["state"]
    assert len(state["plan_versions"]) == 2
    assert state["plan_versions"][0]["evaluation"]["verdict"] == "NEEDS_REVISION"
    assert state["plan_versions"][1]["status"] == "PROPOSED"
    assert state["plan_versions"][1]["evaluation"]["verdict"] == "APPROVED_PROPOSAL"
    assert len(state["messages"]) >= 6
    assert len(state["tool_calls"]) >= 6
    assert len(state["retrieved_chunks"]) >= 3
    assert state["briefing"]["is_simulated"] is True

    # 4. Human approval gate prevents execution before approval
    blocked_exec = client.post("/api/simulation/execute", json={"session_id": sid})
    assert blocked_exec.status_code == 403

    # 5. Approve Plan v2 -> ACTIVE
    apr1 = client.post("/api/plan/approve", json={"session_id": sid, "approved_by": "Judge-Test"})
    assert apr1.status_code == 200
    assert apr1.json()["state"]["active_plan_id"] == wf_data["workflow_result"]["v2_plan_id"]

    # 6. Inject natural-language crisis: Bridge B3 blocked + Riverside Shelter capacity reached
    inj = client.post(
        "/api/events/inject",
        json={
            "session_id": sid,
            "event_type": "natural_language",
            "natural_language_text": "Bridge B3 is blocked and Riverside Shelter has reached capacity.",
            "auto_replan": True,
        },
    )
    assert inj.status_code == 200
    inj_data = inj.json()
    assert len(inj_data["applied_events"]) == 2
    assert inj_data["replan_result"]["version"] == 3
    assert inj_data["latest_diff"]["routes_changed_count"] >= 2
    assert inj_data["latest_diff"]["units_reallocated_count"] >= 1
    assert inj_data["latest_diff"]["shelters_changed_count"] >= 1

    # 7. Fresh human approval required before executing Plan v3
    blocked_exec_v3 = client.post("/api/simulation/execute", json={"session_id": sid})
    assert blocked_exec_v3.status_code == 403

    # 8. Approve Plan v3 -> Simulated Execution succeeds
    apr2 = client.post("/api/plan/approve", json={"session_id": sid, "approved_by": "Judge-Test"})
    assert apr2.status_code == 200
    exec_res = client.post("/api/simulation/execute", json={"session_id": sid, "steps": 3})
    assert exec_res.status_code == 200
    assert exec_res.json()["execution"]["completed_count"] == 9
    assert exec_res.json()["state"]["execution_status"] == "completed"

    # 9. Knowledge endpoints
    docs = client.get("/api/knowledge/documents")
    assert docs.status_code == 200
    assert docs.json()["count"] == 10
    kq = client.post("/api/knowledge/query", json={"query": "Bridge B3 detour", "top_k": 3})
    assert kq.status_code == 200
    assert len(kq.json()["chunks"]) >= 1

    # 10. Reset restores pristine state
    rst = client.post("/api/simulation/reset", json={"session_id": sid})
    assert rst.status_code == 200
    assert rst.json()["state"]["plan_versions"] == []
    assert rst.json()["state"]["tick"] == 0


def test_api_session_isolation_and_error_handling():
    client.post("/api/scenario/init", json={"session_id": "iso-1"})
    client.post("/api/scenario/init", json={"session_id": "iso-2"})

    client.post("/api/workflow/run", json={"session_id": "iso-1", "workflow_type": "initial_crisis"})
    s1 = client.get("/api/scenario/state?session_id=iso-1").json()["state"]
    s2 = client.get("/api/scenario/state?session_id=iso-2").json()["state"]
    assert len(s1["plan_versions"]) == 2
    assert len(s2["plan_versions"]) == 0

    bad_ev = client.post(
        "/api/events/inject",
        json={"session_id": "iso-2", "event_type": "natural_language", "natural_language_text": "hello world random"},
    )
    assert bad_ev.status_code == 400

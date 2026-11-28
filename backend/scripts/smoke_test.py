#!/usr/bin/env python3
from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT / "backend"))


def run_in_process() -> None:
    os.environ["SENTINEL_STORAGE_BACKEND"] = "memory"
    from fastapi.testclient import TestClient
    from app.main import app

    client = TestClient(app)
    r_health = client.get("/api/health")
    assert r_health.status_code == 200
    health = r_health.json()
    assert health["status"] == "ok"
    print(f"[SMOKE] /api/health OK | mode={health['llm']['default_execution_mode']}")

    r_ws = client.get("/api/workspace?session_id=smoke-sess")
    assert r_ws.status_code == 200
    assert len(r_ws.json()["state"]["agents"]) == 10
    print("[SMOKE] /api/workspace OK | 10 default agents loaded")

    r_root = client.get("/")
    assert r_root.status_code == 200
    print("[SMOKE] / OK")


def run_live(base_url: str) -> None:
    import httpx

    base = base_url.rstrip("/")
    r_health = httpx.get(f"{base}/api/health", timeout=10)
    r_health.raise_for_status()
    print(f"[SMOKE LIVE] {base}/api/health OK")
    r_ws = httpx.get(f"{base}/api/workspace?session_id=smoke-live", timeout=10)
    r_ws.raise_for_status()
    print("[SMOKE LIVE] /api/workspace OK")
    r_root = httpx.get(f"{base}/", timeout=10)
    r_root.raise_for_status()
    print("[SMOKE LIVE] / OK")


if __name__ == "__main__":
    live_url = os.getenv("SENTINEL_URL")
    if live_url:
        run_live(live_url)
    else:
        run_in_process()

#!/usr/bin/env python3
"""
Smoke test script for SENTINEL backend API & SPA serving.
Can run either against an in-process FastAPI TestClient or a live base URL via SENTINEL_URL.
"""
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
    assert r_health.status_code == 200, f"Health failed: {r_health.text}"
    health = r_health.json()
    assert health["status"] == "ok"
    print(f"[SMOKE] /api/health OK | mode={health['llm']['default_execution_mode']} | rag={health['retrieval_mode']}")

    r_docs = client.get("/api/knowledge/documents")
    assert r_docs.status_code == 200 and r_docs.json()["count"] == 10
    print(f"[SMOKE] /api/knowledge/documents OK | count={r_docs.json()['count']}")

    r_init = client.post("/api/scenario/init", json={"session_id": "smoke-sess"})
    assert r_init.status_code == 200
    print("[SMOKE] /api/scenario/init OK")

    r_root = client.get("/")
    assert r_root.status_code == 200
    print(f"[SMOKE] / OK | status={r_root.status_code}")


def run_live(base_url: str) -> None:
    import httpx

    base = base_url.rstrip("/")
    r_health = httpx.get(f"{base}/api/health", timeout=10)
    r_health.raise_for_status()
    health = r_health.json()
    assert health["status"] == "ok"
    print(f"[SMOKE LIVE] {base}/api/health OK | mode={health['llm']['default_execution_mode']}")

    r_docs = httpx.get(f"{base}/api/knowledge/documents", timeout=10)
    r_docs.raise_for_status()
    assert r_docs.json()["count"] == 10
    print("[SMOKE LIVE] /api/knowledge/documents OK")

    r_root = httpx.get(f"{base}/", timeout=10)
    r_root.raise_for_status()
    print("[SMOKE LIVE] / frontend route OK")


if __name__ == "__main__":
    live_url = os.getenv("SENTINEL_URL")
    if live_url:
        run_live(live_url)
    else:
        run_in_process()

from __future__ import annotations

import json
import os
import threading

os.environ["SENTINEL_STORAGE_BACKEND"] = "memory"

from fastapi.testclient import TestClient

from app.core.models import WorkspaceState
from app.core.tools import ToolExecutor
from app.llm.provider import LLMProvider
from app.main import app

client = TestClient(app)


def test_workspace_initialization_and_default_agents():
    sid = "ws-init-test"
    res = client.get(f"/api/workspace?session_id={sid}")
    assert res.status_code == 200
    state = res.json()["state"]
    assert len(state["agents"]) == 10
    for expected in (
        "orchestrator", "general", "research", "coding", "writing",
        "analysis", "planning", "data", "creative", "reviewer",
    ):
        assert expected in state["agents"]
    assert state["execution_mode"] in ("RULES", "HYBRID", "REPLAY")


def test_single_agent_chat_preserves_context_and_isolates_orchestrator():
    sid = "ws-single-agent"
    c_res = client.post(
        "/api/conversations",
        json={"session_id": sid, "mode": "single", "agent_id": "analysis", "title": "Math & Risk"},
    )
    assert c_res.status_code == 200
    cid = c_res.json()["conversation"]["conversation_id"]

    t1 = client.post(
        "/api/chat",
        json={"session_id": sid, "conversation_id": cid, "message": "Calculate (125 * 4) + 50"},
    )
    assert t1.status_code == 200
    msg1 = t1.json()["assistant_message"]
    assert msg1["agent_id"] == "analysis"
    assert len(msg1["tasks"]) == 1
    assert msg1["tasks"][0]["agent_id"] == "analysis"
    assert "550" in msg1["content"]

    # Follow-up in same conversation preserves prior messages
    t2 = client.post(
        "/api/chat",
        json={"session_id": sid, "conversation_id": cid, "message": "Summarize the risks of that approach."},
    )
    assert t2.status_code == 200
    conv = t2.json()["state"]["conversations"][cid]
    assert len(conv["messages"]) == 4


def test_multi_agent_dynamic_routing_and_collaboration():
    sid = "ws-multi-agent"
    c_res = client.post(
        "/api/conversations",
        json={"session_id": sid, "mode": "multi", "agent_id": "orchestrator"},
    )
    cid = c_res.json()["conversation"]["conversation_id"]

    # 1. Simple query should NOT invoke specialist team
    simple = client.post(
        "/api/chat",
        json={"session_id": sid, "conversation_id": cid, "message": "What is 18 * 7?"},
    )
    assert simple.status_code == 200
    tasks_simple = simple.json()["assistant_message"]["tasks"]
    assert len(tasks_simple) == 1
    assert tasks_simple[0]["agent_id"] == "general"

    # 2. Complex multi-domain request invokes multiple specialists + reviewer + handoffs
    complex_res = client.post(
        "/api/chat",
        json={
            "session_id": sid,
            "conversation_id": cid,
            "message": "Research best practices for API testing, analyze the key risks, and create a 4-week roadmap.",
        },
    )
    assert complex_res.status_code == 200
    data = complex_res.json()
    tasks = data["assistant_message"]["tasks"]
    agent_ids = [t["agent_id"] for t in tasks]
    assert "research" in agent_ids
    assert "analysis" in agent_ids
    assert "planning" in agent_ids
    assert "reviewer" in agent_ids
    assert len(data["assistant_message"]["artifact_ids"]) >= 1
    assert any(m["message_type"] == "handoff" for m in data["state"]["agent_messages"])


def test_agent_builder_custom_agent_lifecycle_and_participation():
    sid = "ws-builder-test"
    bad_model = client.post(
        "/api/agents",
        json={
            "session_id": sid,
            "name": "Bad Model Agent",
            "role": "Tester",
            "description": "Tests invalid model rejection.",
            "system_instructions": "Test instructions",
            "model_id": "nonexistent-fake-model",
            "allowed_tools": ["calculator"],
            "capabilities": ["testing"],
        },
    )
    assert bad_model.status_code == 400

    created = client.post(
        "/api/agents",
        json={
            "session_id": sid,
            "name": "FinOps Advisor",
            "role": "Cloud Cost Optimization Specialist",
            "description": "Evaluates cloud spend and unit economics.",
            "system_instructions": "Compute unit economics precisely using calculator.",
            "model_id": "gemini-3.8-flash",
            "allowed_tools": ["calculator", "knowledge_search"],
            "capabilities": ["finops", "cloud_cost"],
            "collaboration_enabled": True,
        },
    )
    assert created.status_code == 200
    ag_id = created.json()["agent"]["agent_id"]
    assert ag_id.startswith("custom-")

    # Multi-agent mode picks up custom agent when capability matches
    chat_res = client.post(
        "/api/chat",
        json={
            "session_id": sid,
            "message": "Evaluate cloud cost and finops strategy for our service.",
        },
    )
    assert chat_res.status_code == 200
    ran_agents = [t["agent_id"] for t in chat_res.json()["assistant_message"]["tasks"]]
    assert ag_id in ran_agents

    # Edit, duplicate, delete custom agent
    upd = client.patch(f"/api/agents/{ag_id}", json={"session_id": sid, "model_id": "gemini-4-neon"})
    assert upd.status_code == 200
    assert upd.json()["agent"]["model_id"] == "gemini-4-neon"

    dup = client.post(f"/api/agents/{ag_id}/duplicate?session_id={sid}")
    assert dup.status_code == 200
    dup_id = dup.json()["agent"]["agent_id"]

    assert client.delete(f"/api/agents/{dup_id}?session_id={sid}").status_code == 200
    assert client.delete(f"/api/agents/general?session_id={sid}").status_code == 400


def test_file_upload_csv_analysis_and_permissions():
    sid = "ws-files-perms"
    up = client.post(
        "/api/files/upload-text",
        json={
            "session_id": sid,
            "filename": "metrics.csv",
            "content": "month,revenue,users\nJan,1000,50\nFeb,1500,75\nMar,2000,100\n",
        },
    )
    assert up.status_code == 200
    fid = up.json()["file"]["file_id"]

    res = client.post(
        "/api/chat",
        json={
            "session_id": sid,
            "message": "Analyze the attached CSV dataset metrics and summarize averages.",
            "file_ids": [fid],
        },
    )
    assert res.status_code == 200
    content = res.json()["assistant_message"]["content"]
    assert "3 rows" in content or "1500" in content

    # Verify strict tool permission enforcement
    ws = WorkspaceState.model_validate(res.json()["state"])
    tools = ToolExecutor(ws, "RUN-PERM", threading.RLock())
    denied, rec = tools.execute("creative", "python_sandbox", {"code": "print(1)"})
    assert "error" in denied
    assert not rec.success
    assert "Permission denied" in rec.error


def test_sse_stream_and_conversation_management():
    sid = "ws-sse-conv"
    r_bad = client.get("/api/chat/stream", params={"session_id": sid, "message": "   "})
    assert r_bad.status_code == 400

    res = client.get(
        "/api/chat/stream",
        params={"session_id": sid, "message": "Calculate 42 * 10"},
    )
    assert res.status_code == 200
    assert "text/event-stream" in res.headers.get("content-type", "")
    assert "event: stage_start" in res.text
    assert "event: done" in res.text

    # Rename and delete conversation
    ws = client.get(f"/api/workspace?session_id={sid}").json()["state"]
    cid = ws["active_conversation_id"]
    ren = client.patch(f"/api/conversations/{cid}", json={"session_id": sid, "title": "Renamed Task"})
    assert ren.status_code == 200
    assert ren.json()["conversation"]["title"] == "Renamed Task"

    # Session isolation check
    other = client.get("/api/workspace?session_id=ws-isolated-other").json()["state"]
    assert cid not in other["conversations"]


def test_llm_provider_timeout_ms_and_honest_modes(monkeypatch):
    monkeypatch.delenv("SENTINEL_LLM_TIMEOUT_SECONDS", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    prov = LLMProvider()
    assert prov.timeout_seconds == 45.0
    assert prov.timeout_ms == 45000
    assert prov.get_health_status()["default_execution_mode"] == "RULES"
    assert not prov.is_live_configured

    monkeypatch.setenv("SENTINEL_LLM_TIMEOUT_SECONDS", "30")
    prov.reload_from_env()
    assert prov.timeout_ms == 30000


def test_llm_provider_single_attempt_no_retry_loop_and_model_propagation(monkeypatch):
    import sys
    from types import SimpleNamespace
    from pydantic import BaseModel

    class _Out(BaseModel):
        answer: str

    calls: list[dict] = []

    class _FakeInteractions:
        def create(self, **kwargs):
            calls.append(kwargs)
            raise TimeoutError("Simulated upstream timeout")

    class _FakeClient:
        def __init__(self, api_key=None, http_options=None):
            self.api_key = api_key
            self.http_options = http_options
            self.interactions = _FakeInteractions()

    fake_genai = SimpleNamespace(Client=_FakeClient)
    monkeypatch.setitem(sys.modules, "google.genai", fake_genai)
    monkeypatch.setitem(sys.modules, "google", SimpleNamespace(genai=fake_genai))
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-123")
    monkeypatch.delenv("SENTINEL_LLM_TIMEOUT_SECONDS", raising=False)

    prov = LLMProvider()
    res = prov.generate_structured(
        task_name="test_timeout_fast_fail",
        prompt="Hello",
        context={"k": "v"},
        schema_cls=_Out,
        model_override="gemini-3.8-flash",
    )
    assert res.success is False
    assert res.mode_used == "RULES"
    assert res.model_name == "gemini-3.8-flash"
    assert "fell back to RULES" in (res.error or "")
    # Must only make 1 attempt (no nested retry loop) and propagate selected model + timeout
    assert len(calls) == 1
    assert calls[0]["model"] == "gemini-3.8-flash"
    assert calls[0]["timeout"] == 45.0
    client_cached = prov._client_cache[2]
    assert client_cached.http_options == {"timeout": 45000, "retry_options": {"attempts": 1}}


def test_model_override_propagation_single_and_multi_agent():
    sid = "ws-model-prop"
    ws = client.get(f"/api/workspace?session_id={sid}").json()["state"]
    assert ws["settings"]["default_model"] == "gemini-2.5-flash"
    assert ws["agents"]["general"]["model_id"] == "gemini-2.5-flash"

    # Updating workspace settings propagates to built-in agents
    upd_set = client.patch(
        "/api/settings",
        json={"session_id": sid, "default_model": "gemini-3.5-flash-lite", "orchestrator_model": "gemini-3.5-flash-lite"},
    )
    assert upd_set.status_code == 200
    assert upd_set.json()["state"]["agents"]["general"]["model_id"] == "gemini-3.5-flash-lite"

    # Single-agent General Assistant with conversation model_override
    c_gen = client.post(
        "/api/conversations",
        json={"session_id": sid, "mode": "single", "agent_id": "general", "model_override": "gemini-3.8-flash"},
    ).json()["conversation"]["conversation_id"]
    r_gen = client.post("/api/chat", json={"session_id": sid, "conversation_id": c_gen, "message": "What is 6 * 7?"})
    assert r_gen.status_code == 200
    assert r_gen.json()["assistant_message"]["model_used"] == "gemini-3.8-flash"

    # Multi-agent orchestration with conversation model_override
    c_multi = client.post(
        "/api/conversations",
        json={"session_id": sid, "mode": "multi", "agent_id": "orchestrator", "model_override": "gemini-3.8-flash"},
    ).json()["conversation"]["conversation_id"]
    r_multi = client.post(
        "/api/chat",
        json={
            "session_id": sid,
            "conversation_id": c_multi,
            "message": "Research multi-agent patterns and create a short implementation plan.",
        },
    )
    assert r_multi.status_code == 200
    msg = r_multi.json()["assistant_message"]
    assert msg["model_used"] == "gemini-3.8-flash"
    assert all(t["model_used"] == "gemini-3.8-flash" for t in msg["tasks"])

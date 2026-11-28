from __future__ import annotations

import json
import queue as _queue
import threading
import uuid
from typing import Any, Generator, Literal, Optional

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.agents.orchestrator import WorkspaceOrchestrator
from app.agents.registry import build_default_agents, create_custom_agent
from app.core.models import (
    Conversation,
    MemoryItem,
    UploadedFile,
    WorkspaceState,
    utc_now_iso,
)
from app.core.tools import get_tool_catalog
from app.llm.provider import get_llm_provider
from app.rag.corpus import WORKSPACE_KNOWLEDGE_CORPUS
from app.rag.retriever import get_retriever
from app.storage.store import StateStore, build_state_store

router = APIRouter(prefix="/api", tags=["sentinel"])
_STORE: StateStore = build_state_store()
_CANCEL_FLAGS: dict[str, threading.Event] = {}
_CANCEL_LOCK = threading.Lock()

SUPPORTED_TEXT_EXTS = {
    ".txt", ".md", ".markdown", ".csv", ".json", ".py", ".ts", ".tsx",
    ".js", ".jsx", ".html", ".css", ".yml", ".yaml", ".log", ".sql",
}
MAX_UPLOAD_BYTES = 2 * 1024 * 1024


def get_store() -> StateStore:
    return _STORE


def _init_workspace(session_id: str) -> WorkspaceState:
    llm_status = get_llm_provider().get_health_status()
    default_model = llm_status.get("model") or "gemini-2.5-flash"
    agents = build_default_agents(default_model=default_model)
    first_conv = Conversation(
        title="Multi-Agent Workspace",
        mode="multi",
        agent_id="orchestrator",
    )
    state = WorkspaceState(
        session_id=session_id,
        conversations={first_conv.conversation_id: first_conv},
        active_conversation_id=first_conv.conversation_id,
        agents=agents,
        execution_mode=llm_status["default_execution_mode"],
    )
    state.settings.default_model = default_model
    state.settings.orchestrator_model = default_model
    return state


def _get_or_init_state(session_id: str) -> WorkspaceState:
    store = get_store()
    with store.session_lock(session_id):
        state = store.get(session_id)
        if state is None:
            state = _init_workspace(session_id)
            store.save(state)
        return state


class CreateConversationReq(BaseModel):
    session_id: str = "default"
    title: Optional[str] = None
    mode: Literal["single", "multi"] = "multi"
    agent_id: str = "orchestrator"
    model_override: Optional[str] = None


class UpdateConversationReq(BaseModel):
    session_id: str = "default"
    title: Optional[str] = None
    model_override: Optional[str] = None


class ChatReq(BaseModel):
    session_id: str = "default"
    conversation_id: Optional[str] = None
    message: str
    file_ids: list[str] = Field(default_factory=list)


class CancelReq(BaseModel):
    session_id: str = "default"


class AgentCreateReq(BaseModel):
    session_id: str = "default"
    name: str = Field(min_length=2, max_length=60)
    role: str = Field(min_length=2, max_length=80)
    description: str = Field(min_length=4, max_length=400)
    system_instructions: str = Field(min_length=4, max_length=4000)
    model_id: str = "gemini-2.5-flash"
    allowed_tools: list[str] = Field(default_factory=list)
    capabilities: list[str] = Field(default_factory=list)
    collaboration_enabled: bool = True
    icon: str = "sparkles"


class AgentUpdateReq(BaseModel):
    session_id: str = "default"
    name: Optional[str] = None
    role: Optional[str] = None
    description: Optional[str] = None
    system_instructions: Optional[str] = None
    model_id: Optional[str] = None
    allowed_tools: Optional[list[str]] = None
    capabilities: Optional[list[str]] = None
    collaboration_enabled: Optional[bool] = None
    icon: Optional[str] = None


class SettingsUpdateReq(BaseModel):
    session_id: str = "default"
    default_model: Optional[str] = None
    orchestrator_model: Optional[str] = None
    allow_parallel_execution: Optional[bool] = None
    max_delegation_depth: Optional[int] = Field(default=None, ge=1, le=5)
    max_iterations: Optional[int] = Field(default=None, ge=1, le=12)
    allow_python_sandbox: Optional[bool] = None


class MemoryCreateReq(BaseModel):
    session_id: str = "default"
    key: str = Field(min_length=1, max_length=80)
    value: str = Field(min_length=1, max_length=1000)
    source_conversation_id: Optional[str] = None


class FileTextUploadReq(BaseModel):
    session_id: str = "default"
    filename: str
    content: str
    content_type: str = "text/plain"
    conversation_id: Optional[str] = None


class KnowledgeQueryReq(BaseModel):
    session_id: str = "default"
    query: str
    top_k: int = Field(default=4, ge=1, le=10)


@router.get("/health")
def health_check() -> dict[str, Any]:
    llm = get_llm_provider().get_health_status()
    return {
        "status": "ok",
        "service": "sentinel-workspace",
        "retrieval_mode": "bm25",
        "llm": llm,
        "tools": [t.model_dump() for t in get_tool_catalog()],
        "sessions_count": len(get_store().list_sessions()),
    }


@router.get("/models")
def list_models() -> dict[str, Any]:
    llm = get_llm_provider()
    return {
        "configured": llm.is_live_configured,
        "default_model": llm.model_name,
        "models": [m.model_dump() for m in llm.list_models()],
    }


@router.get("/tools")
def list_tools() -> dict[str, Any]:
    return {"tools": [t.model_dump() for t in get_tool_catalog()]}


@router.get("/workspace")
def get_workspace(session_id: str = Query(default="default")) -> dict[str, Any]:
    state = _get_or_init_state(session_id)
    return {"state": state.model_dump()}


@router.post("/workspace/reset")
def reset_workspace(session_id: str = Query(default="default")) -> dict[str, Any]:
    store = get_store()
    with store.session_lock(session_id):
        state = _init_workspace(session_id)
        store.save(state)
        return {"state": state.model_dump()}


# ------------------------------------------------------------------
# Conversations
# ------------------------------------------------------------------
@router.post("/conversations")
def create_conversation(req: CreateConversationReq) -> dict[str, Any]:
    if req.model_override:
        try:
            get_llm_provider().validate_model_id(req.model_override)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    store = get_store()
    with store.session_lock(req.session_id):
        state = _get_or_init_state(req.session_id)
        if req.agent_id not in state.agents:
            raise HTTPException(status_code=404, detail=f"Agent '{req.agent_id}' not found.")
        mode = "multi" if req.agent_id == "orchestrator" else req.mode
        conv = Conversation(
            title=req.title or ("New Multi-Agent Task" if mode == "multi" else f"Chat with {state.agents[req.agent_id].name}"),
            mode=mode,
            agent_id=req.agent_id,
            model_override=req.model_override,
        )
        state.conversations[conv.conversation_id] = conv
        state.active_conversation_id = conv.conversation_id
        state.last_updated = utc_now_iso()
        store.save(state)
        return {"conversation": conv.model_dump(), "state": state.model_dump()}


@router.post("/conversations/{conversation_id}/activate")
def activate_conversation(conversation_id: str, session_id: str = Query(default="default")) -> dict[str, Any]:
    store = get_store()
    with store.session_lock(session_id):
        state = _get_or_init_state(session_id)
        if conversation_id not in state.conversations:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        state.active_conversation_id = conversation_id
        store.save(state)
        return {"state": state.model_dump()}


@router.patch("/conversations/{conversation_id}")
def update_conversation(conversation_id: str, req: UpdateConversationReq) -> dict[str, Any]:
    if req.model_override:
        try:
            get_llm_provider().validate_model_id(req.model_override)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    store = get_store()
    with store.session_lock(req.session_id):
        state = _get_or_init_state(req.session_id)
        conv = state.conversations.get(conversation_id)
        if conv is None:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        if req.title is not None and req.title.strip():
            conv.title = req.title.strip()[:100]
        if req.model_override is not None:
            conv.model_override = req.model_override or None
        conv.updated_at = utc_now_iso()
        store.save(state)
        return {"conversation": conv.model_dump(), "state": state.model_dump()}


@router.delete("/conversations/{conversation_id}")
def delete_conversation(conversation_id: str, session_id: str = Query(default="default")) -> dict[str, Any]:
    store = get_store()
    with store.session_lock(session_id):
        state = _get_or_init_state(session_id)
        if conversation_id not in state.conversations:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        state.conversations.pop(conversation_id)
        if state.active_conversation_id == conversation_id:
            if state.conversations:
                state.active_conversation_id = next(iter(state.conversations.keys()))
            else:
                fresh = Conversation(title="Multi-Agent Workspace", mode="multi", agent_id="orchestrator")
                state.conversations[fresh.conversation_id] = fresh
                state.active_conversation_id = fresh.conversation_id
        store.save(state)
        return {"state": state.model_dump()}


# ------------------------------------------------------------------
# Chat & SSE Streaming
# ------------------------------------------------------------------
def _resolve_conversation(state: WorkspaceState, conversation_id: Optional[str]) -> Conversation:
    cid = conversation_id or state.active_conversation_id
    if cid and cid in state.conversations:
        state.active_conversation_id = cid
        return state.conversations[cid]
    conv = Conversation(title="Multi-Agent Workspace", mode="multi", agent_id="orchestrator")
    state.conversations[conv.conversation_id] = conv
    state.active_conversation_id = conv.conversation_id
    return conv


@router.post("/chat")
def send_chat(req: ChatReq) -> dict[str, Any]:
    if not req.message or not req.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    store = get_store()
    with store.session_lock(req.session_id):
        state = _get_or_init_state(req.session_id)
        conv = _resolve_conversation(state, req.conversation_id)
        orch = WorkspaceOrchestrator(state)
        cancel_ev = threading.Event()
        with _CANCEL_LOCK:
            _CANCEL_FLAGS[req.session_id] = cancel_ev
        try:
            if conv.mode == "single" and conv.agent_id != "orchestrator":
                res = orch.run_single_agent_turn(conv, req.message, file_ids=req.file_ids)
            else:
                res = orch.run_multi_agent_turn(conv, req.message, file_ids=req.file_ids, cancel_event=cancel_ev)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        finally:
            with _CANCEL_LOCK:
                _CANCEL_FLAGS.pop(req.session_id, None)
        store.save(state)
        return {**res, "state": state.model_dump()}


def _sse_frame(event_type: str, data: Any) -> str:
    return f"event: {event_type}\ndata: {json.dumps(data, default=str)}\n\n"


def _stream_generator(
    session_id: str,
    conversation_id: Optional[str],
    message: str,
    file_ids: list[str],
) -> Generator[str, None, None]:
    store = get_store()
    with store.session_lock(session_id):
        try:
            state = _get_or_init_state(session_id)
            conv = _resolve_conversation(state, conversation_id)
            q: _queue.SimpleQueue[Any] = _queue.SimpleQueue()
            orch = WorkspaceOrchestrator(state)
            orch._event_cb = lambda evt, payload: q.put((evt, payload))

            cancel_ev = threading.Event()
            with _CANCEL_LOCK:
                _CANCEL_FLAGS[session_id] = cancel_ev

            result_holder: dict[str, Any] = {}
            err_holder: list[Exception] = []

            def _worker() -> None:
                try:
                    if conv.mode == "single" and conv.agent_id != "orchestrator":
                        out = orch.run_single_agent_turn(conv, message, file_ids=file_ids)
                    else:
                        out = orch.run_multi_agent_turn(conv, message, file_ids=file_ids, cancel_event=cancel_ev)
                    result_holder.update(out)
                except Exception as exc:  # noqa: BLE001
                    err_holder.append(exc)
                finally:
                    with _CANCEL_LOCK:
                        _CANCEL_FLAGS.pop(session_id, None)
                    q.put(("__done__", {}))

            t = threading.Thread(target=_worker, daemon=True)
            t.start()

            timed_out = False
            while True:
                try:
                    evt_type, evt_data = q.get(timeout=180)
                except _queue.Empty:
                    timed_out = True
                    yield _sse_frame("error", {"detail": "Orchestration timed out waiting for agent stages."})
                    break
                if evt_type == "__done__":
                    break
                yield _sse_frame(evt_type, evt_data)

            if timed_out:
                return
            t.join(timeout=5)
            if err_holder:
                raise err_holder[0]

            store.save(state)
            yield _sse_frame("done", {**result_holder, "state": state.model_dump()})
        except Exception as exc:  # noqa: BLE001
            yield _sse_frame("error", {"detail": str(exc)})


@router.get("/chat/stream")
def stream_chat(
    session_id: str = Query(default="default"),
    conversation_id: Optional[str] = Query(default=None),
    message: str = Query(...),
    file_ids: str = Query(default=""),
) -> StreamingResponse:
    if not message or not message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")
    fids = [f.strip() for f in file_ids.split(",") if f.strip()]
    return StreamingResponse(
        _stream_generator(session_id, conversation_id, message, fids),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/chat/cancel")
def cancel_chat(req: CancelReq) -> dict[str, Any]:
    with _CANCEL_LOCK:
        ev = _CANCEL_FLAGS.get(req.session_id)
        if ev is not None:
            ev.set()
            return {"cancelled": True}
    return {"cancelled": False, "note": "No active multi-stage run in progress for this session."}


# ------------------------------------------------------------------
# Agent Directory & Agent Builder
# ------------------------------------------------------------------
@router.get("/agents")
def get_agents(session_id: str = Query(default="default")) -> dict[str, Any]:
    state = _get_or_init_state(session_id)
    return {"agents": list(state.agents.values())}


@router.post("/agents")
def create_agent(req: AgentCreateReq) -> dict[str, Any]:
    try:
        get_llm_provider().validate_model_id(req.model_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    valid_tools = {t.name for t in get_tool_catalog()}
    bad_tools = [t for t in req.allowed_tools if t not in valid_tools]
    if bad_tools:
        raise HTTPException(status_code=400, detail=f"Unknown tool(s): {', '.join(bad_tools)}")

    store = get_store()
    with store.session_lock(req.session_id):
        state = _get_or_init_state(req.session_id)
        agent = create_custom_agent(
            state=state,
            name=req.name,
            role=req.role,
            description=req.description,
            system_instructions=req.system_instructions,
            model_id=req.model_id,
            allowed_tools=req.allowed_tools,
            capabilities=req.capabilities,
            collaboration_enabled=req.collaboration_enabled,
            icon=req.icon,
        )
        store.save(state)
        return {"agent": agent.model_dump(), "state": state.model_dump()}


@router.patch("/agents/{agent_id}")
def update_agent(agent_id: str, req: AgentUpdateReq) -> dict[str, Any]:
    if req.model_id:
        try:
            get_llm_provider().validate_model_id(req.model_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    if req.allowed_tools is not None:
        valid_tools = {t.name for t in get_tool_catalog()}
        bad_tools = [t for t in req.allowed_tools if t not in valid_tools]
        if bad_tools:
            raise HTTPException(status_code=400, detail=f"Unknown tool(s): {', '.join(bad_tools)}")

    store = get_store()
    with store.session_lock(req.session_id):
        state = _get_or_init_state(req.session_id)
        agent = state.agents.get(agent_id)
        if agent is None:
            raise HTTPException(status_code=404, detail=f"Agent '{agent_id}' not found.")
        if req.name is not None:
            agent.name = req.name.strip()
        if req.role is not None:
            agent.role = req.role.strip()
        if req.description is not None:
            agent.description = req.description.strip()
        if req.system_instructions is not None:
            agent.system_instructions = req.system_instructions.strip()
        if req.model_id is not None:
            agent.model_id = req.model_id
        if req.allowed_tools is not None:
            agent.allowed_tools = list(dict.fromkeys(req.allowed_tools))
        if req.capabilities is not None:
            agent.capabilities = [c.strip().lower().replace(" ", "_") for c in req.capabilities if c.strip()]
        if req.collaboration_enabled is not None:
            agent.collaboration_enabled = req.collaboration_enabled
        if req.icon is not None:
            agent.icon = req.icon
        agent.updated_at = utc_now_iso()
        store.save(state)
        return {"agent": agent.model_dump(), "state": state.model_dump()}


@router.post("/agents/{agent_id}/duplicate")
def duplicate_agent(agent_id: str, session_id: str = Query(default="default")) -> dict[str, Any]:
    store = get_store()
    with store.session_lock(session_id):
        state = _get_or_init_state(session_id)
        src = state.agents.get(agent_id)
        if src is None:
            raise HTTPException(status_code=404, detail=f"Agent '{agent_id}' not found.")
        copy = create_custom_agent(
            state=state,
            name=f"{src.name} (Copy)",
            role=src.role,
            description=src.description,
            system_instructions=src.system_instructions,
            model_id=src.model_id,
            allowed_tools=list(src.allowed_tools),
            capabilities=list(src.capabilities),
            collaboration_enabled=src.collaboration_enabled,
            icon=src.icon,
            purpose=src.purpose,
        )
        store.save(state)
        return {"agent": copy.model_dump(), "state": state.model_dump()}


@router.delete("/agents/{agent_id}")
def delete_agent(agent_id: str, session_id: str = Query(default="default")) -> dict[str, Any]:
    store = get_store()
    with store.session_lock(session_id):
        state = _get_or_init_state(session_id)
        ag = state.agents.get(agent_id)
        if ag is None:
            raise HTTPException(status_code=404, detail="Agent not found.")
        if not ag.is_custom:
            raise HTTPException(status_code=400, detail="Default built-in agents cannot be deleted; you can edit or duplicate them.")
        state.agents.pop(agent_id)
        store.save(state)
        return {"state": state.model_dump()}


# ------------------------------------------------------------------
# Settings, Files, Artifacts, Memory, Knowledge
# ------------------------------------------------------------------
@router.patch("/settings")
def update_settings(req: SettingsUpdateReq) -> dict[str, Any]:
    for m in (req.default_model, req.orchestrator_model):
        if m:
            try:
                get_llm_provider().validate_model_id(m)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc))

    store = get_store()
    with store.session_lock(req.session_id):
        state = _get_or_init_state(req.session_id)
        if req.default_model is not None:
            prev_default = state.settings.default_model
            state.settings.default_model = req.default_model
            for ag in state.agents.values():
                if not ag.is_custom and ag.model_id == prev_default:
                    ag.model_id = req.default_model
        if req.orchestrator_model is not None:
            state.settings.orchestrator_model = req.orchestrator_model
        if req.allow_parallel_execution is not None:
            state.settings.allow_parallel_execution = req.allow_parallel_execution
        if req.max_delegation_depth is not None:
            state.settings.max_delegation_depth = req.max_delegation_depth
        if req.max_iterations is not None:
            state.settings.max_iterations = req.max_iterations
        if req.allow_python_sandbox is not None:
            state.settings.allow_python_sandbox = req.allow_python_sandbox
        store.save(state)
        return {"settings": state.settings.model_dump(), "state": state.model_dump()}


@router.post("/files/upload-text")
def upload_text_file(req: FileTextUploadReq) -> dict[str, Any]:
    raw_bytes = req.content.encode("utf-8", errors="replace")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds 2 MB limit.")
    ext = "." + req.filename.rsplit(".", 1)[-1].lower() if "." in req.filename else ".txt"
    if ext == ".pdf":
        raise HTTPException(
            status_code=400,
            detail="Binary PDF parsing requires pypdf/pdfplumber (not installed). Please upload TXT, Markdown, CSV, JSON, or code files.",
        )
    if ext not in SUPPORTED_TEXT_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext}'. Supported text/structured formats: {', '.join(sorted(SUPPORTED_TEXT_EXTS))}.",
        )
    store = get_store()
    with store.session_lock(req.session_id):
        state = _get_or_init_state(req.session_id)
        uf = UploadedFile(
            filename=req.filename.strip(),
            content_type=req.content_type,
            size_bytes=len(raw_bytes),
            extracted_text=req.content,
            summary=f"{req.filename.strip()} ({len(req.content.splitlines())} lines, {len(raw_bytes)} bytes)",
        )
        state.files[uf.file_id] = uf
        if req.conversation_id and req.conversation_id in state.conversations:
            state.conversations[req.conversation_id].attached_file_ids.append(uf.file_id)
        store.save(state)
        return {"file": uf.model_dump(), "state": state.model_dump()}


@router.delete("/files/{file_id}")
def delete_file(file_id: str, session_id: str = Query(default="default")) -> dict[str, Any]:
    store = get_store()
    with store.session_lock(session_id):
        state = _get_or_init_state(session_id)
        state.files.pop(file_id, None)
        for conv in state.conversations.values():
            if file_id in conv.attached_file_ids:
                conv.attached_file_ids.remove(file_id)
        store.save(state)
        return {"state": state.model_dump()}


@router.delete("/artifacts/{artifact_id}")
def delete_artifact(artifact_id: str, session_id: str = Query(default="default")) -> dict[str, Any]:
    store = get_store()
    with store.session_lock(session_id):
        state = _get_or_init_state(session_id)
        state.artifacts.pop(artifact_id, None)
        store.save(state)
        return {"state": state.model_dump()}


@router.post("/memories")
def add_memory(req: MemoryCreateReq) -> dict[str, Any]:
    store = get_store()
    with store.session_lock(req.session_id):
        state = _get_or_init_state(req.session_id)
        mem = MemoryItem(
            key=req.key.strip(),
            value=req.value.strip(),
            source_conversation_id=req.source_conversation_id,
        )
        state.memories.append(mem)
        store.save(state)
        return {"memory": mem.model_dump(), "state": state.model_dump()}


@router.delete("/memories/{memory_id}")
def delete_memory(memory_id: str, session_id: str = Query(default="default")) -> dict[str, Any]:
    store = get_store()
    with store.session_lock(session_id):
        state = _get_or_init_state(session_id)
        state.memories = [m for m in state.memories if m.memory_id != memory_id]
        store.save(state)
        return {"state": state.model_dump()}


@router.post("/knowledge/query")
def query_knowledge(req: KnowledgeQueryReq) -> dict[str, Any]:
    store = get_store()
    with store.session_lock(req.session_id):
        state = _get_or_init_state(req.session_id)
        attached = list(state.files.values())
    chunks = get_retriever().query(req.query, top_k=req.top_k, consumed_by_agent="workspace_query", attached_files=attached)
    return {
        "query": req.query,
        "retrieval_mode": "bm25",
        "chunks": [c.model_dump() for c in chunks],
        "corpus_count": len(WORKSPACE_KNOWLEDGE_CORPUS),
    }

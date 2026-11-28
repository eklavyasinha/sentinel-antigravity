from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


ExecutionMode = Literal["HYBRID", "RULES", "REPLAY"]
TaskStatus = Literal["pending", "running", "completed", "failed", "cancelled"]
ArtifactType = Literal["markdown", "code", "table", "roadmap", "json", "report"]
MessageType = Literal[
    "task_assignment",
    "task_result",
    "handoff",
    "critique",
    "revision_request",
    "synthesis",
    "error",
]


class ReplayMetadata(BaseModel):
    used_replay: bool = False
    model_name: Optional[str] = None
    recorded_at: Optional[str] = None
    label: Optional[str] = None


class ModelInfo(BaseModel):
    id: str
    label: str
    provider: str
    available: bool
    supports_structured: bool = True
    description: str = ""


class ToolDefinition(BaseModel):
    name: str
    description: str
    category: Literal["math", "data", "knowledge", "files", "code", "artifacts", "web"]
    parameters_schema: dict[str, Any] = Field(default_factory=dict)
    requires_approval: bool = False
    available: bool = True
    unavailable_reason: Optional[str] = None


class AgentConfig(BaseModel):
    agent_id: str
    name: str
    role: str
    purpose: str
    description: str
    system_instructions: str
    capabilities: list[str] = Field(default_factory=list)
    model_id: str = "gemini-4-hydrogen"
    allowed_tools: list[str] = Field(default_factory=list)
    collaboration_enabled: bool = True
    is_custom: bool = False
    icon: str = "bot"
    starter_prompts: list[str] = Field(default_factory=list)
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)


class TaskRecord(BaseModel):
    task_id: str = Field(default_factory=lambda: f"TASK-{uuid.uuid4().hex[:8]}")
    parent_task_id: Optional[str] = None
    conversation_id: str
    agent_id: str
    stage_index: int = 0
    description: str
    expected_output: str = ""
    dependencies: list[str] = Field(default_factory=list)
    status: TaskStatus = "pending"
    result_summary: str = ""
    result_data: dict[str, Any] = Field(default_factory=dict)
    error: Optional[str] = None
    tool_calls: list[str] = Field(default_factory=list)
    tool_summaries: list[dict[str, Any]] = Field(default_factory=list)
    duration_ms: float = 0.0
    model_used: Optional[str] = None
    execution_mode: ExecutionMode = "RULES"


class AgentMessage(BaseModel):
    message_id: str = Field(default_factory=lambda: f"MSG-{uuid.uuid4().hex[:8]}")
    run_id: str
    from_agent: str
    to_agent: str
    message_type: MessageType
    task_id: str
    summary: str
    payload: dict[str, Any] = Field(default_factory=dict)
    execution_mode: ExecutionMode = "RULES"
    timestamp: str = Field(default_factory=utc_now_iso)


class ToolCallRecord(BaseModel):
    tool_call_id: str = Field(default_factory=lambda: f"TOOL-{uuid.uuid4().hex[:8]}")
    run_id: str
    agent_id: str
    tool_name: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    success: bool = True
    result_summary: str = ""
    result_data: Any = None
    error: Optional[str] = None
    duration_ms: float = 0.0
    timestamp: str = Field(default_factory=utc_now_iso)


class ActivityEvent(BaseModel):
    event_id: str = Field(default_factory=lambda: f"EVT-{uuid.uuid4().hex[:8]}")
    run_id: str
    conversation_id: Optional[str] = None
    event_type: str
    title: str
    description: str
    agent_id: str = "orchestrator"
    status: Literal["info", "running", "success", "warning", "error"] = "info"
    timestamp: str = Field(default_factory=utc_now_iso)


class Artifact(BaseModel):
    artifact_id: str = Field(default_factory=lambda: f"ART-{uuid.uuid4().hex[:8]}")
    conversation_id: str
    run_id: str
    title: str
    artifact_type: ArtifactType = "markdown"
    content: str
    language: Optional[str] = None
    created_by_agent: str = "orchestrator"
    created_at: str = Field(default_factory=utc_now_iso)


class UploadedFile(BaseModel):
    file_id: str = Field(default_factory=lambda: f"FILE-{uuid.uuid4().hex[:8]}")
    filename: str
    content_type: str = "text/plain"
    size_bytes: int = 0
    extracted_text: str = ""
    summary: str = ""
    uploaded_at: str = Field(default_factory=utc_now_iso)


class KnowledgeDocument(BaseModel):
    document_id: str
    title: str
    category: str
    source: str
    source_type: str = "WORKSPACE_GUIDE"
    tags: list[str] = Field(default_factory=list)
    content: str


class RetrievedChunk(BaseModel):
    chunk_id: str
    document_id: str
    title: str
    source: str
    category: str
    source_type: str
    text: str
    score: float
    matched_terms: list[str] = Field(default_factory=list)
    consumed_by_agent: Optional[str] = None
    query: str
    retrieval_mode: str = "bm25"


class ConversationMessage(BaseModel):
    message_id: str = Field(default_factory=lambda: f"CMSG-{uuid.uuid4().hex[:8]}")
    role: Literal["user", "assistant"]
    agent_id: str = "orchestrator"
    content: str
    model_used: Optional[str] = None
    execution_mode: ExecutionMode = "RULES"
    run_id: Optional[str] = None
    tasks: list[TaskRecord] = Field(default_factory=list)
    tool_calls_count: int = 0
    artifact_ids: list[str] = Field(default_factory=list)
    file_ids: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    timestamp: str = Field(default_factory=utc_now_iso)


class Conversation(BaseModel):
    conversation_id: str = Field(default_factory=lambda: f"CONV-{uuid.uuid4().hex[:8]}")
    title: str = "New Conversation"
    mode: Literal["single", "multi"] = "multi"
    agent_id: str = "orchestrator"
    model_override: Optional[str] = None
    messages: list[ConversationMessage] = Field(default_factory=list)
    attached_file_ids: list[str] = Field(default_factory=list)
    task_context: dict[str, Any] = Field(default_factory=dict)
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)


class MemoryItem(BaseModel):
    memory_id: str = Field(default_factory=lambda: f"MEM-{uuid.uuid4().hex[:8]}")
    key: str
    value: str
    source_conversation_id: Optional[str] = None
    created_at: str = Field(default_factory=utc_now_iso)


class WorkspaceSettings(BaseModel):
    default_model: str = "gemini-4-hydrogen"
    orchestrator_model: str = "gemini-4-hydrogen"
    allow_parallel_execution: bool = True
    max_delegation_depth: int = 3
    max_iterations: int = 6
    allow_python_sandbox: bool = False


class WorkspaceState(BaseModel):
    session_id: str
    conversations: dict[str, Conversation] = Field(default_factory=dict)
    active_conversation_id: Optional[str] = None
    agents: dict[str, AgentConfig] = Field(default_factory=dict)
    files: dict[str, UploadedFile] = Field(default_factory=dict)
    artifacts: dict[str, Artifact] = Field(default_factory=dict)
    tool_calls: list[ToolCallRecord] = Field(default_factory=list)
    agent_messages: list[AgentMessage] = Field(default_factory=list)
    activity: list[ActivityEvent] = Field(default_factory=list)
    memories: list[MemoryItem] = Field(default_factory=list)
    settings: WorkspaceSettings = Field(default_factory=WorkspaceSettings)
    execution_mode: ExecutionMode = "RULES"
    replay_metadata: Optional[ReplayMetadata] = None
    last_updated: str = Field(default_factory=utc_now_iso)

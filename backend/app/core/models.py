from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


ExecutionMode = Literal["LLM", "HYBRID", "RULES", "REPLAY"]
RetrievalMode = Literal["bm25", "tfidf", "embeddings"]
TransportMode = Literal["road", "boat"]
SeverityLevel = Literal["critical", "high", "medium", "low"]
PlanStatus = Literal[
    "DRAFT",
    "NEEDS_REVISION",
    "PROPOSED",
    "ACTIVE",
    "SUPERSEDED",
    "EXECUTING",
    "COMPLETED",
]
AssignmentStatus = Literal[
    "PROPOSED",
    "ACTIVE",
    "INVALIDATED",
    "DISPATCHED",
    "EN_ROUTE",
    "ON_SCENE",
    "COMPLETED",
]
AgentId = Literal[
    "orchestrator",
    "triage",
    "allocator",
    "routing",
    "knowledge",
    "evaluator",
]
AgentStatus = Literal[
    "idle",
    "planning",
    "running",
    "waiting",
    "completed",
    "failed",
    "replanning",
]
MessageType = Literal[
    "task_assignment",
    "task_result",
    "observation",
    "constraint",
    "critique",
    "revision_request",
    "tool_result",
    "knowledge_result",
    "plan_proposal",
    "approval",
    "state_update",
    "error",
]


class District(BaseModel):
    id: str
    name: str
    elevation_profile: str
    flood_exposure: str
    description: str
    bounds: dict[str, float]  # x, y, width, height for SVG backdrop


class GraphNode(BaseModel):
    id: str
    name: str
    district_id: str
    node_type: Literal[
        "junction",
        "depot",
        "hospital",
        "shelter",
        "critical_infra",
        "bridge_approach",
        "flood_zone",
    ]
    x: float
    y: float
    elevation_m: float = 10.0
    is_flooded: bool = False
    metadata: dict[str, Any] = Field(default_factory=dict)


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    name: str
    cost: float
    status: Literal["open", "blocked", "flooded_boat_only", "restricted"] = "open"
    is_bridge: bool = False
    bridge_id: Optional[str] = None
    allowed_modes: list[TransportMode] = Field(default_factory=lambda: ["road", "boat"])
    flood_risk: Literal["low", "moderate", "high", "severe"] = "low"
    notes: str = ""


class FloodZone(BaseModel):
    id: str
    name: str
    district_id: str
    severity: Literal["moderate", "high", "severe"]
    water_level_m: float
    affected_nodes: list[str]
    polygon_points: str


class CityGraph(BaseModel):
    city_name: str = "Nova City"
    width: int = 1000
    height: int = 620
    districts: list[District]
    nodes: list[GraphNode]
    edges: list[GraphEdge]
    flood_zones: list[FloodZone]


class Incident(BaseModel):
    id: str
    title: str
    description: str
    node_id: str
    district_id: str
    severity: SeverityLevel
    priority_score: int = Field(ge=0, le=100)
    urgency: Literal["immediate", "urgent", "standard"]
    required_capability: str
    evacuees: int = 0
    shelter_needed: bool = False
    boat_required: bool = False
    vulnerability_note: str = ""
    status: Literal["open", "assigned", "dispatched", "in_progress", "resolved"] = "open"
    created_at_tick: int = 0


class ResourceUnit(BaseModel):
    id: str
    name: str
    unit_type: str
    home_node_id: str
    current_node_id: str
    capabilities: list[str]
    transport_mode: TransportMode
    capacity: int
    status: Literal[
        "available",
        "assigned",
        "dispatched",
        "en_route",
        "on_scene",
        "unavailable",
    ] = "available"
    assigned_incident_id: Optional[str] = None
    limitations: str = ""


class Shelter(BaseModel):
    id: str
    name: str
    node_id: str
    district_id: str
    capacity: int
    occupied: int
    projected_assigned: int = 0
    status: Literal["open", "full", "unavailable"] = "open"
    accessible_by_road: bool = True
    notes: str = ""

    @property
    def remaining_capacity(self) -> int:
        if self.status != "open":
            return 0
        return max(0, self.capacity - self.occupied)


class RouteResult(BaseModel):
    from_node: str
    to_node: str
    path: list[str] = Field(default_factory=list)
    edge_ids: list[str] = Field(default_factory=list)
    total_cost: float = 0.0
    feasible: bool = False
    uses_bridges: list[str] = Field(default_factory=list)
    mode: TransportMode = "road"
    reason: str = ""


class Assignment(BaseModel):
    assignment_id: str
    incident_id: str
    unit_id: str
    shelter_id: Optional[str] = None
    evacuees_routed: int = 0
    route_to_incident: RouteResult
    route_to_shelter: Optional[RouteResult] = None
    status: AssignmentStatus = "PROPOSED"
    rationale: str = ""
    priority_rank: int = 1
    invalidation_reason: Optional[str] = None


class CritiqueItem(BaseModel):
    code: str
    severity: Literal["critical", "warning", "info"]
    category: str
    message: str
    affected_incident_ids: list[str] = Field(default_factory=list)
    affected_unit_ids: list[str] = Field(default_factory=list)
    affected_shelter_ids: list[str] = Field(default_factory=list)
    affected_edges: list[str] = Field(default_factory=list)
    recommendation: str = ""


class ScoreBreakdown(BaseModel):
    incident_coverage: float = 0.0  # max 30
    route_feasibility: float = 0.0  # max 20
    resource_feasibility: float = 0.0  # max 15
    priority_alignment: float = 0.0  # max 15
    shelter_feasibility: float = 0.0  # max 10
    conflict_prevention: float = 0.0  # max 10
    total: float = 0.0  # max 100
    explanations: dict[str, str] = Field(default_factory=dict)


class EvaluationReport(BaseModel):
    evaluation_id: str
    plan_id: str
    plan_version: int
    verdict: Literal["APPROVED_PROPOSAL", "NEEDS_REVISION"]
    score: ScoreBreakdown
    critiques: list[CritiqueItem] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    passed_checks: list[str] = Field(default_factory=list)
    summary: str = ""
    execution_mode: ExecutionMode = "RULES"
    llm_rationale: Optional[str] = None
    created_at: str = Field(default_factory=utc_now_iso)


class PlanVersion(BaseModel):
    plan_id: str
    version: int
    strategy: Literal["baseline_greedy", "constraint_aware", "replan"]
    status: PlanStatus = "DRAFT"
    trigger_reason: str = ""
    assignments: list[Assignment] = Field(default_factory=list)
    unassigned_incidents: list[str] = Field(default_factory=list)
    shelter_loads: dict[str, int] = Field(default_factory=dict)
    evaluation: Optional[EvaluationReport] = None
    summary: str = ""
    approved_by: Optional[str] = None
    approved_at: Optional[str] = None
    created_at: str = Field(default_factory=utc_now_iso)


class AssignmentDiffItem(BaseModel):
    incident_id: str
    incident_title: str
    change_type: Literal[
        "unchanged",
        "route_changed",
        "unit_reallocated",
        "shelter_changed",
        "newly_covered",
        "invalidated",
        "removed",
    ]
    from_unit_id: Optional[str] = None
    to_unit_id: Optional[str] = None
    from_shelter_id: Optional[str] = None
    to_shelter_id: Optional[str] = None
    from_cost: Optional[float] = None
    to_cost: Optional[float] = None
    from_path: list[str] = Field(default_factory=list)
    to_path: list[str] = Field(default_factory=list)
    reason: str = ""


class PlanDiff(BaseModel):
    from_plan_id: str
    from_version: int
    to_plan_id: str
    to_version: int
    from_score: float
    to_score: float
    score_delta: float
    summary: str
    changes: list[AssignmentDiffItem] = Field(default_factory=list)
    preserved_active_count: int = 0
    invalidated_count: int = 0
    routes_changed_count: int = 0
    units_reallocated_count: int = 0
    shelters_changed_count: int = 0


class AgentMessage(BaseModel):
    message_id: str
    run_id: str
    from_agent: str
    to_agent: str
    message_type: MessageType
    task_id: str
    payload_summary: str
    payload: dict[str, Any] = Field(default_factory=dict)
    timestamp: str = Field(default_factory=utc_now_iso)
    status: Literal["sent", "processed", "failed"] = "processed"
    execution_mode: ExecutionMode = "RULES"
    related_tool_calls: list[str] = Field(default_factory=list)
    parent_message_id: Optional[str] = None


class ToolCallRecord(BaseModel):
    tool_call_id: str
    run_id: str
    agent_id: str
    tool_name: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    result_summary: str
    result: dict[str, Any] = Field(default_factory=dict)
    success: bool = True
    error: Optional[str] = None
    duration_ms: float = 0.0
    timestamp: str = Field(default_factory=utc_now_iso)


class KnowledgeDocument(BaseModel):
    document_id: str
    title: str
    source: str
    category: str
    source_type: Literal["SIMULATED_REFERENCE_NOTE", "FETCHED_SOURCE"] = "SIMULATED_REFERENCE_NOTE"
    content: str
    tags: list[str] = Field(default_factory=list)


class RetrievedChunk(BaseModel):
    chunk_id: str
    document_id: str
    title: str
    source: str
    category: str
    source_type: Literal["SIMULATED_REFERENCE_NOTE", "FETCHED_SOURCE"] = "SIMULATED_REFERENCE_NOTE"
    text: str
    score: float
    matched_terms: list[str] = Field(default_factory=list)
    consumed_by_agent: Optional[str] = None
    query: str = ""
    retrieval_mode: RetrievalMode = "bm25"


class EventLogEntry(BaseModel):
    event_id: str
    run_id: str
    event_type: str
    category: Literal[
        "workflow",
        "agent",
        "tool",
        "knowledge",
        "state",
        "crisis_event",
        "routing",
        "evaluation",
        "approval",
        "execution",
        "error",
    ]
    title: str
    description: str
    actor: str = "system"
    severity: Literal["info", "warning", "critical", "success"] = "info"
    data: dict[str, Any] = Field(default_factory=dict)
    timestamp: str = Field(default_factory=utc_now_iso)


class AgentStateInfo(BaseModel):
    agent_id: AgentId
    name: str
    role: str
    status: AgentStatus = "idle"
    current_task: str = "Standing by"
    last_output_summary: str = ""
    execution_mode: ExecutionMode = "RULES"
    tool_calls_count: int = 0
    messages_sent: int = 0
    updated_at: str = Field(default_factory=utc_now_iso)


class CrisisEventInput(BaseModel):
    event_type: Optional[
        Literal[
            "bridge_blocked",
            "shelter_full",
            "flood_level_increased",
            "additional_incident",
            "unit_unavailable",
            "road_blocked",
            "shelter_unavailable",
            "natural_language",
        ]
    ] = None
    target_id: Optional[str] = None
    natural_language_text: Optional[str] = None
    parameters: dict[str, Any] = Field(default_factory=dict)
    auto_replan: bool = True


class SimulationBriefing(BaseModel):
    internal_briefing: str = ""
    public_advisory_draft: str = ""
    evidence_citations: list[str] = Field(default_factory=list)
    inference_notes: list[str] = Field(default_factory=list)
    uncertainty_notes: list[str] = Field(default_factory=list)
    is_simulated: bool = True


class ApprovalRecord(BaseModel):
    approval_id: str
    plan_id: str
    plan_version: int
    approved_by: str
    notes: str = ""
    timestamp: str = Field(default_factory=utc_now_iso)


class ReplayMetadata(BaseModel):
    used_replay: bool = False
    model_name: Optional[str] = None
    recorded_at: Optional[str] = None
    label: str = ""


class SimulationState(BaseModel):
    session_id: str
    scenario_id: str = "nova_flood_default"
    scenario_name: str = "Nova City River Surge Flood"
    execution_mode: ExecutionMode = "RULES"
    retrieval_mode: RetrievalMode = "bm25"
    replay_metadata: Optional[ReplayMetadata] = None
    tick: int = 0
    workflow_phase: str = "INITIALIZED"
    crisis_started: bool = False
    city_graph: CityGraph
    incidents: list[Incident]
    resources: list[ResourceUnit]
    shelters: list[Shelter]
    plan_versions: list[PlanVersion] = Field(default_factory=list)
    active_plan_id: Optional[str] = None
    proposed_plan_id: Optional[str] = None
    agents: dict[str, AgentStateInfo] = Field(default_factory=dict)
    messages: list[AgentMessage] = Field(default_factory=list)
    tool_calls: list[ToolCallRecord] = Field(default_factory=list)
    retrieved_chunks: list[RetrievedChunk] = Field(default_factory=list)
    events: list[EventLogEntry] = Field(default_factory=list)
    briefing: Optional[SimulationBriefing] = None
    approvals: list[ApprovalRecord] = Field(default_factory=list)
    execution_status: Literal["idle", "awaiting_approval", "ready", "running", "completed"] = "idle"
    last_updated: str = Field(default_factory=utc_now_iso)

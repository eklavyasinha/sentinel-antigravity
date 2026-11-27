export type ExecutionMode = 'LLM' | 'HYBRID' | 'RULES' | 'REPLAY';
export type RetrievalMode = 'bm25' | 'tfidf' | 'embeddings';
export type TransportMode = 'road' | 'boat';
export type SeverityLevel = 'critical' | 'high' | 'medium' | 'low';
export type PlanStatus =
  | 'DRAFT'
  | 'NEEDS_REVISION'
  | 'PROPOSED'
  | 'ACTIVE'
  | 'SUPERSEDED'
  | 'EXECUTING'
  | 'COMPLETED';
export type AssignmentStatus =
  | 'PROPOSED'
  | 'ACTIVE'
  | 'INVALIDATED'
  | 'DISPATCHED'
  | 'EN_ROUTE'
  | 'ON_SCENE'
  | 'COMPLETED';
export type AgentStatus =
  | 'idle'
  | 'planning'
  | 'running'
  | 'waiting'
  | 'completed'
  | 'failed'
  | 'replanning';

export interface District {
  id: string;
  name: string;
  elevation_profile: string;
  flood_exposure: string;
  description: string;
  bounds: { x: number; y: number; width: number; height: number };
}

export interface GraphNode {
  id: string;
  name: string;
  district_id: string;
  node_type:
    | 'junction'
    | 'depot'
    | 'hospital'
    | 'shelter'
    | 'critical_infra'
    | 'bridge_approach'
    | 'flood_zone';
  x: number;
  y: number;
  elevation_m: number;
  is_flooded: boolean;
  metadata: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  name: string;
  cost: number;
  status: 'open' | 'blocked' | 'flooded_boat_only' | 'restricted';
  is_bridge: boolean;
  bridge_id: string | null;
  allowed_modes: TransportMode[];
  flood_risk: 'low' | 'moderate' | 'high' | 'severe';
  notes: string;
}

export interface FloodZone {
  id: string;
  name: string;
  district_id: string;
  severity: 'moderate' | 'high' | 'severe';
  water_level_m: number;
  affected_nodes: string[];
  polygon_points: string;
}

export interface CityGraph {
  city_name: string;
  width: number;
  height: number;
  districts: District[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  flood_zones: FloodZone[];
}

export interface Incident {
  id: string;
  title: string;
  description: string;
  node_id: string;
  district_id: string;
  severity: SeverityLevel;
  priority_score: number;
  urgency: 'immediate' | 'urgent' | 'standard';
  required_capability: string;
  evacuees: number;
  shelter_needed: boolean;
  boat_required: boolean;
  vulnerability_note: string;
  status: 'open' | 'assigned' | 'dispatched' | 'in_progress' | 'resolved';
  created_at_tick: number;
}

export interface ResourceUnit {
  id: string;
  name: string;
  unit_type: string;
  home_node_id: string;
  current_node_id: string;
  capabilities: string[];
  transport_mode: TransportMode;
  capacity: number;
  status: 'available' | 'assigned' | 'dispatched' | 'en_route' | 'on_scene' | 'unavailable';
  assigned_incident_id: string | null;
  limitations: string;
}

export interface Shelter {
  id: string;
  name: string;
  node_id: string;
  district_id: string;
  capacity: number;
  occupied: number;
  projected_assigned: number;
  status: 'open' | 'full' | 'unavailable';
  accessible_by_road: boolean;
  notes: string;
}

export interface RouteResult {
  from_node: string;
  to_node: string;
  path: string[];
  edge_ids: string[];
  total_cost: number;
  feasible: boolean;
  uses_bridges: string[];
  mode: TransportMode;
  reason: string;
}

export interface Assignment {
  assignment_id: string;
  incident_id: string;
  unit_id: string;
  shelter_id: string | null;
  evacuees_routed: number;
  route_to_incident: RouteResult;
  route_to_shelter: RouteResult | null;
  status: AssignmentStatus;
  rationale: string;
  priority_rank: number;
  invalidation_reason: string | null;
}

export interface CritiqueItem {
  code: string;
  severity: 'critical' | 'warning' | 'info';
  category: string;
  message: string;
  affected_incident_ids: string[];
  affected_unit_ids: string[];
  affected_shelter_ids: string[];
  affected_edges: string[];
  recommendation: string;
}

export interface ScoreBreakdown {
  incident_coverage: number;
  route_feasibility: number;
  resource_feasibility: number;
  priority_alignment: number;
  shelter_feasibility: number;
  conflict_prevention: number;
  total: number;
  explanations: Record<string, string>;
}

export interface EvaluationReport {
  evaluation_id: string;
  plan_id: string;
  plan_version: number;
  verdict: 'APPROVED_PROPOSAL' | 'NEEDS_REVISION';
  score: ScoreBreakdown;
  critiques: CritiqueItem[];
  warnings: string[];
  passed_checks: string[];
  summary: string;
  execution_mode: ExecutionMode;
  llm_rationale: string | null;
  created_at: string;
}

export interface PlanVersion {
  plan_id: string;
  version: number;
  strategy: 'baseline_greedy' | 'constraint_aware' | 'replan';
  status: PlanStatus;
  trigger_reason: string;
  assignments: Assignment[];
  unassigned_incidents: string[];
  shelter_loads: Record<string, number>;
  evaluation: EvaluationReport | null;
  summary: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface AssignmentDiffItem {
  incident_id: string;
  incident_title: string;
  change_type:
    | 'unchanged'
    | 'route_changed'
    | 'unit_reallocated'
    | 'shelter_changed'
    | 'newly_covered'
    | 'invalidated'
    | 'removed';
  from_unit_id: string | null;
  to_unit_id: string | null;
  from_shelter_id: string | null;
  to_shelter_id: string | null;
  from_cost: number | null;
  to_cost: number | null;
  from_path: string[];
  to_path: string[];
  reason: string;
}

export interface PlanDiff {
  from_plan_id: string;
  from_version: number;
  to_plan_id: string;
  to_version: number;
  from_score: number;
  to_score: number;
  score_delta: number;
  summary: string;
  changes: AssignmentDiffItem[];
  preserved_active_count: number;
  invalidated_count: number;
  routes_changed_count: number;
  units_reallocated_count: number;
  shelters_changed_count: number;
}

export interface AgentMessage {
  message_id: string;
  run_id: string;
  from_agent: string;
  to_agent: string;
  message_type: string;
  task_id: string;
  payload_summary: string;
  payload: Record<string, unknown>;
  timestamp: string;
  status: string;
  execution_mode: ExecutionMode;
  related_tool_calls: string[];
  parent_message_id: string | null;
}

export interface ToolCallRecord {
  tool_call_id: string;
  run_id: string;
  agent_id: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  result_summary: string;
  result: Record<string, unknown>;
  success: boolean;
  error: string | null;
  duration_ms: number;
  timestamp: string;
}

export interface RetrievedChunk {
  chunk_id: string;
  document_id: string;
  title: string;
  source: string;
  category: string;
  source_type: 'SIMULATED_REFERENCE_NOTE' | 'FETCHED_SOURCE';
  text: string;
  score: number;
  matched_terms: string[];
  consumed_by_agent: string | null;
  query: string;
  retrieval_mode: RetrievalMode;
}

export interface KnowledgeDocument {
  document_id: string;
  title: string;
  source: string;
  category: string;
  source_type: 'SIMULATED_REFERENCE_NOTE' | 'FETCHED_SOURCE';
  content: string;
  tags: string[];
}

export interface EventLogEntry {
  event_id: string;
  run_id: string;
  event_type: string;
  category: string;
  title: string;
  description: string;
  actor: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  data: Record<string, unknown>;
  timestamp: string;
}

export interface AgentStateInfo {
  agent_id: 'orchestrator' | 'triage' | 'allocator' | 'routing' | 'knowledge' | 'evaluator';
  name: string;
  role: string;
  status: AgentStatus;
  current_task: string;
  last_output_summary: string;
  execution_mode: ExecutionMode;
  tool_calls_count: number;
  messages_sent: number;
  updated_at: string;
}

export interface SimulationBriefing {
  internal_briefing: string;
  public_advisory_draft: string;
  evidence_citations: string[];
  inference_notes: string[];
  uncertainty_notes: string[];
  is_simulated: boolean;
}

export interface ReplayMetadata {
  used_replay: boolean;
  model_name: string | null;
  recorded_at: string | null;
  label: string;
}

export interface SimulationState {
  session_id: string;
  scenario_id: string;
  scenario_name: string;
  execution_mode: ExecutionMode;
  retrieval_mode: RetrievalMode;
  replay_metadata: ReplayMetadata | null;
  tick: number;
  workflow_phase: string;
  crisis_started: boolean;
  city_graph: CityGraph;
  incidents: Incident[];
  resources: ResourceUnit[];
  shelters: Shelter[];
  plan_versions: PlanVersion[];
  active_plan_id: string | null;
  proposed_plan_id: string | null;
  agents: Record<string, AgentStateInfo>;
  messages: AgentMessage[];
  tool_calls: ToolCallRecord[];
  retrieved_chunks: RetrievedChunk[];
  events: EventLogEntry[];
  briefing: SimulationBriefing | null;
  approvals: { approval_id: string; plan_id: string; plan_version: number; approved_by: string; timestamp: string }[];
  execution_status: 'idle' | 'awaiting_approval' | 'ready' | 'running' | 'completed';
  last_updated: string;
}

export interface StateEnvelope {
  state: SimulationState;
  latest_diff: PlanDiff | null;
  baseline_diff: PlanDiff | null;
  workflow_result?: Record<string, unknown>;
  applied_events?: { label: string; description: string; impact: Record<string, unknown> }[];
  replan_result?: Record<string, unknown> | null;
  execution?: Record<string, unknown>;
}

export interface HealthResponse {
  status: string;
  service: string;
  simulation_disclosure: string;
  retrieval_mode: RetrievalMode;
  llm: {
    configured: boolean;
    provider: string;
    model: string | null;
    default_execution_mode: ExecutionMode;
    replay_entries_available: number;
  };
  sessions_count: number;
}

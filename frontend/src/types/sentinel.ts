export type ExecutionMode = 'HYBRID' | 'RULES' | 'REPLAY';
export type ArtifactType = 'markdown' | 'code' | 'table' | 'roadmap' | 'json' | 'report';

export interface ModelInfo {
  id: string;
  label: string;
  provider: string;
  available: boolean;
  supports_structured: boolean;
  description: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  category: string;
  requires_approval: boolean;
  available: boolean;
  unavailable_reason?: string | null;
}

export interface AgentConfig {
  agent_id: string;
  name: string;
  role: string;
  purpose: string;
  description: string;
  system_instructions: string;
  capabilities: string[];
  model_id: string;
  allowed_tools: string[];
  collaboration_enabled: boolean;
  is_custom: boolean;
  icon: string;
  starter_prompts: string[];
  created_at: string;
  updated_at: string;
}

export interface ToolSummary {
  tool_call_id: string;
  tool_name: string;
  success: boolean;
  duration_ms: number;
  result_summary: string;
}

export interface TaskRecord {
  task_id: string;
  parent_task_id?: string | null;
  conversation_id: string;
  agent_id: string;
  stage_index: number;
  description: string;
  expected_output: string;
  dependencies: string[];
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  result_summary: string;
  error?: string | null;
  tool_calls: string[];
  tool_summaries: ToolSummary[];
  duration_ms: number;
  model_used?: string | null;
  execution_mode: ExecutionMode;
}

export interface AgentMessage {
  message_id: string;
  run_id: string;
  from_agent: string;
  to_agent: string;
  message_type: string;
  task_id: string;
  summary: string;
  execution_mode: ExecutionMode;
  timestamp: string;
}

export interface ActivityEvent {
  event_id: string;
  run_id: string;
  conversation_id?: string | null;
  event_type: string;
  title: string;
  description: string;
  agent_id: string;
  status: 'info' | 'running' | 'success' | 'warning' | 'error';
  timestamp: string;
}

export interface Artifact {
  artifact_id: string;
  conversation_id: string;
  run_id: string;
  title: string;
  artifact_type: ArtifactType;
  content: string;
  language?: string | null;
  created_by_agent: string;
  created_at: string;
}

export interface UploadedFile {
  file_id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  extracted_text: string;
  summary: string;
  uploaded_at: string;
}

export interface ConversationMessage {
  message_id: string;
  role: 'user' | 'assistant';
  agent_id: string;
  content: string;
  model_used?: string | null;
  execution_mode: ExecutionMode;
  run_id?: string | null;
  tasks: TaskRecord[];
  tool_calls_count: number;
  artifact_ids: string[];
  file_ids: string[];
  limitations: string[];
  timestamp: string;
}

export interface Conversation {
  conversation_id: string;
  title: string;
  mode: 'single' | 'multi';
  agent_id: string;
  model_override?: string | null;
  messages: ConversationMessage[];
  attached_file_ids: string[];
  task_context: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface MemoryItem {
  memory_id: string;
  key: string;
  value: string;
  source_conversation_id?: string | null;
  created_at: string;
}

export interface WorkspaceSettings {
  default_model: string;
  orchestrator_model: string;
  allow_parallel_execution: boolean;
  max_delegation_depth: number;
  max_iterations: number;
  allow_python_sandbox: boolean;
}

export interface WorkspaceState {
  session_id: string;
  conversations: Record<string, Conversation>;
  active_conversation_id: string | null;
  agents: Record<string, AgentConfig>;
  files: Record<string, UploadedFile>;
  artifacts: Record<string, Artifact>;
  tool_calls: Array<{
    tool_call_id: string;
    agent_id: string;
    tool_name: string;
    success: boolean;
    result_summary: string;
    duration_ms: number;
    timestamp: string;
  }>;
  agent_messages: AgentMessage[];
  activity: ActivityEvent[];
  memories: MemoryItem[];
  settings: WorkspaceSettings;
  execution_mode: ExecutionMode;
  last_updated: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  retrieval_mode: string;
  llm: {
    configured: boolean;
    provider: string;
    model: string | null;
    default_execution_mode: ExecutionMode;
    replay_entries_available: number;
    timeout_seconds: number;
    supported_models: ModelInfo[];
  };
  tools: ToolDefinition[];
  sessions_count: number;
}

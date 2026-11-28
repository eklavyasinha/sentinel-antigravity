import type {
  AgentConfig,
  Conversation,
  ConversationMessage,
  HealthResponse,
  WorkspaceSettings,
  WorkspaceState,
} from '../types/sentinel';

const API_BASE = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let msg = `API error ${res.status}`;
    try {
      const err = await res.json();
      msg = err.detail || err.message || msg;
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const sentinelApi = {
  health: () => request<HealthResponse>('/health'),

  getWorkspace: (sessionId: string) =>
    request<{ state: WorkspaceState }>(`/workspace?session_id=${encodeURIComponent(sessionId)}`),

  resetWorkspace: (sessionId: string) =>
    request<{ state: WorkspaceState }>(`/workspace/reset?session_id=${encodeURIComponent(sessionId)}`, {
      method: 'POST',
    }),

  createConversation: (
    sessionId: string,
    payload: { title?: string; mode: 'single' | 'multi'; agent_id: string; model_override?: string },
  ) =>
    request<{ conversation: Conversation; state: WorkspaceState }>('/conversations', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, ...payload }),
    }),

  activateConversation: (sessionId: string, conversationId: string) =>
    request<{ state: WorkspaceState }>(
      `/conversations/${encodeURIComponent(conversationId)}/activate?session_id=${encodeURIComponent(sessionId)}`,
      { method: 'POST' },
    ),

  updateConversation: (
    sessionId: string,
    conversationId: string,
    payload: { title?: string; model_override?: string },
  ) =>
    request<{ conversation: Conversation; state: WorkspaceState }>(
      `/conversations/${encodeURIComponent(conversationId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ session_id: sessionId, ...payload }),
      },
    ),

  deleteConversation: (sessionId: string, conversationId: string) =>
    request<{ state: WorkspaceState }>(
      `/conversations/${encodeURIComponent(conversationId)}?session_id=${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    ),

  chat: (sessionId: string, conversationId: string, message: string, fileIds: string[] = []) =>
    request<{ user_message: ConversationMessage; assistant_message: ConversationMessage; state: WorkspaceState }>(
      '/chat',
      {
        method: 'POST',
        body: JSON.stringify({
          session_id: sessionId,
          conversation_id: conversationId,
          message,
          file_ids: fileIds,
        }),
      },
    ),

  chatStream: (
    sessionId: string,
    conversationId: string,
    message: string,
    fileIds: string[],
    onStage: (label: string) => void,
  ): Promise<{ user_message: ConversationMessage; assistant_message: ConversationMessage; state: WorkspaceState }> =>
    new Promise((resolve, reject) => {
      const qs = new URLSearchParams({
        session_id: sessionId,
        conversation_id: conversationId,
        message,
        file_ids: fileIds.join(','),
      });
      const es = new EventSource(`${API_BASE}/chat/stream?${qs.toString()}`);

      es.addEventListener('stage_start', (e) => {
        try {
          const d = JSON.parse((e as MessageEvent).data) as { label?: string };
          if (d.label) onStage(d.label);
        } catch {
          // ignore
        }
      });

      es.addEventListener('done', (e) => {
        es.close();
        try {
          resolve(
            JSON.parse((e as MessageEvent).data) as {
              user_message: ConversationMessage;
              assistant_message: ConversationMessage;
              state: WorkspaceState;
            },
          );
        } catch {
          reject(new Error('Failed to parse final SSE response'));
        }
      });

      es.addEventListener('error', (e) => {
        es.close();
        const raw = (e as MessageEvent)?.data;
        if (typeof raw === 'string' && raw.trim()) {
          try {
            const d = JSON.parse(raw) as { detail?: string };
            reject(new Error(d.detail || 'Stream error'));
            return;
          } catch {
            // fall through
          }
        }
        reject(new Error('SSE stream closed'));
      });
    }),

  cancelChat: (sessionId: string) =>
    request<{ cancelled: boolean }>('/chat/cancel', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    }),

  createAgent: (
    sessionId: string,
    payload: {
      name: string;
      role: string;
      description: string;
      system_instructions: string;
      model_id: string;
      allowed_tools: string[];
      capabilities: string[];
      collaboration_enabled: boolean;
      icon: string;
    },
  ) =>
    request<{ agent: AgentConfig; state: WorkspaceState }>('/agents', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, ...payload }),
    }),

  updateAgent: (sessionId: string, agentId: string, payload: Partial<AgentConfig>) =>
    request<{ agent: AgentConfig; state: WorkspaceState }>(`/agents/${encodeURIComponent(agentId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ session_id: sessionId, ...payload }),
    }),

  duplicateAgent: (sessionId: string, agentId: string) =>
    request<{ agent: AgentConfig; state: WorkspaceState }>(
      `/agents/${encodeURIComponent(agentId)}/duplicate?session_id=${encodeURIComponent(sessionId)}`,
      { method: 'POST' },
    ),

  deleteAgent: (sessionId: string, agentId: string) =>
    request<{ state: WorkspaceState }>(
      `/agents/${encodeURIComponent(agentId)}?session_id=${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    ),

  updateSettings: (sessionId: string, settings: Partial<WorkspaceSettings>) =>
    request<{ settings: WorkspaceSettings; state: WorkspaceState }>('/settings', {
      method: 'PATCH',
      body: JSON.stringify({ session_id: sessionId, ...settings }),
    }),

  uploadTextFile: (sessionId: string, filename: string, content: string, conversationId?: string) =>
    request<{ state: WorkspaceState }>('/files/upload-text', {
      method: 'POST',
      body: JSON.stringify({
        session_id: sessionId,
        filename,
        content,
        conversation_id: conversationId,
      }),
    }),

  deleteFile: (sessionId: string, fileId: string) =>
    request<{ state: WorkspaceState }>(
      `/files/${encodeURIComponent(fileId)}?session_id=${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    ),

  deleteArtifact: (sessionId: string, artifactId: string) =>
    request<{ state: WorkspaceState }>(
      `/artifacts/${encodeURIComponent(artifactId)}?session_id=${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    ),

  addMemory: (sessionId: string, key: string, value: string, sourceConversationId?: string) =>
    request<{ state: WorkspaceState }>('/memories', {
      method: 'POST',
      body: JSON.stringify({
        session_id: sessionId,
        key,
        value,
        source_conversation_id: sourceConversationId,
      }),
    }),

  deleteMemory: (sessionId: string, memoryId: string) =>
    request<{ state: WorkspaceState }>(
      `/memories/${encodeURIComponent(memoryId)}?session_id=${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' },
    ),
};

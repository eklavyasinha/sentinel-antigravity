import type { HealthResponse, KnowledgeDocument, PlanDiff, RetrievedChunk, StateEnvelope } from '../types/sentinel';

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

  initScenario: (sessionId: string) =>
    request<StateEnvelope>('/scenario/init', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    }),

  getState: (sessionId: string) =>
    request<StateEnvelope>(`/scenario/state?session_id=${encodeURIComponent(sessionId)}`),

  runWorkflow: (sessionId: string, workflowType: 'initial_crisis' | 'replan' = 'initial_crisis') =>
    request<StateEnvelope>('/workflow/run', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, workflow_type: workflowType }),
    }),

  injectEvent: (
    sessionId: string,
    payload: {
      event_type?: string;
      target_id?: string;
      natural_language_text?: string;
      parameters?: Record<string, unknown>;
      auto_replan?: boolean;
    },
  ) =>
    request<StateEnvelope>('/events/inject', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, auto_replan: true, ...payload }),
    }),

  approvePlan: (sessionId: string, planId?: string, approvedBy = 'Command Operator') =>
    request<StateEnvelope>('/plan/approve', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, plan_id: planId, approved_by: approvedBy }),
    }),

  executeSimulation: (sessionId: string, steps = 3) =>
    request<StateEnvelope>('/simulation/execute', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, steps }),
    }),

  resetSimulation: (sessionId: string) =>
    request<StateEnvelope>('/simulation/reset', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId }),
    }),

  getPlanDiff: (sessionId: string, fromVersion: number, toVersion: number) =>
    request<PlanDiff>(
      `/plan/diff?session_id=${encodeURIComponent(sessionId)}&from_version=${fromVersion}&to_version=${toVersion}`,
    ),

  queryKnowledge: (sessionId: string, query: string, topK = 4) =>
    request<{ query: string; retrieval_mode: string; chunks: RetrievedChunk[]; disclaimer: string }>(
      '/knowledge/query',
      {
        method: 'POST',
        body: JSON.stringify({ session_id: sessionId, query, top_k: topK }),
      },
    ),

  listKnowledgeDocuments: () =>
    request<{ retrieval_mode: string; documents: KnowledgeDocument[]; count: number }>('/knowledge/documents'),
};

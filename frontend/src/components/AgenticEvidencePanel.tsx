import React from 'react';
import { Activity, CheckCircle2, Clock, Shield, Terminal } from 'lucide-react';
import type { SimulationState } from '../types/sentinel';

interface AgenticEvidencePanelProps {
  state: SimulationState;
}

export const AgenticEvidencePanel: React.FC<AgenticEvidencePanelProps> = ({ state }) => {
  const v1 = state.plan_versions.find((p) => p.version === 1);
  const v2 = state.plan_versions.find((p) => p.version === 2);
  const v3 = state.plan_versions.find((p) => p.version === 3);

  const pillars = [
    {
      label: 'Orchestrator Delegation',
      ready: state.messages.some((m) => m.from_agent === 'orchestrator' && m.message_type === 'task_assignment'),
      detail: `${state.messages.filter((m) => m.message_type === 'task_assignment').length} task assignment(s) across specialized agents`,
    },
    {
      label: 'Structured Agent Messages',
      ready: state.messages.length > 0,
      detail: `${state.messages.length} typed AgentMessage records with task_id & tool links`,
    },
    {
      label: 'Deterministic Tool Calls',
      ready: state.tool_calls.length > 0,
      detail: `${state.tool_calls.length} validated tool executions (Dijkstra, allocator, RAG, evaluator)`,
    },
    {
      label: 'BM25 Knowledge Retrieval',
      ready: state.retrieved_chunks.length > 0,
      detail: `${state.retrieved_chunks.length} ranked SIMULATED_REFERENCE_NOTE chunks cited`,
    },
    {
      label: 'Evaluator Critique & Replan',
      ready: Boolean(v1?.evaluation?.verdict === 'NEEDS_REVISION' && v2),
      detail: v1 && v2
        ? `v1 (${v1.evaluation?.score.total}/100 NEEDS_REVISION) → v2 (${v2.evaluation?.score.total}/100 ${v2.evaluation?.verdict})`
        : 'Awaiting initial baseline critique & revision',
    },
    {
      label: 'Adaptive Event Replanning',
      ready: Boolean(v3),
      detail: v3
        ? `Plan v3 (${v3.evaluation?.score.total}/100) adapted to live crisis disruptions`
        : 'Inject Bridge B3 / Shelter event to observe active-plan adaptation',
    },
    {
      label: 'Mandatory Human Approval',
      ready: state.approvals.length > 0,
      detail:
        state.approvals.length > 0
          ? `${state.approvals.length} explicit human operator approval(s) recorded`
          : 'Simulated execution strictly blocked until operator approves PROPOSED plan',
    },
    {
      label: 'Simulated Execution Trace',
      ready: state.execution_status === 'completed',
      detail:
        state.execution_status === 'completed'
          ? 'Completed simulated dispatch across approved assignments'
          : `Current execution state: ${state.execution_status.toUpperCase()}`,
    },
  ];

  return (
    <div className="space-y-3">
      {/* Why Sentinel Is Agentic */}
      <div className="p-2.5 bg-[#080E1A] border border-[#233248] rounded-md space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            Why Sentinel Is Agentic (Live Evidence)
          </span>
          <span className="text-[9.5px] font-mono text-slate-400">Mode: {state.execution_mode}</span>
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          {pillars.map((p) => (
            <div
              key={p.label}
              className={`p-2 rounded border text-xs flex items-start gap-2 ${
                p.ready
                  ? 'bg-emerald-950/15 border-emerald-500/30'
                  : 'bg-[#0B1220] border-[#1E2B40]'
              }`}
            >
              {p.ready ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold text-[11px] text-slate-100">{p.label}</div>
                <div className="text-[10.5px] text-slate-400 leading-snug">{p.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Traceable Event History */}
      <div className="p-2.5 bg-[#080E1A] border border-[#233248] rounded-md space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-mono uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            System &amp; Crisis Event Log ({state.events.length})
          </span>
          <Terminal className="w-3.5 h-3.5 text-slate-500" />
        </div>

        <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-1">
          {[...state.events].reverse().map((evt) => {
            const sevClass =
              evt.severity === 'critical'
                ? 'border-red-500/40 bg-red-950/20'
                : evt.severity === 'warning'
                  ? 'border-amber-500/40 bg-amber-950/20'
                  : evt.severity === 'success'
                    ? 'border-emerald-500/35 bg-emerald-950/15'
                    : 'border-[#1E2B40] bg-[#0B1220]';
            return (
              <div key={evt.event_id} className={`p-2 rounded border text-[11px] ${sevClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">{evt.title}</span>
                  <span className="px-1.5 py-0.5 text-[9px] font-mono bg-[#060A12] text-slate-400 rounded">
                    {evt.category}
                  </span>
                </div>
                <div className="text-slate-300 text-[10.5px] mt-0.5 leading-snug">{evt.description}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

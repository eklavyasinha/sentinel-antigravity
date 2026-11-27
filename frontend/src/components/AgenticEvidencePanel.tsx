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
      detail:
        v1 && v2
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
    <div className="space-y-3.5">
      <div className="p-3 bg-[#F4EFE4]/75 border border-black/[0.07] rounded-[16px] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-mono uppercase tracking-[0.08em] text-[#1C1A17] font-semibold flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-[#FA0E1C]" />
            Why Sentinel Is Agentic
          </span>
          <span className="text-[9.5px] font-mono text-[#6F6A5E]">Mode: {state.execution_mode}</span>
        </div>

        <div className="divide-y divide-black/[0.06] border-t border-black/[0.06]">
          {pillars.map((p) => (
            <div key={p.label} className="py-2 flex items-start gap-2 text-xs">
              {p.ready ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-[#6F6A5E] shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold text-[11px] text-[#1C1A17]">{p.label}</div>
                <div className="text-[10.5px] text-[#46423A] leading-snug">{p.detail}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="p-3 bg-[#F4EFE4]/75 border border-black/[0.07] rounded-[16px] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-mono uppercase tracking-[0.08em] text-[#1C1A17] font-semibold flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#00254D]" />
            Event History ({state.events.length})
          </span>
          <Terminal className="w-3.5 h-3.5 text-[#6F6A5E]" />
        </div>

        <div className="space-y-1.5 max-h-[280px] overflow-y-auto pr-1">
          {[...state.events].reverse().map((evt) => {
            const sevClass =
              evt.severity === 'critical'
                ? 'border-[#FA0E1C]/35 bg-[#FA0E1C]/10'
                : evt.severity === 'warning'
                  ? 'border-amber-600/30 bg-amber-500/12'
                  : evt.severity === 'success'
                    ? 'border-emerald-600/25 bg-emerald-500/10'
                    : 'border-black/[0.07] bg-[#FBF8F1]';
            return (
              <div key={evt.event_id} className={`p-2.5 rounded-[12px] border text-[11px] ${sevClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#1C1A17]">{evt.title}</span>
                  <span className="px-2 py-0.5 text-[9px] font-mono bg-black/[0.06] text-[#46423A] rounded-full">
                    {evt.category}
                  </span>
                </div>
                <div className="text-[#46423A] text-[10.5px] mt-0.5 leading-snug">{evt.description}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, Cpu, ArrowRight, Wrench } from 'lucide-react';
import { SENTINEL_EASE } from '../motion/primitives';
import type { AgentMessage, AgentStateInfo, ToolCallRecord } from '../types/sentinel';

interface AgentGraphProps {
  agents: Record<string, AgentStateInfo>;
  messages: AgentMessage[];
  toolCalls: ToolCallRecord[];
}

const AGENT_POS: Record<string, { x: number; y: number; short: string }> = {
  orchestrator: { x: 230, y: 46, short: 'Orchestrator' },
  triage: { x: 75, y: 158, short: 'Triage' },
  knowledge: { x: 385, y: 158, short: 'Knowledge / RAG' },
  routing: { x: 80, y: 272, short: 'Routing' },
  allocator: { x: 230, y: 272, short: 'Allocator' },
  evaluator: { x: 380, y: 272, short: 'Evaluator' },
};

const STATUS_STYLE: Record<string, { border: string; bg: string; dot: string }> = {
  idle: { border: '#273549', bg: '#0A101C', dot: '#64748B' },
  planning: { border: '#38BDF8', bg: '#091E30', dot: '#38BDF8' },
  running: { border: '#22D3EE', bg: '#08222F', dot: '#22D3EE' },
  replanning: { border: '#F59E0B', bg: '#241808', dot: '#F59E0B' },
  waiting: { border: '#F59E0B', bg: '#1D1509', dot: '#FBBF24' },
  completed: { border: '#10B981', bg: '#07221A', dot: '#10B981' },
  failed: { border: '#EF4444', bg: '#26090D', dot: '#EF4444' },
};

export const AgentGraph: React.FC<AgentGraphProps> = ({ agents, messages, toolCalls }) => {
  const [filterAgent, setFilterAgent] = useState<string>('all');
  const [expandedMsgId, setExpandedMsgId] = useState<string | null>(null);

  const activeEdges = useMemo(() => {
    const map = new Map<string, { from: string; to: string; count: number; latestType: string }>();
    for (const m of messages) {
      if (!AGENT_POS[m.from_agent] || !AGENT_POS[m.to_agent] || m.from_agent === m.to_agent) continue;
      const key = `${m.from_agent}->${m.to_agent}`;
      const existing = map.get(key);
      map.set(key, {
        from: m.from_agent,
        to: m.to_agent,
        count: (existing?.count || 0) + 1,
        latestType: m.message_type,
      });
    }
    return Array.from(map.values());
  }, [messages]);

  const toolMap = useMemo(() => {
    const m: Record<string, ToolCallRecord> = {};
    for (const tc of toolCalls) m[tc.tool_call_id] = tc;
    return m;
  }, [toolCalls]);

  const filteredMessages = useMemo(() => {
    const list = filterAgent === 'all'
      ? messages
      : messages.filter((m) => m.from_agent === filterAgent || m.to_agent === filterAgent);
    return [...list].reverse();
  }, [messages, filterAgent]);

  return (
    <div className="space-y-3">
      {/* Live SVG Coordination Topology */}
      <div className="bg-[#070C17] border border-white/[0.1] rounded-sm p-2.5">
        <div className="flex items-center justify-between px-1 pb-2">
          <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-sky-300 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5" />
            Agent Constellation
          </span>
          <span className="text-[10px] font-mono text-slate-400">
            {messages.length} msgs • {toolCalls.length} tools
          </span>
        </div>

        <svg viewBox="0 0 460 322" className="w-full h-auto bg-[#050912] rounded-sm border border-white/[0.06]">
          {[
            ['orchestrator', 'triage'],
            ['orchestrator', 'knowledge'],
            ['orchestrator', 'routing'],
            ['orchestrator', 'allocator'],
            ['orchestrator', 'evaluator'],
            ['evaluator', 'allocator'],
            ['routing', 'allocator'],
          ].map(([u, v]) => {
            const p1 = AGENT_POS[u];
            const p2 = AGENT_POS[v];
            return (
              <line
                key={`${u}-${v}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="rgba(148,163,184,0.12)"
                strokeWidth={1.2}
              />
            );
          })}

          {activeEdges.map((edge) => {
            const p1 = AGENT_POS[edge.from];
            const p2 = AGENT_POS[edge.to];
            const isCritique = edge.latestType === 'critique' || edge.latestType === 'revision_request';
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;
            return (
              <g key={`${edge.from}->${edge.to}`}>
                <motion.line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={isCritique ? '#F59E0B' : '#38BDF8'}
                  strokeWidth={2}
                  strokeOpacity={0.85}
                  className="animate-route-flow"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.35, ease: SENTINEL_EASE }}
                />
                <circle
                  cx={mx}
                  cy={my}
                  r={8}
                  fill="#09101E"
                  stroke={isCritique ? '#F59E0B' : '#38BDF8'}
                  strokeWidth={1}
                />
                <text
                  x={mx}
                  y={my + 3}
                  textAnchor="middle"
                  className="fill-slate-100 text-[8px] font-mono font-bold"
                >
                  {edge.count}
                </text>
              </g>
            );
          })}

          {Object.entries(AGENT_POS).map(([id, pos]) => {
            const info = agents[id];
            const status = info?.status || 'idle';
            const style = STATUS_STYLE[status] || STATUS_STYLE.idle;
            const selected = filterAgent === id;
            return (
              <g
                key={id}
                transform={`translate(${pos.x}, ${pos.y})`}
                className="cursor-pointer"
                onClick={() => setFilterAgent((prev) => (prev === id ? 'all' : id))}
              >
                <rect
                  x={-58}
                  y={-22}
                  width={116}
                  height={44}
                  rx={3}
                  fill={style.bg}
                  stroke={selected ? '#EAE8E3' : style.border}
                  strokeWidth={selected ? 1.8 : 1.2}
                />
                <circle cx={-45} cy={-7} r={3.6} fill={style.dot} />
                <text x={-36} y={-4} className="fill-[#EAE8E3] text-[9.5px] font-semibold">
                  {pos.short}
                </text>
                <text x={-48} y={12} className="fill-slate-400 text-[7.8px] font-mono uppercase">
                  {status} • {info?.tool_calls_count ?? 0}T
                </text>
                <text x={50} y={12} textAnchor="end" className="fill-sky-300/85 text-[7.5px] font-mono">
                  {info?.execution_mode || 'RULES'}
                </text>
              </g>
            );
          })}
        </svg>

        {filterAgent !== 'all' && (
          <div className="mt-2 flex items-center justify-between px-1 text-[10px] font-mono text-sky-300">
            <span>Filtered: {filterAgent}</span>
            <button type="button" onClick={() => setFilterAgent('all')} className="underline">
              Clear filter
            </button>
          </div>
        )}
      </div>

      {/* Structured Message Stream */}
      <div className="space-y-1.5 max-h-[370px] overflow-y-auto pr-1">
        {filteredMessages.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-400 border border-dashed border-white/[0.1] rounded-sm">
            Launch Orchestration or Guided Demo to trace structured inter-agent messages and tool invocations.
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const expanded = expandedMsgId === msg.message_id;
            const isCritique = msg.message_type === 'critique' || msg.message_type === 'revision_request';
            return (
              <motion.div
                key={msg.message_id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: SENTINEL_EASE }}
                className={`p-2.5 rounded-sm border text-xs ${
                  isCritique
                    ? 'bg-amber-950/20 border-amber-500/35'
                    : 'bg-[#090F1D] border-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <Bot className="w-3 h-3 text-sky-400" />
                    <span className="text-sky-300 font-semibold">{msg.from_agent}</span>
                    <ArrowRight className="w-2.5 h-2.5 text-slate-500" />
                    <span className="text-slate-200 font-semibold">{msg.to_agent}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded-sm text-[9px] font-mono bg-[#111A2C] text-slate-300 border border-white/[0.08]">
                      {msg.message_type}
                    </span>
                    <span className="px-1 py-0.5 rounded-sm text-[9px] font-mono bg-sky-500/10 text-sky-300">
                      {msg.execution_mode}
                    </span>
                  </div>
                </div>
                <p className="text-slate-200 text-[11px] leading-relaxed">{msg.payload_summary}</p>

                {msg.related_tool_calls.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {msg.related_tool_calls.map((tid) => {
                      const tc = toolMap[tid];
                      return (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => setExpandedMsgId(expanded ? null : msg.message_id)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9.5px] font-mono bg-[#0D1627] hover:bg-[#15223B] border border-white/[0.09] rounded-sm text-emerald-300 transition"
                        >
                          <Wrench className="w-2.5 h-2.5" />
                          {tc ? `${tc.tool_name} (${tc.duration_ms}ms)` : tid}
                        </button>
                      );
                    })}
                  </div>
                )}

                {expanded && (
                  <div className="mt-2 pt-2 border-t border-white/[0.07] space-y-1.5">
                    <div className="text-[10px] font-mono text-slate-400">
                      Task: {msg.task_id} • {msg.message_id}
                    </div>
                    {msg.related_tool_calls.map((tid) => {
                      const tc = toolMap[tid];
                      if (!tc) return null;
                      return (
                        <div key={tid} className="p-2 rounded-sm bg-[#050912] border border-white/[0.07] text-[10px] font-mono">
                          <div className="text-emerald-300 font-semibold">{tc.tool_name}</div>
                          <div className="text-slate-300 mt-0.5">{tc.result_summary}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
};

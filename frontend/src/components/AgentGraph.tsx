import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, Cpu, ArrowRight, Wrench } from 'lucide-react';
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
  idle: { border: '#334155', bg: '#0F172A', dot: '#64748B' },
  planning: { border: '#38BDF8', bg: '#0C2135', dot: '#38BDF8' },
  running: { border: '#06B6D4', bg: '#0A2533', dot: '#22D3EE' },
  replanning: { border: '#F59E0B', bg: '#2B1B08', dot: '#F59E0B' },
  waiting: { border: '#F59E0B', bg: '#1F170A', dot: '#FBBF24' },
  completed: { border: '#10B981', bg: '#08261E', dot: '#10B981' },
  failed: { border: '#EF4444', bg: '#2A0B0E', dot: '#EF4444' },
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
      {/* Live SVG Topology Graph */}
      <div className="bg-[#080E1A] border border-[#233248] rounded-md p-2">
        <div className="flex items-center justify-between px-1.5 pb-1.5">
          <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5" />
            6-Agent Coordination Topology
          </span>
          <span className="text-[10px] font-mono text-slate-400">
            {messages.length} msgs • {toolCalls.length} tool calls
          </span>
        </div>

        <svg viewBox="0 0 460 322" className="w-full h-auto bg-[#060A12] rounded border border-[#172235]">
          {/* Base architectural links */}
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
                stroke="#1B283E"
                strokeWidth={1.4}
              />
            );
          })}

          {/* Emitted Message Edges */}
          {activeEdges.map((edge) => {
            const p1 = AGENT_POS[edge.from];
            const p2 = AGENT_POS[edge.to];
            const isCritique = edge.latestType === 'critique' || edge.latestType === 'revision_request';
            return (
              <g key={`${edge.from}->${edge.to}`}>
                <motion.line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={isCritique ? '#F59E0B' : '#06B6D4'}
                  strokeWidth={2.2}
                  strokeOpacity={0.85}
                  className="animate-route-flow"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                />
                <circle
                  cx={(p1.x + p2.x) / 2}
                  cy={(p1.y + p2.y) / 2}
                  r={8}
                  fill="#0B1220"
                  stroke={isCritique ? '#F59E0B' : '#06B6D4'}
                  strokeWidth={1}
                />
                <text
                  x={(p1.x + p2.x) / 2}
                  y={(p1.y + p2.y) / 2 + 3}
                  textAnchor="middle"
                  className="fill-slate-100 text-[8px] font-mono font-bold"
                >
                  {edge.count}
                </text>
              </g>
            );
          })}

          {/* Agent Nodes */}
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
                  rx={5}
                  fill={style.bg}
                  stroke={selected ? '#FFFFFF' : style.border}
                  strokeWidth={selected ? 2 : 1.4}
                />
                <circle cx={-45} cy={-7} r={3.8} fill={style.dot} />
                <text x={-36} y={-4} className="fill-slate-100 text-[9.5px] font-semibold">
                  {pos.short}
                </text>
                <text x={-48} y={12} className="fill-slate-400 text-[7.8px] font-mono uppercase">
                  {status} • {info?.tool_calls_count ?? 0}T
                </text>
                <text x={50} y={12} textAnchor="end" className="fill-cyan-300/85 text-[7.5px] font-mono">
                  {info?.execution_mode || 'RULES'}
                </text>
              </g>
            );
          })}
        </svg>

        {filterAgent !== 'all' && (
          <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] font-mono text-cyan-300">
            <span>Filtered by agent: {filterAgent}</span>
            <button type="button" onClick={() => setFilterAgent('all')} className="underline">
              Show all agents
            </button>
          </div>
        )}
      </div>

      {/* Structured Agent Messages & Tool Execution Trace */}
      <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
        {filteredMessages.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-400 border border-dashed border-[#233248] rounded">
            Run Crisis Orchestration or Guided Demo to inspect real structured agent messages and tool executions.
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
                className={`p-2.5 rounded border text-xs ${
                  isCritique
                    ? 'bg-amber-950/20 border-amber-500/40'
                    : 'bg-[#0B1220] border-[#233248]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <Bot className="w-3 h-3 text-cyan-400" />
                    <span className="text-cyan-300 font-semibold">{msg.from_agent}</span>
                    <ArrowRight className="w-2.5 h-2.5 text-slate-500" />
                    <span className="text-slate-200 font-semibold">{msg.to_agent}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-[#162133] text-slate-300 border border-[#233248]">
                      {msg.message_type}
                    </span>
                    <span className="px-1 py-0.5 rounded text-[9px] font-mono bg-cyan-500/10 text-cyan-300">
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
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9.5px] font-mono bg-[#111A2B] hover:bg-[#19263D] border border-[#263650] rounded text-emerald-300"
                        >
                          <Wrench className="w-2.5 h-2.5" />
                          {tc ? `${tc.tool_name} (${tc.duration_ms}ms)` : tid}
                        </button>
                      );
                    })}
                  </div>
                )}

                {expanded && (
                  <div className="mt-2 pt-2 border-t border-[#1E2B40] space-y-1.5">
                    <div className="text-[10px] font-mono text-slate-400">
                      Task: {msg.task_id} • Message ID: {msg.message_id}
                    </div>
                    {msg.related_tool_calls.map((tid) => {
                      const tc = toolMap[tid];
                      if (!tc) return null;
                      return (
                        <div key={tid} className="p-1.5 rounded bg-[#060A12] border border-[#1E2B40] text-[10px] font-mono">
                          <div className="text-emerald-300 font-semibold">{tc.tool_name}</div>
                          <div className="text-slate-300">{tc.result_summary}</div>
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

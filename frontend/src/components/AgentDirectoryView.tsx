import React, { useState } from 'react';
import { Copy, Edit3, MessageSquare, Plus, Search, Trash2 } from 'lucide-react';
import { AgentIcon } from './AgentIcon';
import type { AgentConfig } from '../types/sentinel';

interface AgentDirectoryViewProps {
  agents: AgentConfig[];
  onStartChat: (agentId: string) => void;
  onEditAgent: (agentId: string) => void;
  onDuplicateAgent: (agentId: string) => void;
  onDeleteAgent: (agentId: string) => void;
  onNewAgent: () => void;
}

export const AgentDirectoryView: React.FC<AgentDirectoryViewProps> = ({
  agents,
  onStartChat,
  onEditAgent,
  onDuplicateAgent,
  onDeleteAgent,
  onNewAgent,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'builtin' | 'custom'>('all');

  const filtered = agents.filter((a) => {
    if (filter === 'builtin' && a.is_custom) return false;
    if (filter === 'custom' && !a.is_custom) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      a.name.toLowerCase().includes(q) ||
      a.role.toLowerCase().includes(q) ||
      a.description.toLowerCase().includes(q) ||
      a.capabilities.some((c) => c.includes(q))
    );
  });

  return (
    <div className="flex-1 overflow-y-auto bg-[#F4EFE4] p-5 sm:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl text-[#1C1A17]">Agent Directory</h1>
            <p className="text-xs text-[#6F6A5E] mt-1">
              Open a direct workspace with any specialized agent, customize instructions &amp; tools, or build your own.
            </p>
          </div>
          <button
            type="button"
            onClick={onNewAgent}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FA0E1C] hover:bg-[#D90B17] text-white text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Custom Agent
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-[#6F6A5E] absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter agents by name, role, or capability..."
              className="w-full pl-9 pr-3 py-2 rounded-full bg-[#FBF8F1] border border-black/[0.08] text-xs focus:outline-none focus:border-[#FA0E1C]"
            />
          </div>
          <div className="inline-flex rounded-full bg-[#EFE9DB] p-0.5 border border-black/[0.08] text-[11px] font-mono">
            {(['all', 'builtin', 'custom'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1 rounded-full capitalize transition ${
                  filter === tab ? 'bg-[#1C1A17] text-white' : 'text-[#46423A]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((ag) => (
            <div
              key={ag.agent_id}
              className="rounded-[20px] bg-[#FBF8F1] border border-black/[0.08] p-5 flex flex-col justify-between gap-4 shadow-sm"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-[#05192C] text-white flex items-center justify-center shrink-0">
                      <AgentIcon icon={ag.icon} className="w-4 h-4 text-sky-300" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-[#1C1A17] truncate">{ag.name}</h2>
                      <div className="text-[11px] text-[#6F6A5E] truncate">{ag.role}</div>
                    </div>
                  </div>
                  {ag.is_custom && (
                    <span className="px-2 py-0.5 rounded-full bg-[#FA0E1C]/12 text-[#B8000C] text-[9.5px] font-mono font-semibold shrink-0">
                      Custom
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#46423A] leading-relaxed">{ag.description}</p>

                <div className="space-y-1.5 text-[10px] font-mono">
                  <div className="text-[#00254D]">Model: {ag.model_id}</div>
                  <div className="text-[#6F6A5E] truncate">
                    Tools: {ag.allowed_tools.length ? ag.allowed_tools.join(', ') : 'none'}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-black/[0.06] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onStartChat(ag.agent_id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1C1A17] hover:bg-black text-white text-[11px] font-medium transition"
                >
                  <MessageSquare className="w-3 h-3" />
                  Chat
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Edit configuration"
                    onClick={() => onEditAgent(ag.agent_id)}
                    className="p-1.5 rounded-full hover:bg-[#EFE9DB] text-[#46423A]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Duplicate agent"
                    onClick={() => onDuplicateAgent(ag.agent_id)}
                    className="p-1.5 rounded-full hover:bg-[#EFE9DB] text-[#46423A]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {ag.is_custom && (
                    <button
                      type="button"
                      title="Delete custom agent"
                      onClick={() => onDeleteAgent(ag.agent_id)}
                      className="p-1.5 rounded-full hover:bg-[#FA0E1C]/10 text-[#B8000C]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

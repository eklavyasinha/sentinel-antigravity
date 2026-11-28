import React, { useState } from 'react';
import {
  Check,
  Edit2,
  LayoutGrid,
  MessageSquarePlus,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AgentIcon } from './AgentIcon';
import type { AgentConfig, Conversation, ExecutionMode } from '../types/sentinel';

interface WorkspaceSidebarProps {
  agents: Record<string, AgentConfig>;
  conversations: Conversation[];
  activeConversationId: string | null;
  activeView: 'chat' | 'directory' | 'builder' | 'settings';
  executionMode: ExecutionMode;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onGoLanding: () => void;
  onNewMultiChat: () => void;
  onOpenAgentChat: (agentId: string) => void;
  onSelectConversation: (conversationId: string) => void;
  onRenameConversation: (conversationId: string, title: string) => void;
  onDeleteConversation: (conversationId: string) => void;
  onOpenDirectory: () => void;
  onOpenBuilder: () => void;
  onOpenSettings: () => void;
}

export const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({
  agents,
  conversations,
  activeConversationId,
  activeView,
  executionMode,
  collapsed,
  onToggleCollapse,
  onGoLanding,
  onNewMultiChat,
  onOpenAgentChat,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onOpenDirectory,
  onOpenBuilder,
  onOpenSettings,
}) => {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  if (collapsed) {
    return null;
  }

  const allAgents = Object.values(agents);
  const customAgents = allAgents.filter((a) => a.is_custom);
  const quickAgents = ['general', 'research', 'coding', 'writing', 'analysis', 'planning', 'data']
    .map((id) => agents[id])
    .filter(Boolean);

  const filteredConvs = conversations.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  });

  return (
    <aside className="w-[272px] shrink-0 bg-[#EFE9DB]/85 border-r border-black/[0.08] flex flex-col h-full overflow-hidden">
      {/* Brand + Collapse */}
      <div className="px-3.5 py-3 border-b border-black/[0.07] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onGoLanding}
          className="flex items-center gap-2 text-left hover:opacity-80 transition"
        >
          <span className="font-serif text-xl tracking-[-0.03em] text-[#1C1A17]">Sentinel</span>
          <span className="px-2 py-0.5 rounded-full bg-[#1C1A17] text-white text-[9.5px] font-mono uppercase">
            {executionMode}
          </span>
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse sidebar"
          className="p-1.5 rounded-lg hover:bg-black/[0.06] text-[#46423A]"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Actions */}
      <div className="p-2.5 space-y-1.5 border-b border-black/[0.07]">
        <button
          type="button"
          onClick={onNewMultiChat}
          className="w-full flex items-center justify-between px-3 py-2 rounded-[14px] bg-[#FA0E1C] hover:bg-[#D90B17] text-white text-xs font-semibold transition shadow-sm"
        >
          <span className="flex items-center gap-2">
            <MessageSquarePlus className="w-3.5 h-3.5" />
            New Multi-Agent Chat
          </span>
          <Sparkles className="w-3.5 h-3.5 opacity-80" />
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onOpenDirectory}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[12px] text-[11px] font-medium border transition ${
              activeView === 'directory'
                ? 'bg-[#1C1A17] text-white border-[#1C1A17]'
                : 'bg-[#FBF8F1] hover:bg-[#F4EFE4] text-[#1C1A17] border-black/[0.08]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Directory
          </button>
          <button
            type="button"
            onClick={onOpenBuilder}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[12px] text-[11px] font-medium border transition ${
              activeView === 'builder'
                ? 'bg-[#1C1A17] text-white border-[#1C1A17]'
                : 'bg-[#FBF8F1] hover:bg-[#F4EFE4] text-[#1C1A17] border-black/[0.08]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            New Agent
          </button>
        </div>
      </div>

      {/* Scrollable Middle: Agents & Conversations */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {/* Agent Shortcuts */}
        <div className="space-y-1">
          <div className="px-2 text-[10px] font-mono uppercase tracking-[0.1em] text-[#6F6A5E] font-semibold">
            Specialist Agents
          </div>
          {quickAgents.map((ag) => (
            <button
              key={ag.agent_id}
              type="button"
              onClick={() => onOpenAgentChat(ag.agent_id)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] text-xs text-[#1C1A17] hover:bg-[#FBF8F1] transition text-left"
            >
              <AgentIcon icon={ag.icon} className="w-3.5 h-3.5 text-[#00254D] shrink-0" />
              <span className="truncate">{ag.name}</span>
            </button>
          ))}
        </div>

        {/* Custom Agents */}
        {customAgents.length > 0 && (
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-mono uppercase tracking-[0.1em] text-[#B8000C] font-semibold">
              Custom Agents ({customAgents.length})
            </div>
            {customAgents.map((ag) => (
              <button
                key={ag.agent_id}
                type="button"
                onClick={() => onOpenAgentChat(ag.agent_id)}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] text-xs text-[#1C1A17] hover:bg-[#FBF8F1] transition text-left"
              >
                <AgentIcon icon={ag.icon} className="w-3.5 h-3.5 text-[#FA0E1C] shrink-0" />
                <span className="truncate">{ag.name}</span>
              </button>
            ))}
          </div>
        )}

        {/* Recent Conversations */}
        <div className="space-y-1.5">
          <div className="px-2 flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.1em] text-[#6F6A5E] font-semibold">
              Conversations ({conversations.length})
            </span>
          </div>
          <div className="relative px-1">
            <Search className="w-3 h-3 text-[#6F6A5E] absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats..."
              aria-label="Search conversations"
              className="w-full pl-7 pr-2.5 py-1.5 rounded-[10px] bg-[#FBF8F1] border border-black/[0.08] text-[11px] text-[#1C1A17] placeholder:text-[#6F6A5E] focus:outline-none focus:border-[#FA0E1C]"
            />
          </div>

          <div className="space-y-1">
            {filteredConvs.map((conv) => {
              const active = activeView === 'chat' && conv.conversation_id === activeConversationId;
              const isEditing = editingId === conv.conversation_id;
              const ag = agents[conv.agent_id];
              return (
                <div
                  key={conv.conversation_id}
                  className={`group rounded-[12px] px-2.5 py-1.5 transition ${
                    active ? 'bg-[#FBF8F1] border border-black/[0.1] shadow-sm' : 'hover:bg-[#FBF8F1]/65'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && draftTitle.trim()) {
                            onRenameConversation(conv.conversation_id, draftTitle.trim());
                            setEditingId(null);
                          }
                        }}
                        className="flex-1 min-w-0 px-1.5 py-0.5 text-xs bg-white border border-black/15 rounded"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (draftTitle.trim()) {
                            onRenameConversation(conv.conversation_id, draftTitle.trim());
                          }
                          setEditingId(null);
                        }}
                        className="p-0.5 text-emerald-700"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => setEditingId(null)} className="p-0.5 text-[#6F6A5E]">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectConversation(conv.conversation_id)}
                        className="flex-1 min-w-0 text-left flex items-center gap-2"
                      >
                        <AgentIcon
                          icon={ag?.icon || (conv.mode === 'multi' ? 'sparkles' : 'bot')}
                          className={`w-3.5 h-3.5 shrink-0 ${
                            conv.mode === 'multi' ? 'text-[#FA0E1C]' : 'text-[#00254D]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#1C1A17] truncate">{conv.title}</div>
                          <div className="text-[9.5px] font-mono text-[#6F6A5E] truncate">
                            {conv.mode === 'multi' ? 'Multi-Agent' : ag?.name || conv.agent_id} • {conv.messages.length} msgs
                          </div>
                        </div>
                      </button>
                      <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          title="Rename conversation"
                          onClick={() => {
                            setEditingId(conv.conversation_id);
                            setDraftTitle(conv.title);
                          }}
                          className="p-1 rounded hover:bg-black/[0.06] text-[#6F6A5E]"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Delete conversation"
                          onClick={() => onDeleteConversation(conv.conversation_id)}
                          className="p-1 rounded hover:bg-[#FA0E1C]/10 text-[#6F6A5E] hover:text-[#B8000C]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Footer Settings */}
      <div className="p-2.5 border-t border-black/[0.07]">
        <button
          type="button"
          onClick={onOpenSettings}
          className={`w-full flex items-center gap-2 px-3 py-2 rounded-[12px] text-xs font-medium transition ${
            activeView === 'settings'
              ? 'bg-[#1C1A17] text-white'
              : 'hover:bg-[#FBF8F1] text-[#1C1A17]'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          Workspace &amp; Model Settings
        </button>
      </div>
    </aside>
  );
};

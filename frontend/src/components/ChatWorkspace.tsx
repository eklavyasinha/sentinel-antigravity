import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardCopy,
  Download,
  FileText,
  Loader2,
  PanelRight,
  Paperclip,
  Send,
  Settings2,
  Sparkles,
  Square,
  Wrench,
  X,
} from 'lucide-react';
import { SENTINEL_EASE } from '../motion/primitives';
import { AgentIcon } from './AgentIcon';
import type {
  AgentConfig,
  Artifact,
  Conversation,
  ModelInfo,
  UploadedFile,
} from '../types/sentinel';

interface ChatWorkspaceProps {
  conversation: Conversation;
  agent: AgentConfig;
  agents: Record<string, AgentConfig>;
  models: ModelInfo[];
  files: Record<string, UploadedFile>;
  artifacts: Record<string, Artifact>;
  isBusy: boolean;
  streamingLabel: string | null;
  errorMsg: string | null;
  contextOpen: boolean;
  onToggleContext: () => void;
  onSendMessage: (message: string, fileIds: string[]) => Promise<void>;
  onStopExecution: () => Promise<void>;
  onSelectModel: (modelId: string) => Promise<void>;
  onUploadFile: (file: File) => Promise<void>;
  onConfigureAgent: (agentId: string) => void;
}

const renderMarkdownProse = (text: string) => {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[13.5px] leading-[1.65] text-[#1C1A17]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1" />;
        if (trimmed === '---') return <hr key={i} className="border-black/[0.08] my-2" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={i} className="font-serif text-lg font-medium text-[#00254D] pt-1">
              {trimmed.slice(4)}
            </h4>
          );
        }
        const isBullet = trimmed.startsWith('- ');
        const displayLine = isBullet ? trimmed.slice(2) : line;
        const segments = displayLine.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
        const formatted = segments.map((seg, j) => {
          if (seg.startsWith('**') && seg.endsWith('**')) {
            return (
              <strong key={j} className="font-semibold text-[#1C1A17]">
                {seg.slice(2, -2)}
              </strong>
            );
          }
          if (seg.startsWith('`') && seg.endsWith('`')) {
            return (
              <code
                key={j}
                className="px-1.5 py-0.5 rounded bg-[#EFE9DB] font-mono text-[11.5px] text-[#00254D]"
              >
                {seg.slice(1, -1)}
              </code>
            );
          }
          return <React.Fragment key={j}>{seg}</React.Fragment>;
        });
        if (isBullet) {
          return (
            <div key={i} className="pl-4 relative">
              <span className="absolute left-0 text-[#FA0E1C] font-bold">•</span>
              <span>{formatted}</span>
            </div>
          );
        }
        return <p key={i}>{formatted}</p>;
      })}
    </div>
  );
};

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  conversation,
  agent,
  agents,
  models,
  files,
  artifacts,
  isBusy,
  streamingLabel,
  errorMsg,
  contextOpen,
  onToggleContext,
  onSendMessage,
  onStopExecution,
  onSelectModel,
  onUploadFile,
  onConfigureAgent,
}) => {
  const [input, setInput] = useState('');
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingFileIds, setPendingFileIds] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [conversation.messages.length, isBusy]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        textareaRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const currentModel = conversation.model_override || agent.model_id;
  const attachedFiles = conversation.attached_file_ids
    .map((id) => files[id])
    .filter(Boolean);

  const handleSubmit = async (msg: string) => {
    const trimmed = msg.trim();
    if (!trimmed || isBusy) return;
    setInput('');
    const fids = [...pendingFileIds];
    setPendingFileIds([]);
    await onSendMessage(trimmed, fids);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const downloadArtifact = (art: Artifact) => {
    const blob = new Blob([art.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${art.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${art.artifact_type === 'json' ? 'json' : 'md'}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-[#F4EFE4]">
      {/* Conversation Header */}
      <header className="px-4 py-2.5 bg-[#FBF8F1] border-b border-black/[0.08] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#05192C] text-white flex items-center justify-center shrink-0">
            <AgentIcon icon={agent.icon} className="w-4 h-4 text-sky-300" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold text-[#1C1A17] truncate">{agent.name}</h1>
              <span className="px-2 py-0.5 rounded-full bg-[#EFE9DB] text-[10px] font-mono text-[#00254D]">
                {conversation.mode === 'multi' ? 'Multi-Agent' : 'Direct Chat'}
              </span>
            </div>
            <p className="text-[11px] text-[#6F6A5E] truncate">{agent.description}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Model Selector */}
          <select
            aria-label="Select model"
            value={currentModel}
            disabled={isBusy}
            onChange={(e) => void onSelectModel(e.target.value)}
            className="px-2.5 py-1 rounded-full bg-[#F4EFE4] border border-black/[0.1] text-[11px] font-mono text-[#1C1A17] focus:outline-none focus:border-[#FA0E1C]"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} {m.available ? '(Live)' : '(Rules fallback)'}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onConfigureAgent(agent.agent_id)}
            title="Configure agent"
            className="p-1.5 rounded-full bg-[#F4EFE4] hover:bg-[#EFE9DB] border border-black/[0.08] text-[#46423A]"
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleContext}
            title="Toggle Activity, Artifacts & Files panel"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono border transition ${
              contextOpen
                ? 'bg-[#1C1A17] text-white border-[#1C1A17]'
                : 'bg-[#F4EFE4] hover:bg-[#EFE9DB] text-[#1C1A17] border-black/[0.08]'
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Activity &amp; Artifacts</span>
          </button>
        </div>
      </header>

      {/* Live Streaming / Orchestration Indicator */}
      <AnimatePresence>
        {isBusy && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: SENTINEL_EASE }}
            className="px-4 py-2 bg-[#05192C] text-[#EAF4FB] border-b border-white/10 flex items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300 shrink-0" />
              <span className="truncate font-mono text-[11px]">
                {streamingLabel || 'Processing request...'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void onStopExecution()}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FA0E1C] text-white text-[10px] font-mono shrink-0"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              Stop
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Conversation Stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
        {conversation.messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-8 space-y-6">
            <div className="text-center space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#05192C] text-[#EAF4FB] text-[10.5px] font-mono uppercase tracking-[0.1em]">
                <AgentIcon icon={agent.icon} className="w-3 h-3 text-sky-300" />
                {agent.role}
              </div>
              <h2 className="font-serif text-3xl text-[#1C1A17]">
                {conversation.mode === 'multi'
                  ? 'Delegate a task to Sentinel.'
                  : `Ask ${agent.name}.`}
              </h2>
              <p className="text-xs text-[#46423A] max-w-lg mx-auto leading-relaxed">
                {agent.purpose}
              </p>
              <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                {agent.capabilities.slice(0, 5).map((cap) => (
                  <span
                    key={cap}
                    className="px-2 py-0.5 rounded-full bg-[#FBF8F1] border border-black/[0.08] text-[10px] font-mono text-[#6F6A5E]"
                  >
                    {cap.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              {(agent.starter_prompts.length
                ? agent.starter_prompts
                : [
                    'Analyze the trade-offs of microservices vs. a modular monolith.',
                    'Create a 4-week study and project plan for learning FastAPI.',
                  ]
              ).map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSubmit(prompt)}
                  className="text-left p-3.5 rounded-[16px] bg-[#FBF8F1] hover:bg-[#EFE9DB] border border-black/[0.08] transition group"
                >
                  <div className="text-[10px] font-mono font-semibold text-[#B8000C] flex items-center justify-between">
                    <span>Starter Prompt</span>
                    <Sparkles className="w-3 h-3 opacity-60 group-hover:opacity-100" />
                  </div>
                  <div className="text-xs text-[#1C1A17] mt-1 leading-snug">{prompt}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-4">
            {conversation.messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.message_id} className="flex justify-end">
                    <div className="max-w-[82%] px-4 py-2.5 rounded-[18px] rounded-br-[6px] bg-[#1C1A17] text-white text-[13.5px] leading-relaxed shadow-sm">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              const expanded = Boolean(expandedTraces[msg.message_id]);
              const sender = agents[msg.agent_id];
              const msgArtifacts = msg.artifact_ids.map((aid) => artifacts[aid]).filter(Boolean);

              return (
                <div
                  key={msg.message_id}
                  className="rounded-[20px] rounded-tl-[6px] bg-[#FBF8F1] border border-black/[0.08] p-4 sm:p-5 space-y-3 shadow-sm"
                >
                  {/* Assistant Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-black/[0.06]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#00254D]">
                        {sender?.name || msg.agent_id}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#1C1A17] text-white text-[9.5px] font-mono">
                        {msg.execution_mode}
                      </span>
                      {msg.model_used && (
                        <span className="px-2 py-0.5 rounded-full bg-[#EFE9DB] text-[9.5px] font-mono text-[#46423A]">
                          {msg.model_used}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-[#6F6A5E]">
                        {msg.tasks.length} task(s) • {msg.tool_calls_count} tool(s)
                      </span>
                      <button
                        type="button"
                        title="Copy message"
                        onClick={() => void handleCopy(msg.message_id, msg.content)}
                        className="p-1 rounded-full hover:bg-[#EFE9DB] text-[#6F6A5E] hover:text-[#1C1A17]"
                      >
                        {copiedId === msg.message_id ? (
                          <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <ClipboardCopy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Main Markdown Response */}
                  {renderMarkdownProse(msg.content)}

                  {/* Inline Generated Artifacts */}
                  {msgArtifacts.length > 0 && (
                    <div className="space-y-2 pt-1">
                      {msgArtifacts.map((art) => (
                        <div
                          key={art.artifact_id}
                          className="p-3 rounded-[14px] bg-[#F4EFE4] border border-black/[0.08] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#1C1A17] truncate">
                              {art.title}
                            </div>
                            <div className="text-[10px] font-mono text-[#6F6A5E]">
                              Artifact • {art.artifact_type} • by {agents[art.created_by_agent]?.name || art.created_by_agent}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleCopy(art.artifact_id, art.content)}
                              className="px-2.5 py-1 rounded-full bg-[#FBF8F1] hover:bg-[#EFE9DB] border border-black/[0.08] text-[10px] font-mono"
                            >
                              {copiedId === art.artifact_id ? 'Copied' : 'Copy'}
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadArtifact(art)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#05192C] text-white text-[10px] font-mono"
                            >
                              <Download className="w-3 h-3" />
                              Export
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Expandable Task & Tool Trace */}
                  {msg.tasks.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedTraces((prev) => ({
                            ...prev,
                            [msg.message_id]: !prev[msg.message_id],
                          }))
                        }
                        className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-[12px] bg-[#F4EFE4] hover:bg-[#EFE9DB] border border-black/[0.07] text-[10.5px] font-mono text-[#1C1A17] transition"
                      >
                        <span className="flex items-center gap-1.5 min-w-0 flex-1">
                          {expanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-[#FA0E1C] shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[#6F6A5E] shrink-0" />
                          )}
                          <span className="truncate">
                            Execution Trace ({msg.tasks.map((t) => agents[t.agent_id]?.name || t.agent_id).join(' → ')})
                          </span>
                        </span>
                        <span className="text-[#6F6A5E] shrink-0">
                          {expanded ? 'Hide' : 'Inspect'}
                        </span>
                      </button>

                      {expanded && (
                        <div className="mt-2 space-y-2 pl-2.5 border-l-2 border-[#FA0E1C]/30">
                          {msg.tasks.map((t) => (
                            <div
                              key={t.task_id}
                              className="p-2.5 rounded-[12px] bg-[#F4EFE4] border border-black/[0.06] text-[11px] space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2 font-mono">
                                <span className="font-semibold text-[#00254D]">
                                  Stage {t.stage_index} • {agents[t.agent_id]?.name || t.agent_id}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-800">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {t.status} • {t.duration_ms}ms
                                </span>
                              </div>
                              <div className="text-[#46423A]">{t.description}</div>
                              {t.tool_summaries.length > 0 && (
                                <div className="space-y-1 pt-1 border-t border-black/[0.05]">
                                  {t.tool_summaries.map((ts) => (
                                    <div key={ts.tool_call_id} className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FBF8F1] text-[#00254D]">
                                        <Wrench className="w-2.5 h-2.5" />
                                        {ts.tool_name} ({ts.duration_ms}ms)
                                      </span>
                                      <span className="text-[#46423A]">{ts.result_summary}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {errorMsg && (
          <div className="max-w-3xl mx-auto flex items-start gap-2 p-3 rounded-[14px] bg-[#FA0E1C]/10 border border-[#FA0E1C]/35 text-xs text-[#7A0912]">
            <AlertCircle className="w-4 h-4 text-[#FA0E1C] shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      <div className="p-3 sm:p-4 bg-[#FBF8F1] border-t border-black/[0.08]">
        <div className="max-w-3xl mx-auto space-y-2">
          {attachedFiles.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {attachedFiles.map((f) => (
                <span
                  key={f.file_id}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFE9DB] border border-black/[0.08] text-[10.5px] font-mono text-[#1C1A17]"
                >
                  <FileText className="w-3 h-3 text-[#00254D]" />
                  {f.filename}
                </span>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit(input);
            }}
            className="flex items-end gap-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv,.json,.py,.ts,.tsx,.js,.jsx,.html,.css,.yml,.yaml,.log,.sql"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onUploadFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              title="Attach TXT, MD, CSV, JSON, or code file"
              className="h-[42px] w-[42px] rounded-full bg-[#F4EFE4] hover:bg-[#EFE9DB] border border-black/[0.1] flex items-center justify-center text-[#46423A] shrink-0 transition"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit(input);
                }
              }}
              disabled={isBusy}
              placeholder={
                conversation.mode === 'multi'
                  ? 'Ask Sentinel to research, analyze, plan, code, or review a task (Enter to send, ⌘K to focus)...'
                  : `Message ${agent.name} directly (Enter to send, ⌘K to focus)...`
              }
              className="flex-1 resize-none px-3.5 py-2 text-[13px] bg-[#F4EFE4] border border-black/[0.12] rounded-[16px] text-[#1C1A17] placeholder:text-[#6F6A5E] focus:outline-none focus:border-[#FA0E1C] disabled:opacity-60"
            />

            <button
              type="submit"
              disabled={isBusy || !input.trim()}
              className="h-[42px] px-4 rounded-full bg-[#FA0E1C] hover:bg-[#D90B17] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

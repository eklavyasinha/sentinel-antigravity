import React, { useState } from 'react';
import { Activity, Bookmark, FileText, FolderKanban, Plus, Trash2, X } from 'lucide-react';
import type { ActivityEvent, AgentMessage, Artifact, MemoryItem, UploadedFile } from '../types/sentinel';

interface ContextPanelProps {
  activity: ActivityEvent[];
  agentMessages: AgentMessage[];
  artifacts: Artifact[];
  files: UploadedFile[];
  memories: MemoryItem[];
  onClose: () => void;
  onDeleteFile: (fileId: string) => void;
  onDeleteArtifact: (artifactId: string) => void;
  onAddMemory: (key: string, value: string) => Promise<void>;
  onDeleteMemory: (memoryId: string) => void;
}

export const ContextPanel: React.FC<ContextPanelProps> = ({
  activity,
  agentMessages,
  artifacts,
  files,
  memories,
  onClose,
  onDeleteFile,
  onDeleteArtifact,
  onAddMemory,
  onDeleteMemory,
}) => {
  const [tab, setTab] = useState<'activity' | 'artifacts' | 'files'>('activity');
  const [memKey, setMemKey] = useState('');
  const [memVal, setMemVal] = useState('');

  return (
    <aside className="w-full lg:w-[330px] shrink-0 bg-[#FBF8F1] border-l border-black/[0.08] flex flex-col h-full overflow-hidden">
      <div className="px-3.5 py-2.5 bg-[#F4EFE4] border-b border-black/[0.07] flex items-center justify-between">
        <div className="flex items-center gap-1 text-[11px] font-mono">
          {[
            { id: 'activity', label: 'Trace', icon: Activity },
            { id: 'artifacts', label: `Artifacts (${artifacts.length})`, icon: FolderKanban },
            { id: 'files', label: `Files & Mem`, icon: FileText },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full transition ${
                  tab === t.id ? 'bg-[#1C1A17] text-white' : 'text-[#46423A] hover:bg-[#EFE9DB]'
                }`}
              >
                <Icon className="w-3 h-3" />
                {t.label}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={onClose} className="p-1 rounded hover:bg-black/[0.06] text-[#6F6A5E]">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        {tab === 'activity' && (
          <>
            <div className="text-[10px] font-mono uppercase text-[#6F6A5E] font-semibold">
              Execution Activity ({activity.length})
            </div>
            {activity.length === 0 ? (
              <p className="text-[#6F6A5E]">Send a message to inspect live agent orchestration &amp; handoffs.</p>
            ) : (
              [...activity].reverse().slice(0, 25).map((ev) => (
                <div key={ev.event_id} className="p-2.5 rounded-[12px] bg-[#F4EFE4] border border-black/[0.06] space-y-1">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className="font-semibold text-[#00254D]">{ev.agent_id}</span>
                    <span className="text-[#6F6A5E]">{ev.event_type}</span>
                  </div>
                  <div className="font-medium text-[#1C1A17]">{ev.title}</div>
                  <div className="text-[11px] text-[#46423A]">{ev.description}</div>
                </div>
              ))
            )}

            {agentMessages.length > 0 && (
              <div className="pt-2 space-y-2">
                <div className="text-[10px] font-mono uppercase text-[#6F6A5E] font-semibold">
                  Agent Messages &amp; Handoffs ({agentMessages.length})
                </div>
                {[...agentMessages].reverse().slice(0, 15).map((m) => (
                  <div key={m.message_id} className="p-2 rounded-[10px] bg-[#EFE9DB]/60 border border-black/[0.05] text-[10.5px]">
                    <div className="font-mono text-[#B8000C]">
                      {m.from_agent} → {m.to_agent} ({m.message_type})
                    </div>
                    <div className="text-[#1C1A17] mt-0.5">{m.summary}</div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'artifacts' && (
          <div className="space-y-2.5">
            {artifacts.length === 0 ? (
              <p className="text-[#6F6A5E]">Generated reports, roadmaps, code, and tables will appear here.</p>
            ) : (
              artifacts.map((art) => (
                <div key={art.artifact_id} className="p-3 rounded-[14px] bg-[#F4EFE4] border border-black/[0.07] space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#1C1A17]">{art.title}</div>
                      <div className="text-[10px] font-mono text-[#6F6A5E]">
                        {art.artifact_type} • {art.created_by_agent}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteArtifact(art.artifact_id)}
                      className="p-1 rounded hover:bg-[#FA0E1C]/10 text-[#B8000C]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <pre className="text-[10.5px] font-mono bg-[#FBF8F1] p-2 rounded border border-black/[0.06] max-h-40 overflow-auto whitespace-pre-wrap">
                    {art.content}
                  </pre>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'files' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-[10px] font-mono uppercase text-[#6F6A5E] font-semibold">
                Attached Files ({files.length})
              </div>
              {files.length === 0 ? (
                <p className="text-[#6F6A5E]">Use the paperclip button in chat to attach CSV, TXT, MD, JSON, or code files.</p>
              ) : (
                files.map((f) => (
                  <div key={f.file_id} className="p-2.5 rounded-[12px] bg-[#F4EFE4] border border-black/[0.06] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-[#1C1A17] truncate">{f.filename}</div>
                      <div className="text-[10px] font-mono text-[#6F6A5E]">{f.size_bytes} bytes</div>
                    </div>
                    <button type="button" onClick={() => onDeleteFile(f.file_id)} className="p-1 text-[#B8000C]">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-black/[0.07] space-y-2">
              <div className="text-[10px] font-mono uppercase text-[#6F6A5E] font-semibold flex items-center gap-1">
                <Bookmark className="w-3 h-3" />
                User Memory ({memories.length})
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!memKey.trim() || !memVal.trim()) return;
                  await onAddMemory(memKey.trim(), memVal.trim());
                  setMemKey('');
                  setMemVal('');
                }}
                className="space-y-1.5"
              >
                <input
                  value={memKey}
                  onChange={(e) => setMemKey(e.target.value)}
                  placeholder="Key (e.g., Preferred Stack)"
                  className="w-full px-2.5 py-1.5 rounded-[10px] bg-[#F4EFE4] border border-black/[0.08] text-[11px]"
                />
                <div className="flex gap-1.5">
                  <input
                    value={memVal}
                    onChange={(e) => setMemVal(e.target.value)}
                    placeholder="Value (e.g., Python + FastAPI)"
                    className="flex-1 px-2.5 py-1.5 rounded-[10px] bg-[#F4EFE4] border border-black/[0.08] text-[11px]"
                  />
                  <button type="submit" className="px-2.5 py-1.5 rounded-[10px] bg-[#1C1A17] text-white">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>

              {memories.map((m) => (
                <div key={m.memory_id} className="p-2 rounded-[10px] bg-[#F4EFE4] border border-black/[0.06] flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] text-[#00254D]">{m.key}</div>
                    <div className="text-[11px] text-[#1C1A17]">{m.value}</div>
                  </div>
                  <button type="button" onClick={() => onDeleteMemory(m.memory_id)} className="p-1 text-[#6F6A5E] hover:text-[#B8000C]">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

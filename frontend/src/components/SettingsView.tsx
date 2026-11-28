import React, { useState } from 'react';
import { RotateCcw, Save, ShieldAlert } from 'lucide-react';
import type { HealthResponse, ModelInfo, WorkspaceSettings } from '../types/sentinel';

interface SettingsViewProps {
  settings: WorkspaceSettings;
  models: ModelInfo[];
  health: HealthResponse | null;
  onSaveSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
  onResetWorkspace: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  models,
  health,
  onSaveSettings,
  onResetWorkspace,
}) => {
  const [draft, setDraft] = useState<WorkspaceSettings>(settings);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(draft);
    setSavedMsg('Workspace settings saved.');
    setTimeout(() => setSavedMsg(null), 2500);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F4EFE4] p-5 sm:p-8">
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="font-serif text-3xl text-[#1C1A17]">Workspace &amp; Model Settings</h1>
          <p className="text-xs text-[#6F6A5E] mt-1">
            Configure orchestrator defaults, bounded delegation limits, and execution safety controls.
          </p>
        </div>

        {/* Provider Status Card */}
        <div className="rounded-[20px] bg-[#05192C] text-[#EAF4FB] p-5 space-y-2 text-xs">
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-sky-300 font-semibold">
            Model Provider Status
          </div>
          <div>
            <strong>Mode:</strong> {health?.llm.default_execution_mode || 'RULES'} •{' '}
            <strong>Provider:</strong> {health?.llm.provider || 'none'} •{' '}
            <strong>Timeout:</strong> {health?.llm.timeout_seconds ?? 15}s
          </div>
          {!health?.llm.configured && (
            <p className="text-[#EAF4FB]/75 text-[11px]">
              No <code>GEMINI_API_KEY</code> detected in backend environment. Sentinel runs honestly in deterministic RULES mode with real tools until a key is configured in <code>.env</code>.
            </p>
          )}
        </div>

        <form onSubmit={handleSave} className="rounded-[22px] bg-[#FBF8F1] border border-black/[0.08] p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">Default Agent Model</span>
              <select
                value={draft.default_model}
                onChange={(e) => setDraft({ ...draft, default_model: e.target.value })}
                className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs font-mono"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">Orchestrator Model</span>
              <select
                value={draft.orchestrator_model}
                onChange={(e) => setDraft({ ...draft, orchestrator_model: e.target.value })}
                className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs font-mono"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">Max Delegation Depth (1-5)</span>
              <input
                type="number"
                min={1}
                max={5}
                value={draft.max_delegation_depth}
                onChange={(e) => setDraft({ ...draft, max_delegation_depth: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs font-mono"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">Max Iterations (1-12)</span>
              <input
                type="number"
                min={1}
                max={12}
                value={draft.max_iterations}
                onChange={(e) => setDraft({ ...draft, max_iterations: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs font-mono"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#1C1A17]">
            <input
              type="checkbox"
              checked={draft.allow_parallel_execution}
              onChange={(e) => setDraft({ ...draft, allow_parallel_execution: e.target.checked })}
              className="accent-[#FA0E1C]"
            />
            Allow parallel execution for independent specialist tasks
          </label>

          <label className="flex items-start gap-2 text-xs text-[#1C1A17] p-3 rounded-[12px] bg-[#F4EFE4] border border-black/[0.06]">
            <input
              type="checkbox"
              checked={draft.allow_python_sandbox}
              onChange={(e) => setDraft({ ...draft, allow_python_sandbox: e.target.checked })}
              className="mt-0.5 accent-[#FA0E1C]"
            />
            <div>
              <div className="font-medium flex items-center gap-1">
                <ShieldAlert className="w-3.5 h-3.5 text-[#FA0E1C]" />
                Authorize Python Sandbox Tool Execution
              </div>
              <div className="text-[11px] text-[#6F6A5E]">
                Allows authorized Coding agents to execute short isolated pure-Python snippets (5s timeout).
              </div>
            </div>
          </label>

          {savedMsg && <div className="text-xs font-medium text-emerald-700">{savedMsg}</div>}

          <div className="pt-3 border-t border-black/[0.08] flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void onResetWorkspace()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-black/15 text-xs text-[#B8000C] hover:bg-[#FA0E1C]/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Session Workspace
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#1C1A17] hover:bg-black text-white text-xs font-semibold"
            >
              <Save className="w-3.5 h-3.5" />
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

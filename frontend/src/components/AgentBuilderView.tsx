import React, { useState } from 'react';
import { ArrowLeft, Save } from 'lucide-react';
import type { AgentConfig, ModelInfo, ToolDefinition } from '../types/sentinel';

interface AgentBuilderViewProps {
  existingAgent?: AgentConfig | null;
  models: ModelInfo[];
  tools: ToolDefinition[];
  defaultModel: string;
  onSave: (payload: {
    agent_id?: string;
    name: string;
    role: string;
    description: string;
    system_instructions: string;
    model_id: string;
    allowed_tools: string[];
    capabilities: string[];
    collaboration_enabled: boolean;
    icon: string;
  }) => Promise<void>;
  onCancel: () => void;
}

const ICONS = ['sparkles', 'bot', 'search', 'code', 'pen', 'scale', 'map', 'database', 'lightbulb', 'shield'];

export const AgentBuilderView: React.FC<AgentBuilderViewProps> = ({
  existingAgent,
  models,
  tools,
  defaultModel,
  onSave,
  onCancel,
}) => {
  const [name, setName] = useState(existingAgent?.name || '');
  const [role, setRole] = useState(existingAgent?.role || '');
  const [description, setDescription] = useState(existingAgent?.description || '');
  const [instructions, setInstructions] = useState(existingAgent?.system_instructions || '');
  const [modelId, setModelId] = useState(existingAgent?.model_id || defaultModel);
  const [allowedTools, setAllowedTools] = useState<string[]>(
    existingAgent?.allowed_tools || ['knowledge_search', 'read_attached_file'],
  );
  const [capabilitiesText, setCapabilitiesText] = useState(
    existingAgent ? existingAgent.capabilities.join(', ') : 'analysis, synthesis',
  );
  const [collab, setCollab] = useState(existingAgent?.collaboration_enabled ?? true);
  const [icon, setIcon] = useState(existingAgent?.icon || 'sparkles');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggleTool = (tname: string) => {
    setAllowedTools((prev) => (prev.includes(tname) ? prev.filter((t) => t !== tname) : [...prev, tname]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await onSave({
        agent_id: existingAgent?.agent_id,
        name: name.trim(),
        role: role.trim(),
        description: description.trim(),
        system_instructions: instructions.trim(),
        model_id: modelId,
        allowed_tools: allowedTools,
        capabilities: capabilitiesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        collaboration_enabled: collab,
        icon,
      });
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Failed to save agent');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#F4EFE4] p-5 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[#46423A] hover:text-[#1C1A17]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Directory
          </button>
          <h1 className="font-serif text-2xl text-[#1C1A17]">
            {existingAgent ? `Configure ${existingAgent.name}` : 'Create Custom Agent'}
          </h1>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-[22px] bg-[#FBF8F1] border border-black/[0.08] p-6 space-y-4 shadow-sm"
        >
          {err && (
            <div className="p-3 rounded-[12px] bg-[#FA0E1C]/10 border border-[#FA0E1C]/30 text-xs text-[#7A0912]">
              {err}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">Agent Name *</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Security Auditor"
                className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">Role *</span>
              <input
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g., Application Security Specialist"
                className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">Description *</span>
            <input
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Concise summary of what this agent handles..."
              className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">System Instructions *</span>
            <textarea
              required
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Specify behavior, constraints, output format, and quality checks..."
              className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs"
            />
          </label>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">Model</span>
              <select
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs font-mono"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.id})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">Icon</span>
              <select
                value={icon}
                onChange={(e) => setIcon(e.target.value)}
                className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs font-mono"
              >
                {ICONS.map((ic) => (
                  <option key={ic} value={ic}>
                    {ic}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">
              Capabilities (comma-separated keywords for Orchestrator matching)
            </span>
            <input
              value={capabilitiesText}
              onChange={(e) => setCapabilitiesText(e.target.value)}
              placeholder="e.g., security, threat_modeling, code_audit"
              className="w-full px-3 py-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.1] text-xs font-mono"
            />
          </label>

          <div className="space-y-2">
            <span className="text-[11px] font-mono uppercase text-[#6F6A5E]">Authorized Tool Permissions</span>
            <div className="grid sm:grid-cols-2 gap-2">
              {tools.map((t) => {
                const checked = allowedTools.includes(t.name);
                return (
                  <label
                    key={t.name}
                    className={`flex items-start gap-2 p-2.5 rounded-[12px] border text-xs cursor-pointer transition ${
                      checked ? 'bg-[#05192C]/5 border-[#00254D]/40' : 'bg-[#F4EFE4] border-black/[0.06]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTool(t.name)}
                      className="mt-0.5 accent-[#FA0E1C]"
                    />
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-[#1C1A17]">
                        {t.name} {!t.available && <span className="text-[#B8000C]">(Unavailable)</span>}
                      </div>
                      <div className="text-[10.5px] text-[#6F6A5E] leading-snug">{t.description}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#1C1A17] pt-1">
            <input
              type="checkbox"
              checked={collab}
              onChange={(e) => setCollab(e.target.checked)}
              className="accent-[#FA0E1C]"
            />
            Allow Multi-Agent Orchestrator to collaborate with this agent automatically
          </label>

          <div className="pt-3 border-t border-black/[0.08] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-full bg-[#EFE9DB] text-xs font-medium text-[#1C1A17]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#FA0E1C] hover:bg-[#D90B17] text-white text-xs font-semibold disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Agent'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

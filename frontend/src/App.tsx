import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, PanelLeftOpen } from 'lucide-react';
import { sentinelApi } from './api/client';
import { AgentBuilderView } from './components/AgentBuilderView';
import { AgentDirectoryView } from './components/AgentDirectoryView';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ContextPanel } from './components/ContextPanel';
import { LandingPage } from './components/LandingPage';
import { SettingsView } from './components/SettingsView';
import { WorkspaceSidebar } from './components/WorkspaceSidebar';
import type { HealthResponse, WorkspaceState } from './types/sentinel';

function getSessionId(): string {
  const existing = window.sessionStorage.getItem('sentinel_ws_session_id');
  if (existing) return existing;
  const created = `ws-${Math.random().toString(36).slice(2, 8)}`;
  window.sessionStorage.setItem('sentinel_ws_session_id', created);
  return created;
}

export default function App() {
  const [sessionId] = useState<string>(getSessionId);
  const [screen, setScreen] = useState<'landing' | 'workspace'>('landing');
  const [activeView, setActiveView] = useState<'chat' | 'directory' | 'builder' | 'settings'>('chat');
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [state, setState] = useState<WorkspaceState | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [streamingLabel, setStreamingLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    try {
      const [h, ws] = await Promise.all([
        sentinelApi.health(),
        sentinelApi.getWorkspace(sessionId),
      ]);
      setHealth(h);
      setState(ws.state);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to connect to Sentinel backend');
    }
  }, [sessionId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const enterWorkspace = (target?: 'multi' | 'directory') => {
    setScreen('workspace');
    setActiveView(target === 'directory' ? 'directory' : 'chat');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const conversationsList = useMemo(() => {
    if (!state) return [];
    return Object.values(state.conversations).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }, [state]);

  const activeConversation = useMemo(() => {
    if (!state) return null;
    if (state.active_conversation_id && state.conversations[state.active_conversation_id]) {
      return state.conversations[state.active_conversation_id];
    }
    return conversationsList[0] || null;
  }, [state, conversationsList]);

  const activeAgent = useMemo(() => {
    if (!state || !activeConversation) return null;
    return state.agents[activeConversation.agent_id] || state.agents['orchestrator'] || null;
  }, [state, activeConversation]);

  const handleNewMultiChat = async () => {
    setErrorMsg(null);
    const preferredModel = activeConversation?.model_override || state?.settings.default_model;
    const res = await sentinelApi.createConversation(sessionId, {
      mode: 'multi',
      agent_id: 'orchestrator',
      model_override: preferredModel,
    });
    setState(res.state);
    setActiveView('chat');
    setMobileMenuOpen(false);
  };

  const handleOpenAgentChat = async (agentId: string) => {
    setErrorMsg(null);
    const preferredModel = activeConversation?.model_override || state?.settings.default_model;
    const existing = conversationsList.find((c) => c.mode === 'single' && c.agent_id === agentId);
    if (existing) {
      const res = await sentinelApi.activateConversation(sessionId, existing.conversation_id);
      setState(res.state);
    } else {
      const res = await sentinelApi.createConversation(sessionId, {
        mode: agentId === 'orchestrator' ? 'multi' : 'single',
        agent_id: agentId,
        model_override: preferredModel,
      });
      setState(res.state);
    }
    setActiveView('chat');
    setMobileMenuOpen(false);
  };

  const handleSendMessage = async (message: string, fileIds: string[]) => {
    if (!activeConversation) return;
    setIsBusy(true);
    setErrorMsg(null);
    setStreamingLabel('Orchestrator: analyzing task...');
    try {
      const res = await sentinelApi.chatStream(
        sessionId,
        activeConversation.conversation_id,
        message,
        fileIds,
        (label) => setStreamingLabel(label),
      );
      setState(res.state);
    } catch {
      try {
        const res = await sentinelApi.chat(sessionId, activeConversation.conversation_id, message, fileIds);
        setState(res.state);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Request failed');
      }
    } finally {
      setStreamingLabel(null);
      setIsBusy(false);
    }
  };

  const handleUploadFile = async (file: File) => {
    setErrorMsg(null);
    try {
      const ext = '.' + (file.name.split('.').pop()?.toLowerCase() || '');
      if (ext === '.pdf') {
        throw new Error('Binary PDF parsing is unavailable without pypdf; please upload TXT, MD, CSV, JSON, or code files.');
      }
      const text = await file.text();
      const res = await sentinelApi.uploadTextFile(
        sessionId,
        file.name,
        text,
        activeConversation?.conversation_id,
      );
      setState(res.state);
      setContextOpen(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'File upload failed');
    }
  };

  if (screen === 'landing') {
    return (
      <LandingPage
        executionMode={state?.execution_mode || health?.llm.default_execution_mode || 'RULES'}
        agentCount={state ? Object.keys(state.agents).length : 10}
        modelCount={health?.llm.supported_models.length || 8}
        onEnterWorkspace={enterWorkspace}
      />
    );
  }

  if (!state) {
    return (
      <div className="min-h-screen bg-[#F4EFE4] flex items-center justify-center text-sm font-mono text-[#6F6A5E]">
        Loading Sentinel Workspace...
      </div>
    );
  }

  const models = health?.llm.supported_models || [];
  const tools = health?.tools || [];

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#F4EFE4] text-[#1C1A17] flex">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex h-full">
        <WorkspaceSidebar
          agents={state.agents}
          conversations={conversationsList}
          activeConversationId={activeConversation?.conversation_id || null}
          activeView={activeView}
          executionMode={state.execution_mode}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed(true)}
          onGoLanding={() => setScreen('landing')}
          onNewMultiChat={() => void handleNewMultiChat()}
          onOpenAgentChat={(aid) => void handleOpenAgentChat(aid)}
          onSelectConversation={async (cid) => {
            const res = await sentinelApi.activateConversation(sessionId, cid);
            setState(res.state);
            setActiveView('chat');
          }}
          onRenameConversation={async (cid, title) => {
            const res = await sentinelApi.updateConversation(sessionId, cid, { title });
            setState(res.state);
          }}
          onDeleteConversation={async (cid) => {
            const res = await sentinelApi.deleteConversation(sessionId, cid);
            setState(res.state);
          }}
          onOpenDirectory={() => setActiveView('directory')}
          onOpenBuilder={() => {
            setEditingAgentId(null);
            setActiveView('builder');
          }}
          onOpenSettings={() => setActiveView('settings')}
        />
      </div>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="h-full shadow-2xl">
            <WorkspaceSidebar
              agents={state.agents}
              conversations={conversationsList}
              activeConversationId={activeConversation?.conversation_id || null}
              activeView={activeView}
              executionMode={state.execution_mode}
              collapsed={false}
              onToggleCollapse={() => setMobileMenuOpen(false)}
              onGoLanding={() => setScreen('landing')}
              onNewMultiChat={() => void handleNewMultiChat()}
              onOpenAgentChat={(aid) => void handleOpenAgentChat(aid)}
              onSelectConversation={async (cid) => {
                const res = await sentinelApi.activateConversation(sessionId, cid);
                setState(res.state);
                setActiveView('chat');
                setMobileMenuOpen(false);
              }}
              onRenameConversation={async (cid, title) => {
                const res = await sentinelApi.updateConversation(sessionId, cid, { title });
                setState(res.state);
              }}
              onDeleteConversation={async (cid) => {
                const res = await sentinelApi.deleteConversation(sessionId, cid);
                setState(res.state);
              }}
              onOpenDirectory={() => {
                setActiveView('directory');
                setMobileMenuOpen(false);
              }}
              onOpenBuilder={() => {
                setEditingAgentId(null);
                setActiveView('builder');
                setMobileMenuOpen(false);
              }}
              onOpenSettings={() => {
                setActiveView('settings');
                setMobileMenuOpen(false);
              }}
            />
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Mobile / Collapsed Top Strip */}
        {(sidebarCollapsed || true) && (
          <div className={`px-3 py-1.5 bg-[#EFE9DB] border-b border-black/[0.07] items-center justify-between ${sidebarCollapsed ? 'flex' : 'flex md:hidden'}`}>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => (window.innerWidth < 768 ? setMobileMenuOpen(true) : setSidebarCollapsed(false))}
                className="p-1.5 rounded-lg hover:bg-black/[0.06]"
                aria-label="Open sidebar"
              >
                {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
              <span className="font-serif text-lg">Sentinel</span>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#1C1A17] text-white">
              {state.execution_mode}
            </span>
          </div>
        )}

        <div className="flex-1 flex min-h-0">
          {activeView === 'chat' && activeConversation && activeAgent && (
            <ChatWorkspace
              conversation={activeConversation}
              agent={activeAgent}
              agents={state.agents}
              models={models}
              files={state.files}
              artifacts={state.artifacts}
              isBusy={isBusy}
              streamingLabel={streamingLabel}
              errorMsg={errorMsg}
              contextOpen={contextOpen}
              onToggleContext={() => setContextOpen((v) => !v)}
              onSendMessage={handleSendMessage}
              onStopExecution={async () => {
                await sentinelApi.cancelChat(sessionId);
              }}
              onSelectModel={async (modelId) => {
                const res = await sentinelApi.updateConversation(sessionId, activeConversation.conversation_id, {
                  model_override: modelId,
                });
                const settingsRes = await sentinelApi.updateSettings(sessionId, {
                  default_model: modelId,
                  orchestrator_model: modelId,
                });
                setState(settingsRes.state || res.state);
              }}
              onUploadFile={handleUploadFile}
              onConfigureAgent={(aid) => {
                setEditingAgentId(aid);
                setActiveView('builder');
              }}
            />
          )}

          {activeView === 'directory' && (
            <AgentDirectoryView
              agents={Object.values(state.agents)}
              onStartChat={(aid) => void handleOpenAgentChat(aid)}
              onEditAgent={(aid) => {
                setEditingAgentId(aid);
                setActiveView('builder');
              }}
              onDuplicateAgent={async (aid) => {
                const res = await sentinelApi.duplicateAgent(sessionId, aid);
                setState(res.state);
              }}
              onDeleteAgent={async (aid) => {
                const res = await sentinelApi.deleteAgent(sessionId, aid);
                setState(res.state);
              }}
              onNewAgent={() => {
                setEditingAgentId(null);
                setActiveView('builder');
              }}
            />
          )}

          {activeView === 'builder' && (
            <AgentBuilderView
              existingAgent={editingAgentId ? state.agents[editingAgentId] : null}
              models={models}
              tools={tools}
              defaultModel={state.settings.default_model}
              onSave={async (payload) => {
                if (payload.agent_id) {
                  const res = await sentinelApi.updateAgent(sessionId, payload.agent_id, payload);
                  setState(res.state);
                } else {
                  const res = await sentinelApi.createAgent(sessionId, payload);
                  setState(res.state);
                }
                setActiveView('directory');
              }}
              onCancel={() => setActiveView('directory')}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={state.settings}
              models={models}
              health={health}
              onSaveSettings={async (patch) => {
                const res = await sentinelApi.updateSettings(sessionId, patch);
                setState(res.state);
              }}
              onResetWorkspace={async () => {
                const res = await sentinelApi.resetWorkspace(sessionId);
                setState(res.state);
                setActiveView('chat');
              }}
            />
          )}

          {/* Collapsible Context Panel */}
          {contextOpen && activeView === 'chat' && (
            <ContextPanel
              activity={state.activity}
              agentMessages={state.agent_messages}
              artifacts={Object.values(state.artifacts)}
              files={Object.values(state.files)}
              memories={state.memories}
              onClose={() => setContextOpen(false)}
              onDeleteFile={async (fid) => {
                const res = await sentinelApi.deleteFile(sessionId, fid);
                setState(res.state);
              }}
              onDeleteArtifact={async (aid) => {
                const res = await sentinelApi.deleteArtifact(sessionId, aid);
                setState(res.state);
              }}
              onAddMemory={async (k, v) => {
                const res = await sentinelApi.addMemory(sessionId, k, v, activeConversation?.conversation_id);
                setState(res.state);
              }}
              onDeleteMemory={async (mid) => {
                const res = await sentinelApi.deleteMemory(sessionId, mid);
                setState(res.state);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

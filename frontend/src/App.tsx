import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Flame,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { sentinelApi } from './api/client';
import { AgentGraph } from './components/AgentGraph';
import { AgenticEvidencePanel } from './components/AgenticEvidencePanel';
import { DEMO_STEPS, GuidedDemoBar } from './components/GuidedDemoBar';
import { InventorySidebar } from './components/InventorySidebar';
import { LandingPage } from './components/LandingPage';
import { NovaCityMap } from './components/NovaCityMap';
import { PlanEvaluatorPanel } from './components/PlanEvaluatorPanel';
import { RagCommsPanel } from './components/RagCommsPanel';
import type { HealthResponse, PlanDiff, SimulationState, StateEnvelope } from './types/sentinel';

type RightTab = 'agents' | 'plan' | 'rag' | 'agentic';

function getSessionId(): string {
  const existing = window.sessionStorage.getItem('sentinel_session_id');
  if (existing) return existing;
  const created = `sess-${Math.random().toString(36).slice(2, 8)}`;
  window.sessionStorage.setItem('sentinel_session_id', created);
  return created;
}

export default function App() {
  const [sessionId] = useState<string>(getSessionId);
  const [view, setView] = useState<'landing' | 'command'>('landing');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [envelope, setEnvelope] = useState<StateEnvelope | null>(null);
  const [rightTab, setRightTab] = useState<RightTab>('agents');
  const [selectedPlanVersion, setSelectedPlanVersion] = useState<number | null>(null);
  const [compareMode, setCompareMode] = useState<'baseline' | 'latest'>('latest');
  const [customDiff, setCustomDiff] = useState<PlanDiff | null>(null);

  const [selectedEntity, setSelectedEntity] = useState<{
    type: 'node' | 'incident' | 'unit' | 'shelter' | 'edge';
    id: string;
  } | null>(null);

  const [nlInput, setNlInput] = useState('Bridge B3 is blocked and Riverside Shelter has reached capacity.');
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bannerNote, setBannerNote] = useState<string | null>(null);

  // Guided demo state
  const [demoStep, setDemoStep] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const autoPlayRef = useRef(false);

  const syncEnvelope = useCallback((env: StateEnvelope, preferLatestPlan = true) => {
    setEnvelope(env);
    const versions = env.state.plan_versions;
    if (versions.length > 0 && preferLatestPlan) {
      setSelectedPlanVersion(versions[versions.length - 1].version);
    } else if (versions.length === 0) {
      setSelectedPlanVersion(null);
    }
  }, []);

  const loadInitial = useCallback(async () => {
    try {
      const [h, st] = await Promise.all([
        sentinelApi.health(),
        sentinelApi.getState(sessionId),
      ]);
      setHealth(h);
      syncEnvelope(st);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to connect to Sentinel backend');
    }
  }, [sessionId, syncEnvelope]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  // Fetch custom baseline diff when user toggles compareMode
  useEffect(() => {
    if (!envelope?.state.plan_versions || envelope.state.plan_versions.length < 2) {
      setCustomDiff(null);
      return;
    }
    if (compareMode === 'baseline') {
      setCustomDiff(envelope.baseline_diff);
    } else {
      setCustomDiff(envelope.latest_diff);
    }
  }, [compareMode, envelope]);

  const state: SimulationState | null = envelope?.state || null;

  const selectedPlan = useMemo(() => {
    if (!state || !state.plan_versions.length) return null;
    if (selectedPlanVersion !== null) {
      return state.plan_versions.find((p) => p.version === selectedPlanVersion) || state.plan_versions[state.plan_versions.length - 1];
    }
    return state.plan_versions[state.plan_versions.length - 1];
  }, [state, selectedPlanVersion]);

  const compareFromPlan = useMemo(() => {
    if (!state || state.plan_versions.length < 2 || !selectedPlan) return null;
    if (compareMode === 'baseline' && selectedPlan.version >= 2) {
      return state.plan_versions.find((p) => p.version === 1) || null;
    }
    const idx = state.plan_versions.findIndex((p) => p.plan_id === selectedPlan.plan_id);
    if (idx > 0) return state.plan_versions[idx - 1];
    return null;
  }, [state, selectedPlan, compareMode]);

  const latestPlan = state && state.plan_versions.length > 0 ? state.plan_versions[state.plan_versions.length - 1] : null;
  const awaitingApproval = latestPlan?.status === 'PROPOSED';
  const readyToExecute = Boolean(state?.active_plan_id && !awaitingApproval && state?.execution_status !== 'completed');

  // Action wrappers
  const runOrchestration = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await sentinelApi.runWorkflow(sessionId, 'initial_crisis');
      syncEnvelope(res);
      setRightTab('plan');
      setBannerNote('Multi-agent orchestration complete: Plan v1 critiqued, Plan v2 proposed for human review.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Workflow execution failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleInjectEvent = async (payload: {
    event_type?: string;
    target_id?: string;
    natural_language_text?: string;
    parameters?: Record<string, unknown>;
  }) => {
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await sentinelApi.injectEvent(sessionId, payload);
      syncEnvelope(res);
      setCompareMode('latest');
      setRightTab('plan');
      const labels = (res.applied_events || []).map((e) => e.label).join(' + ');
      setBannerNote(
        res.replan_result
          ? `Event applied (${labels}) -> Adaptive replan created Plan v${res.replan_result.version} awaiting approval.`
          : `Event applied: ${labels}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Crisis event injection failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!latestPlan) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await sentinelApi.approvePlan(sessionId, latestPlan.plan_id, 'Command Operator');
      syncEnvelope(res);
      setBannerNote(`Approved Plan v${latestPlan.version}. Simulated dispatch authorized.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Approval failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleExecute = async () => {
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await sentinelApi.executeSimulation(sessionId, 3);
      syncEnvelope(res);
      setRightTab('agentic');
      setBannerNote('Simulated dispatch execution complete across approved assignments.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Simulated execution blocked');
    } finally {
      setIsBusy(false);
    }
  };

  const handleReset = async () => {
    autoPlayRef.current = false;
    setIsAutoPlaying(false);
    setDemoStep(0);
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await sentinelApi.resetSimulation(sessionId);
      syncEnvelope(res);
      setSelectedEntity(null);
      setBannerNote('Simulation reset to initial Nova City baseline.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setIsBusy(false);
    }
  };

  const handleKnowledgeQuery = async (query: string) => {
    setErrorMsg(null);
    try {
      await sentinelApi.queryKnowledge(sessionId, query, 4);
      const updated = await sentinelApi.getState(sessionId);
      syncEnvelope(updated, false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Knowledge query failed');
    }
  };

  // Guided Demo Stepper
  const executeDemoStep = useCallback(
    async (stepIndex: number) => {
      setIsBusy(true);
      setErrorMsg(null);
      try {
        if (stepIndex === 0) {
          const res = await sentinelApi.initScenario(sessionId);
          syncEnvelope(res);
          setRightTab('agents');
          setBannerNote('Step 1/8: Initialized Nova City 25-node graph, 9 incidents, 13 units, 4 shelters.');
        } else if (stepIndex === 1) {
          const res = await sentinelApi.runWorkflow(sessionId, 'initial_crisis');
          syncEnvelope(res);
          setRightTab('agents');
          setBannerNote('Step 2/8: Command Orchestrator delegated Triage & BM25 RAG, generated Plan v1 & v2.');
        } else if (stepIndex === 2) {
          setSelectedPlanVersion(1);
          setCompareMode('baseline');
          setRightTab('plan');
          setBannerNote('Step 3/8: Inspecting Evaluator Critique of Baseline Plan v1 (uncovered INC-07 & Riverside overflow).');
        } else if (stepIndex === 3) {
          setSelectedPlanVersion(2);
          const res = await sentinelApi.approvePlan(sessionId, undefined, 'Demo Operator');
          syncEnvelope(res);
          setRightTab('plan');
          setBannerNote('Step 4/8: Human operator approved constraint-aware Plan v2 (now ACTIVE).');
        } else if (stepIndex === 4) {
          const res = await sentinelApi.injectEvent(sessionId, {
            event_type: 'natural_language',
            natural_language_text: 'Bridge B3 is blocked and Riverside Shelter has reached capacity.',
          });
          syncEnvelope(res);
          setCompareMode('latest');
          setRightTab('agents');
          setBannerNote('Step 5/8: Bridge B3 blockage + Riverside full triggered adaptive replan -> Plan v3 PROPOSED.');
        } else if (stepIndex === 5) {
          setCompareMode('latest');
          setRightTab('plan');
          setBannerNote('Step 6/8: Comparing v2 -> v3: B1 detours, U-EVAC-1 -> U-EVAC-3 reallocation & shelter diversion.');
        } else if (stepIndex === 6) {
          const res = await sentinelApi.approvePlan(sessionId, undefined, 'Demo Operator');
          syncEnvelope(res);
          setBannerNote('Step 7/8: Fresh Human Approval granted for revised Plan v3.');
        } else if (stepIndex === 7) {
          const res = await sentinelApi.executeSimulation(sessionId, 3);
          syncEnvelope(res);
          setRightTab('agentic');
          setBannerNote('Step 8/8: Simulated execution complete — all 9 incidents resolved in simulation!');
        }
        setDemoStep(stepIndex + 1);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Guided demo step failed');
        autoPlayRef.current = false;
        setIsAutoPlaying(false);
      } finally {
        setIsBusy(false);
      }
    },
    [sessionId, syncEnvelope],
  );

  const startAutoPlayDemo = useCallback(async () => {
    setView('command');
    autoPlayRef.current = true;
    setIsAutoPlaying(true);
    let step = demoStep >= DEMO_STEPS.length ? 0 : demoStep;
    if (step === 0) {
      setDemoStep(0);
    }
    while (autoPlayRef.current && step < DEMO_STEPS.length) {
      await executeDemoStep(step);
      step += 1;
      if (autoPlayRef.current && step < DEMO_STEPS.length) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    autoPlayRef.current = false;
    setIsAutoPlaying(false);
  }, [demoStep, executeDemoStep]);

  const stopAutoPlayDemo = () => {
    autoPlayRef.current = false;
    setIsAutoPlaying(false);
  };

  if (view === 'landing') {
    return (
      <LandingPage
        executionMode={state?.execution_mode || health?.llm.default_execution_mode || 'RULES'}
        onEnterCommandCenter={() => setView('command')}
        onLaunchGuidedDemo={() => {
          setView('command');
          setTimeout(() => {
            startAutoPlayDemo();
          }, 150);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#060A12] text-slate-100 flex flex-col">
      {/* Top Command Bar */}
      <header className="sticky top-0 z-30 border-b border-[#1E2B40] bg-[#080E1A]/95 backdrop-blur px-4 py-2">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setView('landing')}
              className="flex items-center gap-2 text-left hover:opacity-90"
            >
              <div className="w-7 h-7 rounded bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center font-mono text-xs font-bold text-cyan-300">
                S
              </div>
              <div>
                <div className="text-sm font-bold tracking-wider text-white leading-none">SENTINEL</div>
                <div className="text-[10px] font-mono text-slate-400">NOVA CITY OPS CENTER</div>
              </div>
            </button>

            <span className="hidden md:inline-block h-5 w-px bg-[#233248]" />

            <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-amber-500/15 text-amber-300 border border-amber-500/35">
              SIMULATION ONLY
            </span>

            {state && (
              <span
                title={
                  state.replay_metadata?.used_replay
                    ? state.replay_metadata.label
                    : health?.llm.configured
                      ? `Live LLM: ${health.llm.model}`
                      : 'Running deterministic fallback rules without external API key'
                }
                className="px-2 py-0.5 text-[10px] font-mono rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/35"
              >
                MODE: {state.execution_mode}
                {state.replay_metadata?.used_replay ? ' (Recorded LLM)' : ''}
              </span>
            )}

            <span className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-mono rounded bg-[#111927] text-slate-300 border border-[#233248]">
              RAG: {state?.retrieval_mode?.toUpperCase() || 'BM25'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {state && (
              <span className="text-[11px] font-mono text-slate-400 hidden lg:inline">
                Phase: <strong className="text-slate-200">{state.workflow_phase}</strong>
              </span>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={runOrchestration}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white rounded transition"
            >
              <Play className="w-3.5 h-3.5" />
              {state?.plan_versions.length ? 'Re-Run Initial Crisis' : 'Start Crisis Orchestration'}
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleReset}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#111927] hover:bg-[#192538] border border-[#233248] text-slate-300 rounded transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              Reset
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 space-y-3">
        {/* Guided Demo Controller */}
        <GuidedDemoBar
          currentStep={demoStep}
          isAutoPlaying={isAutoPlaying}
          isBusy={isBusy}
          onAutoPlay={startAutoPlayDemo}
          onStopAutoPlay={stopAutoPlayDemo}
          onNextStep={() => executeDemoStep(demoStep)}
          onReset={handleReset}
        />

        {/* Status / Error Alerts */}
        {errorMsg && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-red-950/35 border border-red-500/50 text-xs text-red-200">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              {errorMsg}
            </span>
            <button type="button" onClick={() => setErrorMsg(null)} className="text-[11px] underline">
              Dismiss
            </button>
          </div>
        )}

        {bannerNote && !errorMsg && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded bg-[#0C182B] border border-cyan-500/30 text-xs text-cyan-200">
            <span className="flex items-center gap-2">
              <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              {bannerNote}
            </span>
            <button type="button" onClick={() => setBannerNote(null)} className="text-[11px] text-slate-400 hover:text-white">
              Hide
            </button>
          </div>
        )}

        {/* 3-Column Operational Command Grid */}
        {!state ? (
          <div className="p-10 text-center text-sm text-slate-400 border border-[#233248] rounded">
            Connecting to Sentinel backend...
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
            {/* Left Rail: Incidents / Units / Shelters */}
            <div className="xl:col-span-3">
              <InventorySidebar
                state={state}
                selectedPlan={selectedPlan}
                highlightIncidentId={selectedEntity?.type === 'incident' ? selectedEntity.id : null}
                highlightUnitId={selectedEntity?.type === 'unit' ? selectedEntity.id : null}
                onSelectIncident={(id) => setSelectedEntity({ type: 'incident', id })}
                onSelectUnit={(id) => setSelectedEntity({ type: 'unit', id })}
                onSelectShelter={(id) => setSelectedEntity({ type: 'shelter', id })}
              />
            </div>

            {/* Center Column: Interactive Map + Human Approval + Crisis Injection */}
            <div className="xl:col-span-5 space-y-3">
              <NovaCityMap
                state={state}
                selectedPlan={selectedPlan}
                compareFromPlan={compareFromPlan}
                selectedEntity={selectedEntity}
                onSelectEntity={setSelectedEntity}
                highlightIncidentId={selectedEntity?.type === 'incident' ? selectedEntity.id : null}
                highlightUnitId={selectedEntity?.type === 'unit' ? selectedEntity.id : null}
              />

              {/* Mandatory Human Approval & Simulated Execution Gate */}
              <div className="p-3 rounded-md border border-[#233248] bg-[#080E1A] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Human-in-the-Loop Approval Gate
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      {awaitingApproval && latestPlan
                        ? `Plan v${latestPlan.version} (${latestPlan.evaluation?.score.total ?? '--'}/100) is PROPOSED and awaits your explicit authorization before simulated execution.`
                        : readyToExecute
                          ? `Plan v${latestPlan?.version} is ACTIVE and authorized for simulated dispatch.`
                          : state.execution_status === 'completed'
                            ? 'Simulated execution completed across all approved assignments.'
                            : 'Run Crisis Orchestration to generate and evaluate a response proposal.'}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!awaitingApproval || isBusy}
                      onClick={handleApprove}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-35 text-white transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve Simulated Dispatch
                    </button>
                    <button
                      type="button"
                      disabled={!readyToExecute || isBusy}
                      onClick={handleExecute}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-cyan-600 hover:bg-cyan-500 disabled:opacity-35 text-white transition"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Simulate Execution
                    </button>
                  </div>
                </div>
              </div>

              {/* Crisis Event & Natural-Language Injection Dock */}
              <div className="p-3 rounded-md border border-[#233248] bg-[#080E1A] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-red-300 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" />
                    Dynamic Crisis Event Injection
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">Triggers real state update + adaptive replan</span>
                </div>

                {/* Quick Escalation Triggers */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleInjectEvent({ event_type: 'bridge_blocked', target_id: 'B3' })}
                    className="px-2.5 py-1 text-[11px] font-mono rounded bg-red-950/35 hover:bg-red-900/45 border border-red-500/40 text-red-200 transition"
                  >
                    + Block Bridge B3
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleInjectEvent({ event_type: 'shelter_full', target_id: 'SH-RIVERSIDE' })}
                    className="px-2.5 py-1 text-[11px] font-mono rounded bg-amber-950/35 hover:bg-amber-900/45 border border-amber-500/40 text-amber-200 transition"
                  >
                    + Riverside Shelter Full
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleInjectEvent({ event_type: 'unit_unavailable', target_id: 'U-BOAT-1' })}
                    className="px-2.5 py-1 text-[11px] font-mono rounded bg-[#141E2F] hover:bg-[#1C2A42] border border-[#2D405B] text-slate-200 transition"
                  >
                    + Unit U-BOAT-1 Offline
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleInjectEvent({ event_type: 'additional_incident', target_id: 'N22' })}
                    className="px-2.5 py-1 text-[11px] font-mono rounded bg-[#141E2F] hover:bg-[#1C2A42] border border-[#2D405B] text-slate-200 transition"
                  >
                    + New Flood Surge Incident
                  </button>
                </div>

                {/* Natural Language Crisis Prompt */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!nlInput.trim()) return;
                    handleInjectEvent({ event_type: 'natural_language', natural_language_text: nlInput });
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={nlInput}
                    onChange={(e) => setNlInput(e.target.value)}
                    placeholder="Type natural-language crisis update..."
                    className="flex-1 px-2.5 py-1.5 text-xs bg-[#060A12] border border-[#233248] rounded text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={isBusy || !nlInput.trim()}
                    className="px-3 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white rounded inline-flex items-center gap-1 transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Inject &amp; Replan
                  </button>
                </form>
              </div>
            </div>

            {/* Right Rail: Agents, Plan/Evaluator, RAG/Comms, Agentic Evidence */}
            <div className="xl:col-span-4 bg-[#080E1A] border border-[#233248] rounded-md overflow-hidden">
              <div className="grid grid-cols-4 bg-[#0B1220] border-b border-[#1E2B40] text-[10.5px] font-mono">
                {[
                  { id: 'agents', label: 'Agents' },
                  { id: 'plan', label: 'Plan & Eval' },
                  { id: 'rag', label: 'RAG & SOPs' },
                  { id: 'agentic', label: 'Trace & Why' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setRightTab(t.id as RightTab)}
                    className={`py-2 px-1 text-center border-b-2 transition ${
                      rightTab === t.id
                        ? 'border-cyan-400 text-cyan-300 bg-[#0F1829]'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="p-2.5 max-h-[730px] overflow-y-auto">
                {rightTab === 'agents' && (
                  <AgentGraph
                    agents={state.agents}
                    messages={state.messages}
                    toolCalls={state.tool_calls}
                  />
                )}
                {rightTab === 'plan' && (
                  <PlanEvaluatorPanel
                    planVersions={state.plan_versions}
                    selectedPlan={selectedPlan}
                    onSelectPlanVersion={(v) => setSelectedPlanVersion(v)}
                    diff={customDiff}
                    compareMode={compareMode}
                    onToggleCompareMode={setCompareMode}
                  />
                )}
                {rightTab === 'rag' && (
                  <RagCommsPanel
                    chunks={state.retrieved_chunks}
                    briefing={state.briefing}
                    retrievalMode={state.retrieval_mode}
                    onQueryKnowledge={handleKnowledgeQuery}
                  />
                )}
                {rightTab === 'agentic' && <AgenticEvidencePanel state={state} />}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer Disclosure */}
      <footer className="border-t border-[#1B273A] bg-[#080E1A] px-4 py-2 text-[10.5px] text-slate-400">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
            Sentinel Prototype • All incidents, units, shelters, routes, and dispatches are simulated in fictional Nova City.
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-slate-500">
            <Cpu className="w-3 h-3" />
            Session: {sessionId}
          </span>
        </div>
      </footer>
    </div>
  );
}

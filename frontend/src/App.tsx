import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
import { SENTINEL_EASE } from './motion/primitives';
import type { HealthResponse, PlanDiff, SimulationState, StateEnvelope } from './types/sentinel';

type RightTab = 'plan' | 'diff' | 'agents' | 'rag' | 'agentic';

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

  const [demoStep, setDemoStep] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const autoPlayRef = React.useRef(false);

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

  useEffect(() => {
    if (!envelope?.state.plan_versions || envelope.state.plan_versions.length < 2) {
      setCustomDiff(null);
      return;
    }
    setCustomDiff(compareMode === 'baseline' ? envelope.baseline_diff : envelope.latest_diff);
  }, [compareMode, envelope]);

  const state: SimulationState | null = envelope?.state || null;

  const selectedPlan = useMemo(() => {
    if (!state || !state.plan_versions.length) return null;
    if (selectedPlanVersion !== null) {
      return (
        state.plan_versions.find((p) => p.version === selectedPlanVersion) ||
        state.plan_versions[state.plan_versions.length - 1]
      );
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
      setRightTab('diff');
      const labels = (res.applied_events || []).map((e) => e.label).join(' + ');
      setBannerNote(
        res.replan_result
          ? `Event applied (${labels}) → Adaptive replan created Plan v${res.replan_result.version} awaiting approval.`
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
          setBannerNote('Step 5/8: Bridge B3 blockage + Riverside full triggered adaptive replan → Plan v3 PROPOSED.');
        } else if (stepIndex === 5) {
          setCompareMode('latest');
          setRightTab('diff');
          setBannerNote('Step 6/8: Comparing v2 → v3: B1 detours, U-EVAC-1 → U-EVAC-3 reallocation & shelter diversion.');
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

  const tabs: { id: RightTab; label: string }[] = [
    { id: 'plan', label: 'Plan & Eval' },
    { id: 'diff', label: 'Plan Diff' },
    { id: 'agents', label: 'Agents' },
    { id: 'rag', label: 'RAG & SOPs' },
    { id: 'agentic', label: 'Trace & Why' },
  ];

  return (
    <div className="min-h-screen bg-[#05080F] text-[#EAE8E3] sentinel-atmosphere flex flex-col">
      {/* Slim Executive Top Bar */}
      <header className="md:sticky top-0 z-30 border-b border-white/[0.08] bg-[#05080F]/95 backdrop-blur-md px-3 sm:px-4 py-2">
        <div className="max-w-[1640px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setView('landing')}
              className="flex items-center gap-2 text-left hover:opacity-85 transition"
              title="Back to Sentinel Narrative"
            >
              <div className="w-6 h-6 rounded-sm bg-sky-400/15 border border-sky-400/45 flex items-center justify-center font-mono text-[11px] font-bold text-sky-300">
                S
              </div>
              <div>
                <div className="font-display text-sm font-semibold tracking-[0.14em] text-[#EAE8E3] leading-none">
                  SENTINEL
                </div>
                <div className="text-[9.5px] font-mono text-slate-400 hidden sm:block">NOVA CITY COMMAND</div>
              </div>
            </button>

            <span className="hidden md:inline-block h-4 w-px bg-white/[0.1]" />

            <span className="px-2 py-0.5 text-[9.5px] font-mono rounded-sm bg-amber-500/10 text-amber-300 border border-amber-500/30">
              SIMULATION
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
                className="px-2 py-0.5 text-[9.5px] font-mono rounded-sm bg-sky-400/10 text-sky-300 border border-sky-400/30"
              >
                MODE: {state.execution_mode}
              </span>
            )}

            <span className="hidden sm:inline-block px-2 py-0.5 text-[9.5px] font-mono rounded-sm bg-[#0C1322] text-slate-300 border border-white/[0.08]">
              RAG: {state?.retrieval_mode?.toUpperCase() || 'BM25'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {state && (
              <span className="text-[10.5px] font-mono text-slate-400 hidden lg:inline">
                Phase: <strong className="text-[#EAE8E3]">{state.workflow_phase}</strong>
              </span>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={runOrchestration}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-sky-500 hover:bg-sky-400 disabled:opacity-45 text-[#04101B] rounded-sm transition"
            >
              <Play className="w-3 h-3 fill-current" />
              {state?.plan_versions.length ? 'Re-Run Crisis' : 'Start Crisis Orchestration'}
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleReset}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0B111E] hover:bg-[#131D31] border border-white/[0.1] text-slate-300 rounded-sm transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
              Reset
            </button>
          </div>
        </div>
      </header>

      {/* Main Command Workspace */}
      <main className="flex-1 max-w-[1640px] w-full mx-auto p-3 space-y-2.5">
        <GuidedDemoBar
          currentStep={demoStep}
          isAutoPlaying={isAutoPlaying}
          isBusy={isBusy}
          onAutoPlay={startAutoPlayDemo}
          onStopAutoPlay={stopAutoPlayDemo}
          onNextStep={() => executeDemoStep(demoStep)}
          onReset={handleReset}
        />

        <AnimatePresence>
          {errorMsg && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-sm bg-red-950/35 border border-red-500/45 text-xs text-red-200"
            >
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                {errorMsg}
              </span>
              <button type="button" onClick={() => setErrorMsg(null)} className="text-[11px] underline">
                Dismiss
              </button>
            </motion.div>
          )}

          {bannerNote && !errorMsg && (
            <motion.div
              key={bannerNote}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: SENTINEL_EASE }}
              className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-sm bg-[#091323] border border-sky-400/25 text-xs text-sky-200"
            >
              <span className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                {bannerNote}
              </span>
              <button type="button" onClick={() => setBannerNote(null)} className="text-[11px] text-slate-400 hover:text-white">
                Hide
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {!state ? (
          <div className="p-12 text-center text-sm text-slate-400 border border-white/[0.08] rounded-sm">
            Connecting to Sentinel backend...
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-[265px_minmax(0,1fr)_420px] gap-3 items-start">
            {/* Left Situation Rail */}
            <InventorySidebar
              state={state}
              selectedPlan={selectedPlan}
              highlightIncidentId={selectedEntity?.type === 'incident' ? selectedEntity.id : null}
              highlightUnitId={selectedEntity?.type === 'unit' ? selectedEntity.id : null}
              onSelectIncident={(id) => setSelectedEntity({ type: 'incident', id })}
              onSelectUnit={(id) => setSelectedEntity({ type: 'unit', id })}
              onSelectShelter={(id) => setSelectedEntity({ type: 'shelter', id })}
            />

            {/* Central Expansive Map & Human Command Docks */}
            <div className="space-y-2.5 min-w-0">
              <NovaCityMap
                state={state}
                selectedPlan={selectedPlan}
                compareFromPlan={compareFromPlan}
                selectedEntity={selectedEntity}
                onSelectEntity={setSelectedEntity}
                highlightIncidentId={selectedEntity?.type === 'incident' ? selectedEntity.id : null}
                highlightUnitId={selectedEntity?.type === 'unit' ? selectedEntity.id : null}
              />

              {/* Human Approval Gate Strip */}
              <div className="px-3.5 py-2.5 rounded-sm border border-white/[0.1] bg-[#070C17] flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-amber-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Human Approval Gate
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5">
                    {awaitingApproval && latestPlan
                      ? `Plan v${latestPlan.version} (${latestPlan.evaluation?.score.total ?? '--'}/100) is PROPOSED and awaits operator sign-off.`
                      : readyToExecute
                        ? `Plan v${latestPlan?.version} is ACTIVE and authorized for simulated dispatch.`
                        : state.execution_status === 'completed'
                          ? 'Simulated dispatch execution completed across all approved assignments.'
                          : 'Start Orchestration to generate and validate a crisis plan.'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!awaitingApproval || isBusy}
                    onClick={handleApprove}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-sm bg-emerald-500 hover:bg-emerald-400 disabled:opacity-30 text-[#03140E] transition"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve Simulated Dispatch
                  </button>
                  <button
                    type="button"
                    disabled={!readyToExecute || isBusy}
                    onClick={handleExecute}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-sm bg-sky-500 hover:bg-sky-400 disabled:opacity-30 text-[#04101B] transition"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Simulate Execution
                  </button>
                </div>
              </div>

              {/* Crisis Escalation & Natural-Language Injection Strip */}
              <div className="px-3.5 py-2.5 rounded-sm border border-white/[0.1] bg-[#070C17] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10.5px] font-mono uppercase tracking-[0.12em] text-red-300 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5" />
                    Crisis Escalation Injector
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleInjectEvent({ event_type: 'bridge_blocked', target_id: 'B3' })}
                      className="px-2 py-0.5 text-[10.5px] font-mono rounded-sm bg-red-950/35 hover:bg-red-900/45 border border-red-500/35 text-red-200 transition"
                    >
                      + Block B3
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleInjectEvent({ event_type: 'shelter_full', target_id: 'SH-RIVERSIDE' })}
                      className="px-2 py-0.5 text-[10.5px] font-mono rounded-sm bg-amber-950/35 hover:bg-amber-900/45 border border-amber-500/35 text-amber-200 transition"
                    >
                      + Riverside Full
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleInjectEvent({ event_type: 'unit_unavailable', target_id: 'U-BOAT-1' })}
                      className="px-2 py-0.5 text-[10.5px] font-mono rounded-sm bg-[#0E1626] hover:bg-[#162238] border border-white/[0.1] text-slate-200 transition"
                    >
                      + U-BOAT-1 Offline
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleInjectEvent({ event_type: 'additional_incident', target_id: 'N22' })}
                      className="px-2 py-0.5 text-[10.5px] font-mono rounded-sm bg-[#0E1626] hover:bg-[#162238] border border-white/[0.1] text-slate-200 transition"
                    >
                      + Surge Incident
                    </button>
                  </div>
                </div>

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
                    placeholder="Type crisis event (e.g. Bridge B3 is blocked and Riverside Shelter reached capacity)..."
                    className="flex-1 px-2.5 py-1.5 text-xs bg-[#05080F] border border-white/[0.1] rounded-sm text-[#EAE8E3] placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="submit"
                    disabled={isBusy || !nlInput.trim()}
                    className="px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-[#05080F] rounded-sm inline-flex items-center gap-1 transition"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Inject &amp; Replan
                  </button>
                </form>
              </div>
            </div>

            {/* Right Contextual Intelligence Drawer */}
            <div className="bg-[#070C17] border border-white/[0.1] rounded-sm overflow-hidden">
              <div className="grid grid-cols-5 bg-[#090F1D] border-b border-white/[0.08] text-[10px] font-mono relative">
                {tabs.map((t) => {
                  const active = rightTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setRightTab(t.id)}
                      className={`relative py-2.5 px-1 text-center transition ${
                        active ? 'text-sky-300 bg-white/[0.03]' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {t.label}
                      {active && (
                        <motion.div
                          layoutId="right-tab-underline"
                          className="absolute bottom-0 left-0 right-0 h-[2px] bg-sky-400"
                          transition={{ duration: 0.25, ease: SENTINEL_EASE }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="p-3 max-h-[750px] overflow-y-auto">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={rightTab}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: SENTINEL_EASE }}
                  >
                    {rightTab === 'plan' && (
                      <PlanEvaluatorPanel
                        mode="overview"
                        planVersions={state.plan_versions}
                        selectedPlan={selectedPlan}
                        onSelectPlanVersion={(v) => setSelectedPlanVersion(v)}
                        diff={customDiff}
                        compareMode={compareMode}
                        onToggleCompareMode={setCompareMode}
                      />
                    )}
                    {rightTab === 'diff' && (
                      <PlanEvaluatorPanel
                        mode="diff"
                        planVersions={state.plan_versions}
                        selectedPlan={selectedPlan}
                        onSelectPlanVersion={(v) => setSelectedPlanVersion(v)}
                        diff={customDiff}
                        compareMode={compareMode}
                        onToggleCompareMode={setCompareMode}
                      />
                    )}
                    {rightTab === 'agents' && (
                      <AgentGraph
                        agents={state.agents}
                        messages={state.messages}
                        toolCalls={state.tool_calls}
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
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-white/[0.07] bg-[#060A13] px-4 py-2 text-[10.5px] text-slate-500">
        <div className="max-w-[1640px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-400/80" />
            Sentinel Prototype • Fictional Nova City crisis simulation; not an operational dispatch system.
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono">
            <Cpu className="w-3 h-3" />
            Session: {sessionId}
          </span>
        </div>
      </footer>
    </div>
  );
}

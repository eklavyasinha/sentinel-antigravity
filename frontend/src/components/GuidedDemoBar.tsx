import React from 'react';
import { FastForward, Pause, Play, RotateCcw, Sparkles } from 'lucide-react';

export interface DemoStepSpec {
  step: number;
  title: string;
  description: string;
}

export const DEMO_STEPS: DemoStepSpec[] = [
  { step: 1, title: 'Initialize Nova City', description: 'Load 25-node city graph, 9 incidents, 13 units, 4 shelters.' },
  { step: 2, title: 'Run Crisis Orchestration', description: 'Orchestrator delegates Triage + BM25 RAG → Baseline v1 → Critique → Plan v2.' },
  { step: 3, title: 'Inspect Baseline Critique', description: 'Review Evaluator rejection of v1 (INC-07 uncovered & Riverside overflow).' },
  { step: 4, title: 'Approve Plan v2 Dispatch', description: 'Human operator approves constraint-aware Plan v2 (status → ACTIVE).' },
  { step: 5, title: 'Inject B3 Blockage + Shelter Full', description: 'NL crisis invalidates B3/Riverside routes & triggers adaptive Plan v3.' },
  { step: 6, title: 'Inspect Plan Diff (v2 → v3)', description: 'Compare ghost B3 routes vs B1 detours, U-EVAC-3 reallocation & shelter diversion.' },
  { step: 7, title: 'Approve Revised Plan v3', description: 'Fresh human operator approval on Plan v3 prior to simulated dispatch.' },
  { step: 8, title: 'Simulate Approved Execution', description: 'Execute approved Plan v3 across Nova City simulation & verify resolved state.' },
];

interface GuidedDemoBarProps {
  currentStep: number;
  isAutoPlaying: boolean;
  isBusy: boolean;
  onAutoPlay: () => void;
  onStopAutoPlay: () => void;
  onNextStep: () => void;
  onReset: () => void;
}

export const GuidedDemoBar: React.FC<GuidedDemoBarProps> = ({
  currentStep,
  isAutoPlaying,
  isBusy,
  onAutoPlay,
  onStopAutoPlay,
  onNextStep,
  onReset,
}) => {
  const activeMeta = DEMO_STEPS[Math.min(currentStep, DEMO_STEPS.length - 1)];

  return (
    <div className="bg-[#080E1A] border border-white/[0.1] rounded-sm px-3.5 py-2 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider bg-sky-400/15 text-sky-300 border border-sky-400/35 rounded-sm shrink-0">
            <Sparkles className="w-3 h-3" />
            Demo {Math.min(currentStep, DEMO_STEPS.length)}/{DEMO_STEPS.length}
          </span>
          <div className="text-xs text-slate-200 truncate">
            <strong className="text-[#EAE8E3]">{activeMeta.title}:</strong>{' '}
            <span className="text-slate-400">{activeMeta.description}</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isAutoPlaying ? (
            <button
              type="button"
              disabled={isBusy || currentStep >= DEMO_STEPS.length}
              onClick={onAutoPlay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#EAE8E3] hover:bg-white disabled:opacity-40 text-[#05080F] rounded-sm transition"
            >
              <Play className="w-3 h-3 fill-current" />
              Run Guided Demo
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopAutoPlay}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-[#05080F] rounded-sm transition"
            >
              <Pause className="w-3 h-3 fill-current" />
              Pause Demo
            </button>
          )}

          <button
            type="button"
            disabled={isBusy || isAutoPlaying || currentStep >= DEMO_STEPS.length}
            onClick={onNextStep}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0E1626] hover:bg-[#162238] border border-white/[0.12] disabled:opacity-40 text-slate-100 rounded-sm transition"
          >
            <FastForward className="w-3.5 h-3.5" />
            Next Step
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onReset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#0B111E] hover:bg-[#131D31] border border-white/[0.08] text-slate-300 rounded-sm transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Crisp 8-Step Segmented Progress Track */}
      <div className="grid grid-cols-8 gap-1">
        {DEMO_STEPS.map((s, idx) => {
          const done = idx < currentStep;
          const active = idx === currentStep && currentStep < DEMO_STEPS.length;
          return (
            <div
              key={s.step}
              title={`${s.step}. ${s.title}`}
              className={`h-1 rounded-full transition-colors duration-300 ${
                done ? 'bg-emerald-400' : active ? 'bg-sky-400' : 'bg-white/[0.08]'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};

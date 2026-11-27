import React from 'react';
import { FastForward, Pause, Play, RotateCcw } from 'lucide-react';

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
    <div className="bg-[#FBF8F1] border border-black/[0.08] rounded-[18px] px-4 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider bg-[#FA0E1C] text-white rounded-full shrink-0">
            Demo {Math.min(currentStep, DEMO_STEPS.length)}/{DEMO_STEPS.length}
          </span>
          <div className="text-xs text-[#46423A] truncate">
            <strong className="text-[#1C1A17] font-semibold">{activeMeta.title}:</strong>{' '}
            <span>{activeMeta.description}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isAutoPlaying ? (
            <button
              type="button"
              disabled={isBusy || currentStep >= DEMO_STEPS.length}
              onClick={onAutoPlay}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#FA0E1C] hover:bg-[#D90B17] disabled:opacity-40 text-white rounded-full transition"
            >
              <Play className="w-3 h-3 fill-current" />
              Run Guided Demo
            </button>
          ) : (
            <button
              type="button"
              onClick={onStopAutoPlay}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#1C1A17] hover:bg-black text-white rounded-full transition"
            >
              <Pause className="w-3 h-3 fill-current" />
              Pause Demo
            </button>
          )}

          <button
            type="button"
            disabled={isBusy || isAutoPlaying || currentStep >= DEMO_STEPS.length}
            onClick={onNextStep}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium bg-[#EFE9DB] hover:bg-[#E3DDCE] border border-black/[0.08] disabled:opacity-40 text-[#1C1A17] rounded-full transition"
          >
            <FastForward className="w-3.5 h-3.5" />
            Next Step
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onReset}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-transparent hover:bg-[#EFE9DB] border border-black/[0.08] text-[#46423A] rounded-full transition"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>

      <div className="grid grid-cols-8 gap-1.5">
        {DEMO_STEPS.map((s, idx) => {
          const done = idx < currentStep;
          const active = idx === currentStep && currentStep < DEMO_STEPS.length;
          return (
            <div
              key={s.step}
              title={`${s.step}. ${s.title}`}
              className={`h-1 rounded-full transition-colors duration-300 ${
                done ? 'bg-[#1C1A17]' : active ? 'bg-[#FA0E1C]' : 'bg-black/[0.08]'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};

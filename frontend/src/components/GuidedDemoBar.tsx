import React from 'react';
import { FastForward, Pause, Play, RotateCcw, Sparkles } from 'lucide-react';

export interface DemoStepSpec {
  step: number;
  title: string;
  description: string;
}

export const DEMO_STEPS: DemoStepSpec[] = [
  { step: 1, title: 'Initialize Nova City', description: 'Load 25-node city graph, 9 incidents, 13 units, 4 shelters.' },
  { step: 2, title: 'Run Crisis Orchestration', description: 'Orchestrator delegates Triage + BM25 RAG -> Baseline v1 -> Critique -> Plan v2.' },
  { step: 3, title: 'Inspect Baseline Critique', description: 'Review Evaluator rejection of v1 (INC-07 uncovered & Riverside overflow).' },
  { step: 4, title: 'Approve Plan v2 Dispatch', description: 'Human operator approves constraint-aware Plan v2 (status -> ACTIVE).' },
  { step: 5, title: 'Inject B3 Blockage & Shelter Full', description: 'NL crisis event invalidates B3/Riverside assignments & triggers adaptive Plan v3.' },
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
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0B1323] border border-cyan-500/30 rounded-md">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-bold uppercase bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 rounded shrink-0">
          <Sparkles className="w-3 h-3" />
          Guided Demo {Math.min(currentStep, DEMO_STEPS.length)}/{DEMO_STEPS.length}
        </span>
        <div className="text-xs text-slate-200 truncate">
          <strong className="text-white">{activeMeta.title}:</strong>{' '}
          <span className="text-slate-300">{activeMeta.description}</span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!isAutoPlaying ? (
          <button
            type="button"
            disabled={isBusy || currentStep >= DEMO_STEPS.length}
            onClick={onAutoPlay}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-white rounded transition"
          >
            <Play className="w-3.5 h-3.5" />
            Run Guided Demo
          </button>
        ) : (
          <button
            type="button"
            onClick={onStopAutoPlay}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white rounded transition"
          >
            <Pause className="w-3.5 h-3.5" />
            Pause Demo
          </button>
        )}

        <button
          type="button"
          disabled={isBusy || isAutoPlaying || currentStep >= DEMO_STEPS.length}
          onClick={onNextStep}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#142034] hover:bg-[#1C2C46] border border-[#2A3D5C] disabled:opacity-45 text-slate-100 rounded transition"
        >
          <FastForward className="w-3.5 h-3.5" />
          Next Step
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={onReset}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#141A26] hover:bg-[#1E2738] border border-[#2A374C] text-slate-300 rounded transition"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>
    </div>
  );
};

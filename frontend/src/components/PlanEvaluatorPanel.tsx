import React from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, ArrowRightLeft, CheckCircle2, GitCompare, ShieldCheck } from 'lucide-react';
import { AnimatedNumber, SENTINEL_EASE } from '../motion/primitives';
import type { PlanDiff, PlanVersion } from '../types/sentinel';

interface PlanEvaluatorPanelProps {
  mode: 'overview' | 'diff';
  planVersions: PlanVersion[];
  selectedPlan: PlanVersion | null;
  onSelectPlanVersion: (version: number) => void;
  diff: PlanDiff | null;
  compareMode: 'baseline' | 'latest';
  onToggleCompareMode: (mode: 'baseline' | 'latest') => void;
}

const RUBRIC_MAX: Record<string, { label: string; max: number }> = {
  incident_coverage: { label: 'Incident Coverage', max: 30 },
  route_feasibility: { label: 'Route Feasibility', max: 20 },
  resource_feasibility: { label: 'Resource Feasibility', max: 15 },
  priority_alignment: { label: 'Priority Alignment', max: 15 },
  shelter_feasibility: { label: 'Shelter Feasibility', max: 10 },
  conflict_prevention: { label: 'Conflict Prevention', max: 10 },
};

export const PlanEvaluatorPanel: React.FC<PlanEvaluatorPanelProps> = ({
  mode,
  planVersions,
  selectedPlan,
  onSelectPlanVersion,
  diff,
  compareMode,
  onToggleCompareMode,
}) => {
  if (!planVersions.length || !selectedPlan) {
    return (
      <div className="p-6 text-center text-xs text-[#6F6A5E] border border-dashed border-black/15 rounded-[16px]">
        No plan generated yet. Start Crisis Orchestration or Guided Demo to generate Plan v1 (Baseline) and Plan v2 (Constraint-Aware).
      </div>
    );
  }

  const evalReport = selectedPlan.evaluation;

  if (mode === 'diff') {
    if (planVersions.length < 2 || !diff) {
      return (
        <div className="p-6 text-center text-xs text-[#6F6A5E] border border-dashed border-black/15 rounded-[16px]">
          At least two plan versions are required to inspect plan revisions.
        </div>
      );
    }

    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-mono uppercase tracking-[0.08em] text-[#1C1A17] font-semibold flex items-center gap-1.5">
            <GitCompare className="w-3.5 h-3.5 text-[#FA0E1C]" />
            Revision Diff • v{diff.from_version} → v{diff.to_version}
          </span>
          {planVersions.length >= 3 && (
            <div className="flex border border-black/10 rounded-full overflow-hidden text-[10px] font-mono bg-[#F4EFE4] p-0.5">
              <button
                type="button"
                onClick={() => onToggleCompareMode('baseline')}
                className={`px-2.5 py-0.5 rounded-full transition ${
                  compareMode === 'baseline' ? 'bg-[#1C1A17] text-white' : 'text-[#6F6A5E]'
                }`}
              >
                v1→v2
              </button>
              <button
                type="button"
                onClick={() => onToggleCompareMode('latest')}
                className={`px-2.5 py-0.5 rounded-full transition ${
                  compareMode === 'latest' ? 'bg-[#1C1A17] text-white' : 'text-[#6F6A5E]'
                }`}
              >
                v{planVersions.length - 1}→v{planVersions.length}
              </button>
            </div>
          )}
        </div>

        <div className="p-3.5 bg-[#F4EFE4] border border-black/[0.07] rounded-[16px] flex items-center justify-between font-mono">
          <div>
            <div className="text-[9.5px] text-[#6F6A5E]">FROM v{diff.from_version}</div>
            <div className="text-base font-bold text-[#46423A]">{diff.from_score}/100</div>
          </div>
          <div className="text-center">
            <div className="text-[9.5px] text-[#6F6A5E]">SCORE DELTA</div>
            <div className={`text-sm font-bold ${diff.score_delta >= 0 ? 'text-emerald-700' : 'text-[#B8000C]'}`}>
              {diff.score_delta >= 0 ? '+' : ''}
              <AnimatedNumber value={diff.score_delta} decimals={1} />
            </div>
          </div>
          <div className="text-right">
            <div className="text-[9.5px] text-[#6F6A5E]">TO v{diff.to_version}</div>
            <div className="text-base font-bold text-[#1C1A17]">{diff.to_score}/100</div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center font-mono">
          <div className="p-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.06]">
            <div className="text-[9px] text-[#6F6A5E]">ROUTES</div>
            <div className="text-sm font-bold text-[#00254D]">{diff.routes_changed_count}</div>
          </div>
          <div className="p-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.06]">
            <div className="text-[9px] text-[#6F6A5E]">REALLOC</div>
            <div className="text-sm font-bold text-[#B8000C]">{diff.units_reallocated_count}</div>
          </div>
          <div className="p-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.06]">
            <div className="text-[9px] text-[#6F6A5E]">SHELTER</div>
            <div className="text-sm font-bold text-amber-800">{diff.shelters_changed_count}</div>
          </div>
          <div className="p-2 rounded-[12px] bg-[#F4EFE4] border border-black/[0.06]">
            <div className="text-[9px] text-[#6F6A5E]">KEPT ACT</div>
            <div className="text-sm font-bold text-emerald-700">{diff.preserved_active_count}</div>
          </div>
        </div>

        <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
          {diff.changes.map((chg, idx) => {
            const badgeColor =
              chg.change_type === 'unchanged'
                ? 'bg-emerald-500/15 text-emerald-800 border-emerald-600/25'
                : chg.change_type === 'unit_reallocated' || chg.change_type === 'newly_covered'
                  ? 'bg-[#FA0E1C]/12 text-[#B8000C] border-[#FA0E1C]/30'
                  : chg.change_type === 'shelter_changed'
                    ? 'bg-amber-500/15 text-amber-800 border-amber-600/25'
                    : 'bg-[#00254D]/10 text-[#00254D] border-[#00254D]/25';
            return (
              <motion.div
                key={chg.incident_id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: idx * 0.02, ease: SENTINEL_EASE }}
                className="p-2.5 rounded-[14px] bg-[#F4EFE4]/60 border border-black/[0.07] text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#1C1A17]">
                    {chg.incident_id} • {chg.incident_title}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full border text-[8.5px] font-mono uppercase shrink-0 ${badgeColor}`}>
                    {chg.change_type.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-[#46423A] mt-1 leading-snug">{chg.reason}</div>
              </motion.div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Pill Plan Version Selector */}
      <div className="flex flex-wrap items-center gap-1.5">
        {planVersions.map((pv) => {
          const isSelected = pv.plan_id === selectedPlan.plan_id;
          const activeClass =
            pv.status === 'ACTIVE'
              ? 'bg-emerald-700 text-white border-emerald-700'
              : pv.status === 'NEEDS_REVISION' || pv.strategy === 'baseline_greedy'
                ? 'bg-[#FA0E1C] text-white border-[#FA0E1C]'
                : 'bg-[#1C1A17] text-white border-[#1C1A17]';
          return (
            <button
              key={pv.plan_id}
              type="button"
              onClick={() => onSelectPlanVersion(pv.version)}
              className={`px-3 py-1 rounded-full border text-[11px] font-mono transition ${
                isSelected ? activeClass : 'bg-[#F4EFE4] border-black/10 text-[#46423A] hover:bg-[#EFE9DB]'
              }`}
            >
              v{pv.version} • {pv.evaluation ? `${pv.evaluation.score.total}/100` : pv.status}
            </button>
          );
        })}
      </div>

      {/* Evaluator Rubric Summary */}
      {evalReport && (
        <div className="p-3.5 bg-[#F4EFE4]/75 border border-black/[0.07] rounded-[16px] space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-mono uppercase tracking-[0.08em] text-[#6F6A5E]">
                Plan v{selectedPlan.version} ({selectedPlan.strategy})
              </div>
              <div className="text-xs font-medium text-[#1C1A17] mt-0.5 leading-snug">{evalReport.summary}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-serif text-3xl font-medium text-[#1C1A17] leading-none">
                <AnimatedNumber value={evalReport.score.total} decimals={1} />
              </div>
              <span
                className={`inline-block mt-1 px-2 py-0.5 text-[9px] font-mono font-bold rounded-full ${
                  evalReport.verdict === 'APPROVED_PROPOSAL'
                    ? 'bg-emerald-500/15 text-emerald-800 border border-emerald-600/30'
                    : 'bg-[#FA0E1C]/12 text-[#B8000C] border border-[#FA0E1C]/35'
                }`}
              >
                {evalReport.verdict}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {Object.entries(RUBRIC_MAX).map(([key, meta]) => {
              const val = Number((evalReport.score as unknown as Record<string, number>)[key] ?? 0);
              const pct = Math.min(100, Math.round((val / meta.max) * 100));
              const barColor = pct >= 85 ? 'bg-emerald-600' : pct >= 60 ? 'bg-amber-500' : 'bg-[#FA0E1C]';
              return (
                <div key={key} className="bg-[#FBF8F1] p-2 rounded-[10px] border border-black/[0.06]">
                  <div className="flex justify-between text-[10px] font-mono mb-1">
                    <span className="text-[#46423A]">{meta.label}</span>
                    <span className="text-[#1C1A17] font-semibold">
                      {val}/{meta.max}
                    </span>
                  </div>
                  <div className="h-1 bg-black/[0.08] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.45, ease: SENTINEL_EASE }}
                      className={`h-full ${barColor}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {evalReport.critiques.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[10px] font-mono uppercase text-[#B8000C] flex items-center gap-1 font-semibold">
                <AlertTriangle className="w-3 h-3" />
                Deterministic Critiques ({evalReport.critiques.length})
              </div>
              {evalReport.critiques.map((c, idx) => (
                <div
                  key={`${c.code}-${idx}`}
                  className={`p-2.5 rounded-[12px] border text-[11px] ${
                    c.severity === 'critical'
                      ? 'bg-[#FA0E1C]/10 border-[#FA0E1C]/30 text-[#7A0912]'
                      : 'bg-amber-500/12 border-amber-600/25 text-amber-950'
                  }`}
                >
                  <div className="font-mono text-[10px] font-bold">{c.code}</div>
                  <div className="mt-0.5 leading-snug">{c.message}</div>
                  {c.recommendation && (
                    <div className="mt-1 text-[10px] opacity-85">Fix: {c.recommendation}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {evalReport.passed_checks.length > 0 && (
            <div className="space-y-1 pt-1">
              {evalReport.passed_checks.map((chk, idx) => (
                <div key={idx} className="flex items-center gap-1.5 text-[10.5px] text-emerald-800">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span>{chk}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Assignments Summary */}
      <div className="p-3 bg-[#F4EFE4]/60 border border-black/[0.07] rounded-[16px]">
        <div className="text-[10px] font-mono uppercase tracking-wider text-[#6F6A5E] mb-2 flex items-center gap-1.5">
          <ArrowRightLeft className="w-3 h-3 text-[#FA0E1C]" />
          Plan v{selectedPlan.version} Assignments ({selectedPlan.assignments.length})
        </div>
        <div className="space-y-1 max-h-[210px] overflow-y-auto pr-1">
          {selectedPlan.assignments.map((a) => (
            <div
              key={a.assignment_id}
              className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[10px] text-[10.5px] font-mono border ${
                a.status === 'INVALIDATED'
                  ? 'bg-[#FA0E1C]/10 border-[#FA0E1C]/30 text-[#7A0912]'
                  : a.status === 'ACTIVE' || a.status === 'COMPLETED'
                    ? 'bg-emerald-500/10 border-emerald-600/25 text-emerald-900'
                    : 'bg-[#FBF8F1] border-black/[0.06] text-[#1C1A17]'
              }`}
            >
              <span>
                {a.incident_id} ← <strong>{a.unit_id}</strong>
                {a.shelter_id ? ` → ${a.shelter_id}` : ''}
              </span>
              <span className="text-[9.5px] opacity-75">
                cost {a.route_to_incident.total_cost} • {a.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {selectedPlan.approved_by && (
        <div className="flex items-center gap-2 p-2.5 rounded-[12px] bg-emerald-500/12 border border-emerald-600/25 text-[11px] text-emerald-900 font-mono">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          Authorized by {selectedPlan.approved_by}
        </div>
      )}
    </div>
  );
};

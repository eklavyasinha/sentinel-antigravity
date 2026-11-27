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
      <div className="p-5 text-center text-xs text-slate-400 border border-dashed border-white/[0.1] rounded-sm">
        No plan generated yet. Start Crisis Orchestration or Guided Demo to generate Plan v1 (Baseline) and Plan v2 (Constraint-Aware).
      </div>
    );
  }

  const evalReport = selectedPlan.evaluation;

  if (mode === 'diff') {
    if (planVersions.length < 2 || !diff) {
      return (
        <div className="p-5 text-center text-xs text-slate-400 border border-dashed border-white/[0.1] rounded-sm">
          At least two plan versions are required to display a plan diff.
        </div>
      );
    }

    return (
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-sky-300 flex items-center gap-1.5">
            <GitCompare className="w-3.5 h-3.5" />
            Revision Diff • v{diff.from_version} → v{diff.to_version}
          </span>
          {planVersions.length >= 3 && (
            <div className="flex border border-white/[0.12] rounded-sm overflow-hidden text-[10px] font-mono">
              <button
                type="button"
                onClick={() => onToggleCompareMode('baseline')}
                className={`px-2 py-0.5 transition ${
                  compareMode === 'baseline' ? 'bg-sky-400/20 text-sky-300' : 'bg-[#090F1D] text-slate-400'
                }`}
              >
                v1→v2
              </button>
              <button
                type="button"
                onClick={() => onToggleCompareMode('latest')}
                className={`px-2 py-0.5 transition ${
                  compareMode === 'latest' ? 'bg-sky-400/20 text-sky-300' : 'bg-[#090F1D] text-slate-400'
                }`}
              >
                v{planVersions.length - 1}→v{planVersions.length}
              </button>
            </div>
          )}
        </div>

        {/* Score Transition Header */}
        <div className="p-3 bg-[#070C17] border border-white/[0.1] rounded-sm flex items-center justify-between font-mono">
          <div>
            <div className="text-[10px] text-slate-500">FROM v{diff.from_version}</div>
            <div className="text-base font-bold text-slate-300">{diff.from_score}/100</div>
          </div>
          <div className="text-center">
            <div className="text-[9.5px] text-slate-500">SCORE DELTA</div>
            <div className={`text-sm font-bold ${diff.score_delta >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
              {diff.score_delta >= 0 ? '+' : ''}
              <AnimatedNumber value={diff.score_delta} decimals={1} />
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-slate-500">TO v{diff.to_version}</div>
            <div className="text-base font-bold text-sky-300">{diff.to_score}/100</div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center font-mono">
          <div className="p-2 rounded-sm bg-[#090F1D] border border-white/[0.08]">
            <div className="text-[9px] text-slate-500">ROUTES</div>
            <div className="text-sm font-bold text-sky-300">{diff.routes_changed_count}</div>
          </div>
          <div className="p-2 rounded-sm bg-[#090F1D] border border-white/[0.08]">
            <div className="text-[9px] text-slate-500">REALLOC</div>
            <div className="text-sm font-bold text-amber-300">{diff.units_reallocated_count}</div>
          </div>
          <div className="p-2 rounded-sm bg-[#090F1D] border border-white/[0.08]">
            <div className="text-[9px] text-slate-500">SHELTER</div>
            <div className="text-sm font-bold text-violet-300">{diff.shelters_changed_count}</div>
          </div>
          <div className="p-2 rounded-sm bg-[#090F1D] border border-white/[0.08]">
            <div className="text-[9px] text-slate-500">KEPT ACT</div>
            <div className="text-sm font-bold text-emerald-300">{diff.preserved_active_count}</div>
          </div>
        </div>

        <div className="space-y-1.5 max-h-[450px] overflow-y-auto pr-1">
          {diff.changes.map((chg, idx) => {
            const badgeColor =
              chg.change_type === 'unchanged'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                : chg.change_type === 'unit_reallocated' || chg.change_type === 'newly_covered'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : chg.change_type === 'shelter_changed'
                    ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                    : 'bg-sky-500/15 text-sky-300 border-sky-500/30';
            return (
              <motion.div
                key={chg.incident_id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: idx * 0.02, ease: SENTINEL_EASE }}
                className="p-2.5 rounded-sm bg-[#090F1D] border border-white/[0.08] text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[#EAE8E3]">
                    {chg.incident_id} • {chg.incident_title}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded-sm border text-[9px] font-mono uppercase shrink-0 ${badgeColor}`}>
                    {chg.change_type.replace('_', ' ')}
                  </span>
                </div>
                <div className="text-slate-300 mt-1 leading-snug">{chg.reason}</div>
              </motion.div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Plan Version Switcher */}
      <div className="flex flex-wrap items-center gap-1.5">
        {planVersions.map((pv) => {
          const isSelected = pv.plan_id === selectedPlan.plan_id;
          const statusColor =
            pv.status === 'ACTIVE'
              ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10'
              : pv.status === 'PROPOSED'
                ? 'text-sky-300 border-sky-400/40 bg-sky-500/10'
                : pv.status === 'NEEDS_REVISION' || pv.strategy === 'baseline_greedy'
                  ? 'text-amber-300 border-amber-500/35 bg-amber-500/10'
                  : 'text-slate-300 border-white/[0.1] bg-[#090F1D]';
          return (
            <button
              key={pv.plan_id}
              type="button"
              onClick={() => onSelectPlanVersion(pv.version)}
              className={`px-2.5 py-1 rounded-sm border text-[11px] font-mono transition ${
                isSelected ? 'ring-1 ring-[#EAE8E3] ' + statusColor : statusColor + ' opacity-70 hover:opacity-100'
              }`}
            >
              v{pv.version} • {pv.evaluation ? `${pv.evaluation.score.total}/100` : pv.status}
            </button>
          );
        })}
      </div>

      {/* Evaluator Rubric Card */}
      {evalReport && (
        <div className="p-3 bg-[#070C17] border border-white/[0.1] rounded-sm space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10.5px] font-mono uppercase tracking-[0.1em] text-slate-400">
                Plan v{selectedPlan.version} ({selectedPlan.strategy})
              </div>
              <div className="text-xs font-medium text-[#EAE8E3] mt-0.5 leading-snug">{evalReport.summary}</div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-2xl font-mono font-bold text-[#EAE8E3]">
                <AnimatedNumber value={evalReport.score.total} decimals={1} />
              </div>
              <span
                className={`inline-block px-1.5 py-0.5 text-[9px] font-mono font-bold rounded-sm ${
                  evalReport.verdict === 'APPROVED_PROPOSAL'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-red-500/20 text-red-300 border border-red-500/40'
                }`}
              >
                {evalReport.verdict}
              </span>
            </div>
          </div>

          {/* 6 Rubric Dimensions */}
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(RUBRIC_MAX).map(([key, meta]) => {
              const val = Number((evalReport.score as unknown as Record<string, number>)[key] ?? 0);
              const pct = Math.min(100, Math.round((val / meta.max) * 100));
              const barColor = pct >= 85 ? 'bg-emerald-400' : pct >= 60 ? 'bg-amber-400' : 'bg-red-400';
              return (
                <div key={key} className="bg-[#0B1220] p-2 rounded-sm border border-white/[0.06]">
                  <div className="flex justify-between text-[10px] font-mono mb-1">
                    <span className="text-slate-300">{meta.label}</span>
                    <span className="text-[#EAE8E3] font-semibold">
                      {val}/{meta.max}
                    </span>
                  </div>
                  <div className="h-1 bg-[#162133] rounded-full overflow-hidden">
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
              <div className="text-[10px] font-mono uppercase text-amber-300 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Deterministic Critiques ({evalReport.critiques.length})
              </div>
              {evalReport.critiques.map((c, idx) => (
                <div
                  key={`${c.code}-${idx}`}
                  className={`p-2 rounded-sm border text-[11px] ${
                    c.severity === 'critical'
                      ? 'bg-red-950/25 border-red-500/35 text-red-200'
                      : 'bg-amber-950/25 border-amber-500/35 text-amber-200'
                  }`}
                >
                  <div className="font-mono text-[10px] font-bold">{c.code}</div>
                  <div className="mt-0.5 leading-snug">{c.message}</div>
                  {c.recommendation && (
                    <div className="mt-1 text-[10px] text-slate-300">Fix: {c.recommendation}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {evalReport.passed_checks.length > 0 && (
            <div className="space-y-1 pt-1">
              {evalReport.passed_checks.map((chk, idx) => (
                <div key={idx} className="flex items-center gap-1.5 text-[10.5px] text-emerald-300">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span>{chk}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Assignments Summary */}
      <div className="p-2.5 bg-[#070C17] border border-white/[0.1] rounded-sm">
        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
          <ArrowRightLeft className="w-3 h-3 text-sky-400" />
          Plan v{selectedPlan.version} Assignments ({selectedPlan.assignments.length})
        </div>
        <div className="space-y-1 max-h-[210px] overflow-y-auto pr-1">
          {selectedPlan.assignments.map((a) => (
            <div
              key={a.assignment_id}
              className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-sm text-[10.5px] font-mono border ${
                a.status === 'INVALIDATED'
                  ? 'bg-red-950/20 border-red-500/35 text-red-200'
                  : a.status === 'ACTIVE' || a.status === 'COMPLETED'
                    ? 'bg-emerald-950/15 border-emerald-500/25 text-emerald-200'
                    : 'bg-[#0B1220] border-white/[0.06] text-slate-200'
              }`}
            >
              <span>
                {a.incident_id} ← <strong>{a.unit_id}</strong>
                {a.shelter_id ? ` → ${a.shelter_id}` : ''}
              </span>
              <span className="text-[9.5px] text-slate-400">
                cost {a.route_to_incident.total_cost} • {a.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {selectedPlan.approved_by && (
        <div className="flex items-center gap-2 p-2.5 rounded-sm bg-emerald-950/20 border border-emerald-500/35 text-[11px] text-emerald-300 font-mono">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          Authorized by {selectedPlan.approved_by}
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { AlertCircle, Building2, Ship, Truck } from 'lucide-react';
import type { PlanVersion, SimulationState } from '../types/sentinel';

interface InventorySidebarProps {
  state: SimulationState;
  selectedPlan: PlanVersion | null;
  highlightIncidentId: string | null;
  highlightUnitId: string | null;
  onSelectIncident: (id: string) => void;
  onSelectUnit: (id: string) => void;
  onSelectShelter: (id: string) => void;
}

export const InventorySidebar: React.FC<InventorySidebarProps> = ({
  state,
  selectedPlan,
  highlightIncidentId,
  highlightUnitId,
  onSelectIncident,
  onSelectUnit,
  onSelectShelter,
}) => {
  const [tab, setTab] = useState<'incidents' | 'units' | 'shelters'>('incidents');
  const assignmentByIncident = new Map((selectedPlan?.assignments || []).map((a) => [a.incident_id, a]));

  return (
    <div className="flex flex-col bg-[#070C17] border border-white/[0.1] rounded-sm overflow-hidden">
      <div className="grid grid-cols-3 bg-[#090F1D] border-b border-white/[0.08] text-[10.5px] font-mono">
        <button
          type="button"
          onClick={() => setTab('incidents')}
          className={`py-2 px-1 text-center border-b-2 transition ${
            tab === 'incidents'
              ? 'border-sky-400 text-sky-300 bg-white/[0.03]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Incidents ({state.incidents.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('units')}
          className={`py-2 px-1 text-center border-b-2 transition ${
            tab === 'units'
              ? 'border-sky-400 text-sky-300 bg-white/[0.03]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Units ({state.resources.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('shelters')}
          className={`py-2 px-1 text-center border-b-2 transition ${
            tab === 'shelters'
              ? 'border-sky-400 text-sky-300 bg-white/[0.03]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Shelters ({state.shelters.length})
        </button>
      </div>

      <div className="divide-y divide-white/[0.06] overflow-y-auto max-h-[680px]">
        {tab === 'incidents' &&
          state.incidents.map((inc) => {
            const asn = assignmentByIncident.get(inc.id);
            const selected = highlightIncidentId === inc.id;
            const sevBadge =
              inc.severity === 'critical'
                ? 'bg-red-500/20 text-red-300 border-red-500/35'
                : inc.severity === 'high'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                  : inc.severity === 'medium'
                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                    : 'bg-slate-800 text-slate-300 border-slate-700';
            return (
              <button
                key={inc.id}
                type="button"
                onClick={() => onSelectIncident(inc.id)}
                className={`w-full text-left px-3 py-2.5 transition ${
                  selected ? 'bg-sky-400/10 border-l-2 border-l-sky-400' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10.5px] font-semibold text-[#EAE8E3] flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 text-amber-400" />
                    {inc.id} • {inc.node_id}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded-sm border text-[8.5px] font-mono uppercase ${sevBadge}`}>
                    {inc.severity}
                  </span>
                </div>
                <div className="text-[11.5px] font-medium text-slate-200 mt-0.5 leading-snug">{inc.title}</div>
                <div className="flex items-center justify-between gap-2 mt-1 text-[10px] font-mono text-slate-400">
                  <span>{inc.required_capability}</span>
                  <span
                    className={
                      asn
                        ? asn.status === 'INVALIDATED'
                          ? 'text-red-300'
                          : 'text-emerald-300'
                        : inc.status === 'resolved'
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                    }
                  >
                    {asn ? `${asn.unit_id} (${asn.status})` : inc.status.toUpperCase()}
                  </span>
                </div>
              </button>
            );
          })}

        {tab === 'units' &&
          state.resources.map((u) => {
            const selected = highlightUnitId === u.id;
            const statusColor =
              u.status === 'unavailable'
                ? 'text-red-300 bg-red-500/15 border-red-500/30'
                : u.status === 'available'
                  ? 'text-slate-300 bg-slate-800 border-slate-700'
                  : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => onSelectUnit(u.id)}
                className={`w-full text-left px-3 py-2.5 transition ${
                  selected ? 'bg-sky-400/10 border-l-2 border-l-sky-400' : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10.5px] font-semibold text-[#EAE8E3] flex items-center gap-1.5">
                    {u.transport_mode === 'boat' ? (
                      <Ship className="w-3.5 h-3.5 text-sky-400" />
                    ) : (
                      <Truck className="w-3.5 h-3.5 text-cyan-400" />
                    )}
                    {u.id}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded-sm border text-[8.5px] font-mono uppercase ${statusColor}`}>
                    {u.status}
                  </span>
                </div>
                <div className="text-[11px] font-medium text-slate-200 mt-0.5">{u.name}</div>
                <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                  Node: {u.current_node_id} • Cap: {u.capacity} • {u.capabilities.join(', ')}
                </div>
              </button>
            );
          })}

        {tab === 'shelters' &&
          state.shelters.map((s) => {
            const projected = selectedPlan?.shelter_loads?.[s.id] ?? s.occupied;
            const pct = Math.min(100, Math.round((projected / s.capacity) * 100));
            const overflow = projected > s.capacity;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectShelter(s.id)}
                className="w-full text-left px-3 py-2.5 hover:bg-white/[0.03] transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] font-semibold text-[#EAE8E3] flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                    {s.name}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-sm text-[8.5px] font-mono uppercase ${
                      s.status === 'full' || overflow
                        ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    }`}
                  >
                    {overflow ? 'OVERFLOW' : s.status}
                  </span>
                </div>
                <div className="flex justify-between text-[10px] font-mono text-slate-300">
                  <span>Base: {s.occupied}/{s.capacity}</span>
                  <span>
                    Projected: <strong className={overflow ? 'text-red-300' : 'text-sky-300'}>{projected}</strong>/{s.capacity}
                  </span>
                </div>
                <div className="h-1 bg-[#162133] rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      overflow || s.status === 'full' ? 'bg-red-500' : pct > 80 ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-[10px] text-slate-400">{s.notes}</div>
              </button>
            );
          })}
      </div>
    </div>
  );
};

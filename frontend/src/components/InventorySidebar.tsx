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
    <div className="flex flex-col bg-[#080E1A] border border-[#233248] rounded-md overflow-hidden h-full">
      <div className="grid grid-cols-3 bg-[#0B1220] border-b border-[#1E2B40] text-[11px] font-mono">
        <button
          type="button"
          onClick={() => setTab('incidents')}
          className={`py-2 px-1 text-center border-b-2 transition ${
            tab === 'incidents'
              ? 'border-cyan-400 text-cyan-300 bg-[#0F1829]'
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
              ? 'border-cyan-400 text-cyan-300 bg-[#0F1829]'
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
              ? 'border-cyan-400 text-cyan-300 bg-[#0F1829]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Shelters ({state.shelters.length})
        </button>
      </div>

      <div className="p-2 space-y-1.5 overflow-y-auto max-h-[680px]">
        {tab === 'incidents' &&
          state.incidents.map((inc) => {
            const asn = assignmentByIncident.get(inc.id);
            const selected = highlightIncidentId === inc.id;
            const sevBadge =
              inc.severity === 'critical'
                ? 'bg-red-500/20 text-red-300 border-red-500/40'
                : inc.severity === 'high'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : inc.severity === 'medium'
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                    : 'bg-slate-700/40 text-slate-300 border-slate-600';
            return (
              <button
                key={inc.id}
                type="button"
                onClick={() => onSelectIncident(inc.id)}
                className={`w-full text-left p-2 rounded border transition ${
                  selected
                    ? 'bg-[#122036] border-cyan-400'
                    : 'bg-[#0B1220] border-[#1E2B40] hover:border-[#334866]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10.5px] font-bold text-white flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 text-amber-400" />
                    {inc.id} • {inc.node_id}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono uppercase ${sevBadge}`}>
                    {inc.severity}
                  </span>
                </div>
                <div className="text-[11.5px] font-medium text-slate-200 mt-0.5 leading-snug">{inc.title}</div>
                <div className="flex items-center justify-between gap-2 mt-1 text-[10px] font-mono text-slate-400">
                  <span>req: {inc.required_capability}</span>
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
                className={`w-full text-left p-2 rounded border transition ${
                  selected
                    ? 'bg-[#122036] border-cyan-400'
                    : 'bg-[#0B1220] border-[#1E2B40] hover:border-[#334866]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10.5px] font-bold text-white flex items-center gap-1.5">
                    {u.transport_mode === 'boat' ? (
                      <Ship className="w-3.5 h-3.5 text-sky-400" />
                    ) : (
                      <Truck className="w-3.5 h-3.5 text-cyan-400" />
                    )}
                    {u.id}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono uppercase ${statusColor}`}>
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
                className="w-full text-left p-2.5 rounded border bg-[#0B1220] border-[#1E2B40] hover:border-[#334866] transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] font-bold text-white flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-emerald-400" />
                    {s.name}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase ${
                      s.status === 'full' || overflow
                        ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    }`}
                  >
                    {overflow ? 'OVERFLOW' : s.status}
                  </span>
                </div>
                <div className="flex justify-between text-[10px] font-mono text-slate-300">
                  <span>
                    Base: {s.occupied}/{s.capacity}
                  </span>
                  <span>
                    Projected: <strong className={overflow ? 'text-red-300' : 'text-cyan-300'}>{projected}</strong>/{s.capacity}
                  </span>
                </div>
                <div className="h-1.5 bg-[#192436] rounded overflow-hidden">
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

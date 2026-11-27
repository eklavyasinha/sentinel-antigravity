import React, { useState } from 'react';
import { Building2, Ship, Truck } from 'lucide-react';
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
    <div className="flex flex-col bg-[#FBF8F1] border border-black/[0.08] rounded-[20px] overflow-hidden">
      <div className="grid grid-cols-3 bg-[#F4EFE4]/70 border-b border-black/[0.07] text-[10.5px] font-mono">
        <button
          type="button"
          onClick={() => setTab('incidents')}
          className={`py-2.5 px-1 text-center border-b-2 transition ${
            tab === 'incidents'
              ? 'border-[#FA0E1C] text-[#1C1A17] font-semibold bg-[#FBF8F1]'
              : 'border-transparent text-[#6F6A5E] hover:text-[#1C1A17]'
          }`}
        >
          Incidents ({state.incidents.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('units')}
          className={`py-2.5 px-1 text-center border-b-2 transition ${
            tab === 'units'
              ? 'border-[#FA0E1C] text-[#1C1A17] font-semibold bg-[#FBF8F1]'
              : 'border-transparent text-[#6F6A5E] hover:text-[#1C1A17]'
          }`}
        >
          Units ({state.resources.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('shelters')}
          className={`py-2.5 px-1 text-center border-b-2 transition ${
            tab === 'shelters'
              ? 'border-[#FA0E1C] text-[#1C1A17] font-semibold bg-[#FBF8F1]'
              : 'border-transparent text-[#6F6A5E] hover:text-[#1C1A17]'
          }`}
        >
          Shelters ({state.shelters.length})
        </button>
      </div>

      <div className="divide-y divide-black/[0.06] overflow-y-auto max-h-[670px]">
        {tab === 'incidents' &&
          state.incidents.map((inc) => {
            const asn = assignmentByIncident.get(inc.id);
            const selected = highlightIncidentId === inc.id;
            const sevBadge =
              inc.severity === 'critical'
                ? 'bg-[#FA0E1C]/12 text-[#B8000C] border-[#FA0E1C]/35'
                : inc.severity === 'high'
                  ? 'bg-amber-500/15 text-amber-800 border-amber-600/30'
                  : inc.severity === 'medium'
                    ? 'bg-sky-500/15 text-sky-900 border-sky-600/25'
                    : 'bg-black/[0.05] text-[#46423A] border-black/10';
            return (
              <button
                key={inc.id}
                type="button"
                onClick={() => onSelectIncident(inc.id)}
                className={`w-full text-left px-3.5 py-2.5 transition ${
                  selected ? 'bg-[#EFE9DB] border-l-[3px] border-l-[#FA0E1C]' : 'hover:bg-[#F4EFE4]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10.5px] font-semibold text-[#1C1A17]">
                    {inc.id} • {inc.node_id}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full border text-[8.5px] font-mono uppercase ${sevBadge}`}>
                    {inc.severity}
                  </span>
                </div>
                <div className="text-[12px] font-medium text-[#1C1A17] mt-0.5 leading-snug">{inc.title}</div>
                <div className="flex items-center justify-between gap-2 mt-1 text-[10px] font-mono text-[#6F6A5E]">
                  <span>{inc.required_capability}</span>
                  <span
                    className={
                      asn
                        ? asn.status === 'INVALIDATED'
                          ? 'text-[#B8000C] font-semibold'
                          : 'text-emerald-700 font-semibold'
                        : inc.status === 'resolved'
                          ? 'text-emerald-700 font-semibold'
                          : 'text-amber-800'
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
                ? 'text-[#B8000C] bg-[#FA0E1C]/10 border-[#FA0E1C]/30'
                : u.status === 'available'
                  ? 'text-[#46423A] bg-black/[0.04] border-black/10'
                  : 'text-emerald-800 bg-emerald-500/15 border-emerald-600/25';
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => onSelectUnit(u.id)}
                className={`w-full text-left px-3.5 py-2.5 transition ${
                  selected ? 'bg-[#EFE9DB] border-l-[3px] border-l-[#FA0E1C]' : 'hover:bg-[#F4EFE4]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[10.5px] font-semibold text-[#1C1A17] flex items-center gap-1.5">
                    {u.transport_mode === 'boat' ? (
                      <Ship className="w-3.5 h-3.5 text-[#00254D]" />
                    ) : (
                      <Truck className="w-3.5 h-3.5 text-[#46423A]" />
                    )}
                    {u.id}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full border text-[8.5px] font-mono uppercase ${statusColor}`}>
                    {u.status}
                  </span>
                </div>
                <div className="text-[11.5px] font-medium text-[#1C1A17] mt-0.5">{u.name}</div>
                <div className="text-[10px] font-mono text-[#6F6A5E] mt-0.5">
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
                className="w-full text-left px-3.5 py-3 hover:bg-[#F4EFE4]/60 transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] font-semibold text-[#1C1A17] flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#00254D]" />
                    {s.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[8.5px] font-mono uppercase ${
                      s.status === 'full' || overflow
                        ? 'bg-[#FA0E1C]/12 text-[#B8000C] border border-[#FA0E1C]/35'
                        : 'bg-emerald-500/15 text-emerald-800 border border-emerald-600/25'
                    }`}
                  >
                    {overflow ? 'OVERFLOW' : s.status}
                  </span>
                </div>
                <div className="flex justify-between text-[10px] font-mono text-[#46423A]">
                  <span>Base: {s.occupied}/{s.capacity}</span>
                  <span>
                    Projected: <strong className={overflow ? 'text-[#B8000C]' : 'text-[#00254D]'}>{projected}</strong>/{s.capacity}
                  </span>
                </div>
                <div className="h-1.5 bg-black/[0.08] rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      overflow || s.status === 'full' ? 'bg-[#FA0E1C]' : pct > 80 ? 'bg-amber-500' : 'bg-[#00254D]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-[10.5px] text-[#6F6A5E]">{s.notes}</div>
              </button>
            );
          })}
      </div>
    </div>
  );
};

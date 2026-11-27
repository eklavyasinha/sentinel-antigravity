import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Layers, Maximize2, Minimize2, RotateCcw, ShieldAlert, Navigation, Waves } from 'lucide-react';
import type { Assignment, GraphEdge, GraphNode, Incident, PlanVersion, ResourceUnit, Shelter, SimulationState } from '../types/sentinel';

interface NovaCityMapProps {
  state: SimulationState;
  selectedPlan: PlanVersion | null;
  compareFromPlan: PlanVersion | null;
  selectedEntity: { type: 'node' | 'incident' | 'unit' | 'shelter' | 'edge'; id: string } | null;
  onSelectEntity: (entity: { type: 'node' | 'incident' | 'unit' | 'shelter' | 'edge'; id: string } | null) => void;
  highlightIncidentId?: string | null;
  highlightUnitId?: string | null;
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#EF4444',
  high: '#F59E0B',
  medium: '#38BDF8',
  low: '#94A3B8',
};

export const NovaCityMap: React.FC<NovaCityMapProps> = ({
  state,
  selectedPlan,
  compareFromPlan,
  selectedEntity,
  onSelectEntity,
  highlightIncidentId,
  highlightUnitId,
}) => {
  const [zoom, setZoom] = useState(1);
  const [showGhosts, setShowGhosts] = useState(true);
  const [showFloodZones, setShowFloodZones] = useState(true);
  const [hoveredInfo, setHoveredInfo] = useState<{ title: string; subtitle: string; x: number; y: number } | null>(null);

  const { city_graph, incidents, resources, shelters } = state;

  const nodeMap = useMemo(() => {
    const map: Record<string, GraphNode> = {};
    for (const n of city_graph.nodes) map[n.id] = n;
    return map;
  }, [city_graph.nodes]);

  const incidentByNode = useMemo(() => {
    const map: Record<string, Incident[]> = {};
    for (const inc of incidents) {
      if (!map[inc.node_id]) map[inc.node_id] = [];
      map[inc.node_id].push(inc);
    }
    return map;
  }, [incidents]);

  const unitsByNode = useMemo(() => {
    const map: Record<string, ResourceUnit[]> = {};
    for (const u of resources) {
      if (!map[u.current_node_id]) map[u.current_node_id] = [];
      map[u.current_node_id].push(u);
    }
    return map;
  }, [resources]);

  const shelterByNode = useMemo(() => {
    const map: Record<string, Shelter> = {};
    for (const s of shelters) map[s.node_id] = s;
    return map;
  }, [shelters]);

  const buildPathD = (nodeIds: string[]) => {
    if (nodeIds.length < 2) return '';
    return nodeIds
      .map((nid, idx) => {
        const n = nodeMap[nid];
        if (!n) return '';
        return `${idx === 0 ? 'M' : 'L'} ${n.x} ${n.y}`;
      })
      .filter(Boolean)
      .join(' ');
  };

  const b3Edge = city_graph.edges.find((e) => e.bridge_id === 'B3');
  const b3Blocked = b3Edge?.status === 'blocked';

  const activeAssignments = selectedPlan?.assignments || [];
  const ghostAssignments: Assignment[] = useMemo(() => {
    if (!showGhosts || !compareFromPlan || !selectedPlan || compareFromPlan.plan_id === selectedPlan.plan_id) {
      return [];
    }
    const newMap = new Map(selectedPlan.assignments.map((a) => [a.incident_id, a]));
    return compareFromPlan.assignments.filter((oldA) => {
      const nextA = newMap.get(oldA.incident_id);
      if (!nextA) return true;
      return (
        oldA.unit_id !== nextA.unit_id ||
        oldA.route_to_incident.path.join('->') !== nextA.route_to_incident.path.join('->')
      );
    });
  }, [showGhosts, compareFromPlan, selectedPlan]);

  // Selected entity detail card
  const inspectedDetail = useMemo(() => {
    if (!selectedEntity) return null;
    if (selectedEntity.type === 'incident') {
      const inc = incidents.find((i) => i.id === selectedEntity.id);
      if (!inc) return null;
      const asn = activeAssignments.find((a) => a.incident_id === inc.id);
      return {
        badge: inc.severity.toUpperCase(),
        title: `${inc.id} • ${inc.title}`,
        lines: [
          inc.description,
          `Node: ${inc.node_id} (${inc.district_id}) • Required: ${inc.required_capability}`,
          inc.evacuees > 0 ? `Evacuees: ${inc.evacuees} • Shelter needed` : 'No shelter transfer required',
          asn
            ? `Assigned: ${asn.unit_id} (${asn.status}, route cost ${asn.route_to_incident.total_cost})`
            : 'Status: UNASSIGNED',
        ],
      };
    }
    if (selectedEntity.type === 'unit') {
      const u = resources.find((r) => r.id === selectedEntity.id);
      if (!u) return null;
      return {
        badge: u.status.toUpperCase(),
        title: `${u.id} • ${u.name}`,
        lines: [
          `Mode: ${u.transport_mode.toUpperCase()} • Capacity: ${u.capacity} • At: ${u.current_node_id}`,
          `Capabilities: ${u.capabilities.join(', ')}`,
          u.assigned_incident_id ? `Mission: ${u.assigned_incident_id}` : 'Standing by for dispatch',
          u.limitations,
        ],
      };
    }
    if (selectedEntity.type === 'shelter') {
      const s = shelters.find((sh) => sh.id === selectedEntity.id);
      if (!s) return null;
      const projected = selectedPlan?.shelter_loads?.[s.id] ?? s.occupied;
      return {
        badge: s.status.toUpperCase(),
        title: `${s.id} • ${s.name}`,
        lines: [
          `Occupied: ${s.occupied} / ${s.capacity} • Projected w/ plan: ${projected}/${s.capacity}`,
          `Node: ${s.node_id} (${s.district_id})`,
          s.notes,
        ],
      };
    }
    if (selectedEntity.type === 'edge') {
      const e = city_graph.edges.find((ed) => ed.id === selectedEntity.id);
      if (!e) return null;
      return {
        badge: e.status.toUpperCase(),
        title: `${e.name} (${e.id})`,
        lines: [
          `Connects: ${e.source} <-> ${e.target} • Graph cost: ${e.cost}`,
          `Allowed modes: ${e.allowed_modes.join(', ')} • Flood risk: ${e.flood_risk}`,
          e.notes || 'Standard municipal roadway',
        ],
      };
    }
    const n = nodeMap[selectedEntity.id];
    if (!n) return null;
    return {
      badge: n.node_type.toUpperCase(),
      title: `${n.id} • ${n.name}`,
      lines: [
        `District: ${n.district_id} • Elevation: ${n.elevation_m}m`,
        n.is_flooded ? 'Warning: Located inside active flood inundation perimeter' : 'Elevated / dry node surface',
      ],
    };
  }, [selectedEntity, incidents, resources, shelters, city_graph.edges, nodeMap, activeAssignments, selectedPlan]);

  return (
    <div className="relative flex flex-col bg-[#080E1A] border border-[#233248] rounded-md overflow-hidden select-none">
      {/* Map Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0B1220] border-b border-[#1E2B40]">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-cyan-300">
            <Navigation className="w-3.5 h-3.5" />
            Nova City Tactical Grid
          </span>
          <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
            25 Nodes • {city_graph.edges.length} Segments • Tick {state.tick}
          </span>
          {b3Blocked && (
            <motion.span
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-semibold bg-red-500/20 text-red-300 border border-red-500/40 rounded"
            >
              <ShieldAlert className="w-3 h-3" />
              BRIDGE B3 BLOCKED
            </motion.span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowFloodZones((v) => !v)}
            className={`px-2 py-1 text-[11px] font-medium rounded border transition ${
              showFloodZones
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                : 'bg-[#111927] border-[#233248] text-slate-400 hover:text-slate-200'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              <Waves className="w-3 h-3" />
              Flood Zones
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowGhosts((v) => !v)}
            className={`px-2 py-1 text-[11px] font-medium rounded border transition ${
              showGhosts
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-[#111927] border-[#233248] text-slate-400 hover:text-slate-200'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              <Layers className="w-3 h-3" />
              Ghost Diff
            </span>
          </button>
          <div className="flex items-center border border-[#233248] rounded overflow-hidden bg-[#111927]">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
              className="p-1 text-slate-400 hover:text-white hover:bg-[#1B273A]"
              title="Zoom out"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[10px] font-mono text-slate-300">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
              className="p-1 text-slate-400 hover:text-white hover:bg-[#1B273A]"
              title="Zoom in"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                onSelectEntity(null);
              }}
              className="p-1 text-slate-400 hover:text-white hover:bg-[#1B273A] border-l border-[#233248]"
              title="Reset map view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main SVG Viewport */}
      <div className="relative w-full overflow-auto bg-[#060B15]">
        <svg
          viewBox={`0 0 ${city_graph.width} ${city_graph.height}`}
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
          className="w-full h-auto min-h-[390px] max-h-[540px] transition-transform duration-200"
          onClick={() => onSelectEntity(null)}
        >
          <defs>
            <pattern id="sentinel-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#142033" strokeWidth="0.7" />
            </pattern>
            <linearGradient id="nova-river" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0C3658" stopOpacity="0.8" />
              <stop offset="50%" stopColor="#0A456E" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#082D4A" stopOpacity="0.85" />
            </linearGradient>
            <radialGradient id="flood-severe" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0.1" />
            </radialGradient>
            <radialGradient id="flood-mod" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0369A1" stopOpacity="0.07" />
            </radialGradient>
          </defs>

          {/* Tactical Background Grid */}
          <rect width={city_graph.width} height={city_graph.height} fill="url(#sentinel-grid)" />

          {/* District Backdrops */}
          {city_graph.districts.map((d) => (
            <g key={d.id}>
              <rect
                x={d.bounds.x}
                y={d.bounds.y}
                width={d.bounds.width}
                height={d.bounds.height}
                rx={6}
                fill={d.id === 'D1' ? '#0D1524' : '#0A111D'}
                fillOpacity={0.72}
                stroke="#1E2C42"
                strokeWidth={1}
                strokeDasharray="4 4"
              />
              <text
                x={d.bounds.x + 12}
                y={d.bounds.y + 20}
                className="fill-slate-400 text-[11px] font-mono font-semibold uppercase tracking-widest"
              >
                {d.id} • {d.name}
              </text>
            </g>
          ))}

          {/* Nova River Channel */}
          <path
            d="M 595 15 C 612 135, 588 265, 598 370 C 605 465, 576 535, 588 615"
            fill="none"
            stroke="url(#nova-river)"
            strokeWidth={34}
            strokeLinecap="round"
          />
          <path
            d="M 595 15 C 612 135, 588 265, 598 370 C 605 465, 576 535, 588 615"
            fill="none"
            stroke="#38BDF8"
            strokeOpacity={0.28}
            strokeWidth={2}
            strokeDasharray="10 12"
            className="animate-route-flow"
          />
          <text
            x={598}
            y={56}
            textAnchor="middle"
            className="fill-sky-300/70 text-[9px] font-mono tracking-widest uppercase"
          >
            NOVA RIVER
          </text>

          {/* Flood Zones */}
          <AnimatePresence>
            {showFloodZones &&
              city_graph.flood_zones.map((fz) => (
                <motion.g
                  key={fz.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <polygon
                    points={fz.polygon_points}
                    fill={fz.severity === 'severe' ? 'url(#flood-severe)' : 'url(#flood-mod)'}
                    stroke="#0EA5E9"
                    strokeOpacity={0.45}
                    strokeWidth={1.2}
                    strokeDasharray="5 4"
                  />
                  <text
                    x={Number(fz.polygon_points.split(' ')[0].split(',')[0]) + 10}
                    y={Number(fz.polygon_points.split(' ')[0].split(',')[1]) + 16}
                    className="fill-sky-300/80 text-[9px] font-mono"
                  >
                    {fz.name} ({fz.water_level_m}m)
                  </text>
                </motion.g>
              ))}
          </AnimatePresence>

          {/* City Graph Edges */}
          {city_graph.edges.map((edge: GraphEdge) => {
            const s = nodeMap[edge.source];
            const t = nodeMap[edge.target];
            if (!s || !t) return null;
            const isBlocked = edge.status === 'blocked';
            const isBoatOnly = edge.status === 'flooded_boat_only';
            const mx = (s.x + t.x) / 2;
            const my = (s.y + t.y) / 2;

            return (
              <g
                key={edge.id}
                className="cursor-pointer"
                onClick={(ev) => {
                  ev.stopPropagation();
                  onSelectEntity({ type: 'edge', id: edge.id });
                }}
                onMouseEnter={() =>
                  setHoveredInfo({
                    title: `${edge.name} (${edge.id})`,
                    subtitle: `Cost ${edge.cost} • ${edge.status.toUpperCase()}`,
                    x: mx,
                    y: my,
                  })
                }
                onMouseLeave={() => setHoveredInfo(null)}
              >
                <line
                  x1={s.x}
                  y1={s.y}
                  x2={t.x}
                  y2={t.y}
                  stroke={
                    isBlocked
                      ? '#EF4444'
                      : isBoatOnly
                        ? '#0284C7'
                        : edge.is_bridge
                          ? '#475569'
                          : '#1E2D44'
                  }
                  strokeWidth={edge.is_bridge ? 6 : isBoatOnly ? 2.5 : 2}
                  strokeDasharray={isBlocked ? '4 4' : isBoatOnly ? '5 4' : undefined}
                  strokeOpacity={isBlocked ? 0.9 : 0.85}
                />
                {/* Bridge Marker */}
                {edge.is_bridge && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect
                      x={-22}
                      y={-11}
                      width={44}
                      height={22}
                      rx={3}
                      fill={isBlocked ? '#450A0A' : '#0F172A'}
                      stroke={isBlocked ? '#EF4444' : '#38BDF8'}
                      strokeWidth={isBlocked ? 1.8 : 1.1}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      className={`text-[10px] font-mono font-bold ${
                        isBlocked ? 'fill-red-300' : 'fill-sky-200'
                      }`}
                    >
                      {edge.bridge_id}
                    </text>
                    {isBlocked && (
                      <>
                        <circle r={22} fill="none" stroke="#EF4444" strokeWidth={1.5} className="animate-ping-slow" />
                        <text x={0} y={24} textAnchor="middle" className="fill-red-400 text-[9px] font-mono font-bold">
                          BLOCKED
                        </text>
                      </>
                    )}
                  </g>
                )}
              </g>
            );
          })}

          {/* Ghost Routes from Comparison Plan (e.g. previous B3 paths) */}
          {ghostAssignments.map((ga) => {
            const d = buildPathD(ga.route_to_incident.path);
            if (!d) return null;
            return (
              <path
                key={`ghost-${ga.assignment_id}`}
                d={d}
                fill="none"
                stroke="#F59E0B"
                strokeOpacity={0.5}
                strokeWidth={3}
                strokeDasharray="6 6"
              />
            );
          })}

          {/* Active / Proposed Plan Routes */}
          {activeAssignments.map((asn) => {
            const dInc = buildPathD(asn.route_to_incident.path);
            const dSh = asn.route_to_shelter ? buildPathD(asn.route_to_shelter.path) : '';
            const isHighlighted =
              highlightIncidentId === asn.incident_id ||
              highlightUnitId === asn.unit_id ||
              (selectedEntity?.type === 'incident' && selectedEntity.id === asn.incident_id) ||
              (selectedEntity?.type === 'unit' && selectedEntity.id === asn.unit_id);

            const isInvalidated = asn.status === 'INVALIDATED';
            const isCompleted = asn.status === 'COMPLETED';
            const isBoat = asn.route_to_incident.mode === 'boat';

            const strokeColor = isInvalidated
              ? '#EF4444'
              : isCompleted
                ? '#10B981'
                : isBoat
                  ? '#38BDF8'
                  : asn.status === 'ACTIVE'
                    ? '#10B981'
                    : '#06B6D4';

            return (
              <g key={`route-${asn.assignment_id}`}>
                {dInc && (
                  <motion.path
                    d={dInc}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isHighlighted ? 4.2 : 2.6}
                    strokeDasharray={isInvalidated ? '5 5' : undefined}
                    className={!isInvalidated ? 'animate-route-flow' : undefined}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: isInvalidated ? 0.65 : isHighlighted ? 1 : 0.85 }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                  />
                )}
                {dSh && !isInvalidated && (
                  <motion.path
                    d={dSh}
                    fill="none"
                    stroke="#A78BFA"
                    strokeWidth={isHighlighted ? 3.2 : 2}
                    strokeDasharray="4 4"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.78 }}
                    transition={{ duration: 0.55, ease: 'easeOut' }}
                  />
                )}
              </g>
            );
          })}

          {/* Graph Nodes & Entities */}
          {city_graph.nodes.map((node) => {
            const nodeIncs = incidentByNode[node.id] || [];
            const nodeUnits = unitsByNode[node.id] || [];
            const shelter = shelterByNode[node.id];
            const isSelected = selectedEntity?.id === node.id;

            const fill =
              node.node_type === 'hospital'
                ? '#EC4899'
                : node.node_type === 'depot'
                  ? '#6366F1'
                  : node.node_type === 'shelter'
                    ? '#10B981'
                    : node.node_type === 'critical_infra'
                      ? '#F59E0B'
                      : '#334155';

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                className="cursor-pointer"
                onClick={(ev) => {
                  ev.stopPropagation();
                  onSelectEntity({ type: 'node', id: node.id });
                }}
                onMouseEnter={() =>
                  setHoveredInfo({
                    title: `${node.id} • ${node.name}`,
                    subtitle: `${node.node_type.toUpperCase()} • Elev ${node.elevation_m}m`,
                    x: node.x,
                    y: node.y,
                  })
                }
                onMouseLeave={() => setHoveredInfo(null)}
              >
                <circle
                  r={node.node_type === 'junction' ? 5 : 7.5}
                  fill={fill}
                  stroke={isSelected ? '#FFFFFF' : '#0F172A'}
                  strokeWidth={isSelected ? 2.2 : 1.5}
                />
                <text
                  x={0}
                  y={17}
                  textAnchor="middle"
                  className="fill-slate-400 text-[8.5px] font-mono pointer-events-none"
                >
                  {node.id}
                </text>

                {/* Shelter Capacity Badge */}
                {shelter && (
                  <g
                    transform="translate(12, -16)"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onSelectEntity({ type: 'shelter', id: shelter.id });
                    }}
                  >
                    <rect
                      x={0}
                      y={-8}
                      width={52}
                      height={16}
                      rx={3}
                      fill={shelter.status === 'full' ? '#450A0A' : '#064E3B'}
                      stroke={shelter.status === 'full' ? '#EF4444' : '#10B981'}
                      strokeWidth={1}
                    />
                    <text
                      x={26}
                      y={3}
                      textAnchor="middle"
                      className="fill-slate-100 text-[8px] font-mono font-semibold"
                    >
                      {shelter.occupied}/{shelter.capacity}
                    </text>
                  </g>
                )}

                {/* Incident Markers */}
                {nodeIncs.map((inc, idx) => {
                  const color = SEVERITY_COLORS[inc.severity] || '#F59E0B';
                  const offsetX = -13 - idx * 14;
                  const offsetY = -12;
                  const isActiveHl = highlightIncidentId === inc.id;
                  const isResolved = inc.status === 'resolved';
                  return (
                    <g
                      key={inc.id}
                      transform={`translate(${offsetX}, ${offsetY})`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onSelectEntity({ type: 'incident', id: inc.id });
                      }}
                      onMouseEnter={() =>
                        setHoveredInfo({
                          title: `${inc.id} (${inc.severity.toUpperCase()})`,
                          subtitle: inc.title,
                          x: node.x + offsetX,
                          y: node.y + offsetY,
                        })
                      }
                    >
                      {inc.severity === 'critical' && !isResolved && (
                        <circle r={11} fill="none" stroke={color} strokeWidth={1.4} className="animate-ping-slow" />
                      )}
                      <polygon
                        points="0,-8 8,6 -8,6"
                        fill={isResolved ? '#10B981' : color}
                        stroke="#060A12"
                        strokeWidth={isActiveHl ? 2.2 : 1.2}
                      />
                      <text
                        x={0}
                        y={-10}
                        textAnchor="middle"
                        className="fill-slate-200 text-[7.5px] font-mono font-bold"
                      >
                        {inc.id.replace('INC-', '')}
                      </text>
                    </g>
                  );
                })}

                {/* Unit Markers */}
                {nodeUnits.map((u, idx) => {
                  const ox = 11 + idx * 11;
                  const oy = 6;
                  const unavailable = u.status === 'unavailable';
                  return (
                    <g
                      key={u.id}
                      transform={`translate(${ox}, ${oy})`}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        onSelectEntity({ type: 'unit', id: u.id });
                      }}
                      onMouseEnter={() =>
                        setHoveredInfo({
                          title: `${u.id} (${u.transport_mode})`,
                          subtitle: `${u.name} • ${u.status.toUpperCase()}`,
                          x: node.x + ox,
                          y: node.y + oy,
                        })
                      }
                    >
                      <rect
                        x={-5}
                        y={-5}
                        width={10}
                        height={10}
                        rx={u.transport_mode === 'boat' ? 5 : 2}
                        fill={unavailable ? '#475569' : u.transport_mode === 'boat' ? '#0EA5E9' : '#22D3EE'}
                        stroke="#060A12"
                        strokeWidth={1.2}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>

        {/* Hover Tooltip */}
        {hoveredInfo && (
          <div className="pointer-events-none absolute top-3 left-3 z-20 px-2.5 py-1.5 rounded bg-[#0F172A]/95 border border-cyan-500/40 shadow-lg max-w-xs">
            <div className="text-[11px] font-mono font-semibold text-cyan-200">{hoveredInfo.title}</div>
            <div className="text-[10px] text-slate-300">{hoveredInfo.subtitle}</div>
          </div>
        )}

        {/* Click Inspector Overlay */}
        <AnimatePresence>
          {inspectedDetail && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="absolute bottom-3 right-3 z-20 w-72 p-3 rounded bg-[#0B1220]/95 border border-[#2D405B] shadow-xl"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 rounded">
                  {inspectedDetail.badge}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectEntity(null)}
                  className="text-[10px] text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>
              <div className="text-xs font-semibold text-white mb-1">{inspectedDetail.title}</div>
              <ul className="space-y-1">
                {inspectedDetail.lines.map((line, i) => (
                  <li key={i} className="text-[11px] text-slate-300 leading-snug">
                    {line}
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Tactical Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#0B1220] border-t border-[#1E2B40] text-[10px] font-mono text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 bg-red-500 inline-block clip-triangle" />▲ Critical Inc</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 bg-amber-500 inline-block" />▲ High Inc</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-cyan-400 inline-block" />Road Unit</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />Boat Unit</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />Shelter</span>
          <span className="inline-flex items-center gap-1"><span className="w-4 h-0.5 bg-cyan-400 inline-block" />Proposed/Active</span>
          <span className="inline-flex items-center gap-1"><span className="w-4 h-0.5 bg-amber-400 border-b border-dashed inline-block" />Ghost Diff</span>
          <span className="inline-flex items-center gap-1"><span className="w-4 h-0.5 bg-violet-400 inline-block" />Evac → Shelter</span>
        </div>
        <span className="text-slate-500">Click any node, bridge, unit, shelter, or incident to inspect</span>
      </div>
    </div>
  );
};

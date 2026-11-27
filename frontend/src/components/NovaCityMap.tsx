import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Layers, Maximize2, Minimize2, RotateCcw, ShieldAlert, Navigation, Waves } from 'lucide-react';
import { SENTINEL_EASE } from '../motion/primitives';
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
  const reduce = useReducedMotion();
  const [zoom, setZoom] = useState(1);
  const [showGhosts, setShowGhosts] = useState(true);
  const [showFloodZones, setShowFloodZones] = useState(true);
  const [hoveredInfo, setHoveredInfo] = useState<{ title: string; subtitle: string } | null>(null);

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
  const hasAnyHighlight = Boolean(
    highlightIncidentId ||
      highlightUnitId ||
      selectedEntity?.type === 'incident' ||
      selectedEntity?.type === 'unit',
  );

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

  // Real route waypoint animation coordinates when units have moved during simulated execution
  const movedUnitWaypoints = useMemo(() => {
    if (reduce) return {};
    const out: Record<string, { xs: number[]; ys: number[] }> = {};
    for (const asn of activeAssignments) {
      if (asn.status !== 'COMPLETED' && asn.status !== 'ON_SCENE') continue;
      const pathNodes = [...asn.route_to_incident.path];
      if (asn.route_to_shelter && asn.route_to_shelter.path.length > 1) {
        pathNodes.push(...asn.route_to_shelter.path.slice(1));
      }
      if (pathNodes.length >= 2) {
        const coords = pathNodes.map((nid) => nodeMap[nid]).filter(Boolean);
        if (coords.length >= 2) {
          out[asn.unit_id] = {
            xs: coords.map((c) => c.x),
            ys: coords.map((c) => c.y),
          };
        }
      }
    }
    return out;
  }, [activeAssignments, nodeMap, reduce]);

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
          `Node: ${inc.node_id} (${inc.district_id}) • Capability: ${inc.required_capability}`,
          inc.evacuees > 0 ? `Evacuees: ${inc.evacuees} • Shelter transfer required` : 'In-place stabilization / rescue',
          asn
            ? `Assigned: ${asn.unit_id} (${asn.status}, path cost ${asn.route_to_incident.total_cost})`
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
          `Mode: ${u.transport_mode.toUpperCase()} • Cap: ${u.capacity} • At: ${u.current_node_id}`,
          `Capabilities: ${u.capabilities.join(', ')}`,
          u.assigned_incident_id ? `Mission: ${u.assigned_incident_id}` : 'Standing by',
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
          `Occupied: ${s.occupied} / ${s.capacity} • Projected: ${projected}/${s.capacity}`,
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
          `Links: ${e.source} ↔ ${e.target} • Weight: ${e.cost}`,
          `Modes: ${e.allowed_modes.join(', ')} • Flood Risk: ${e.flood_risk}`,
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
        n.is_flooded ? 'Warning: Inside active flood inundation basin' : 'Elevated dry surface',
      ],
    };
  }, [selectedEntity, incidents, resources, shelters, city_graph.edges, nodeMap, activeAssignments, selectedPlan]);

  return (
    <div className="relative flex flex-col bg-[#070C17] border border-white/[0.1] rounded-sm overflow-hidden select-none">
      {/* Crisp Single-Row Tactical Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#090F1D] border-b border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold tracking-[0.12em] uppercase text-sky-300 whitespace-nowrap">
            <Navigation className="w-3.5 h-3.5" />
            Nova City Grid
          </span>
          <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
            25 Nodes • {city_graph.edges.length} Segments • Tick {state.tick}
          </span>
          {b3Blocked && (
            <motion.span
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3, ease: SENTINEL_EASE }}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-mono font-semibold bg-red-500/20 text-red-300 border border-red-500/40 rounded-sm whitespace-nowrap"
            >
              <ShieldAlert className="w-3 h-3" />
              B3 BLOCKED
            </motion.span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowFloodZones((v) => !v)}
            className={`px-2 py-1 text-[10.5px] font-mono rounded-sm border transition ${
              showFloodZones
                ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                : 'bg-[#0E1626] border-white/[0.08] text-slate-400 hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              <Waves className="w-3 h-3" />
              Surge
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowGhosts((v) => !v)}
            className={`px-2 py-1 text-[10.5px] font-mono rounded-sm border transition ${
              showGhosts
                ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                : 'bg-[#0E1626] border-white/[0.08] text-slate-400 hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-1">
              <Layers className="w-3 h-3" />
              Diff Ghosts
            </span>
          </button>
          <div className="flex items-center border border-white/[0.1] rounded-sm overflow-hidden bg-[#0E1626]">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
              className="p-1 text-slate-400 hover:text-white hover:bg-white/[0.05]"
              title="Zoom out"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[10px] font-mono text-slate-300">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
              className="p-1 text-slate-400 hover:text-white hover:bg-white/[0.05]"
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
              className="p-1 text-slate-400 hover:text-white hover:bg-white/[0.05] border-l border-white/[0.08]"
              title="Reset view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main SVG Canvas */}
      <div className="relative w-full overflow-auto bg-[#050912]">
        <svg
          viewBox={`0 0 ${city_graph.width} ${city_graph.height}`}
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
          className="w-full h-auto min-h-[430px] max-h-[600px] transition-transform duration-300"
          onClick={() => onSelectEntity(null)}
        >
          <defs>
            <pattern id="sentinel-fine-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(148,163,184,0.06)" strokeWidth="0.65" />
            </pattern>
            <linearGradient id="nova-river-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#082B47" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#0B3B5E" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#07253D" stopOpacity="0.88" />
            </linearGradient>
            <radialGradient id="flood-severe" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0284C7" stopOpacity="0.06" />
            </radialGradient>
            <radialGradient id="flood-mod" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0369A1" stopOpacity="0.04" />
            </radialGradient>
          </defs>

          <rect width={city_graph.width} height={city_graph.height} fill="url(#sentinel-fine-grid)" />

          {/* District Backdrops */}
          {city_graph.districts.map((d) => (
            <g key={d.id}>
              <rect
                x={d.bounds.x}
                y={d.bounds.y}
                width={d.bounds.width}
                height={d.bounds.height}
                rx={4}
                fill={d.id === 'D1' ? 'rgba(13,22,38,0.65)' : 'rgba(9,15,27,0.5)'}
                stroke="rgba(148,163,184,0.11)"
                strokeWidth={1}
                strokeDasharray="3 5"
              />
              <text
                x={d.bounds.x + 12}
                y={d.bounds.y + 20}
                className="fill-slate-500 text-[10px] font-mono font-semibold uppercase tracking-[0.14em]"
              >
                {d.id} • {d.name}
              </text>
            </g>
          ))}

          {/* Nova River Channel */}
          <path
            d="M 595 15 C 612 135, 588 265, 598 370 C 605 465, 576 535, 588 615"
            fill="none"
            stroke="url(#nova-river-grad)"
            strokeWidth={32}
            strokeLinecap="round"
          />
          <path
            d="M 595 15 C 612 135, 588 265, 598 370 C 605 465, 576 535, 588 615"
            fill="none"
            stroke="#38BDF8"
            strokeOpacity={0.22}
            strokeWidth={1.6}
            className="animate-route-flow"
          />
          <text x={598} y={56} textAnchor="middle" className="fill-sky-300/60 text-[8.5px] font-mono tracking-[0.2em]">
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
                  transition={{ duration: 0.35 }}
                >
                  <polygon
                    points={fz.polygon_points}
                    fill={fz.severity === 'severe' ? 'url(#flood-severe)' : 'url(#flood-mod)'}
                    stroke="#38BDF8"
                    strokeOpacity={0.35}
                    strokeWidth={1}
                    strokeDasharray="4 4"
                  />
                  <text
                    x={Math.min(
                      890,
                      Number(fz.polygon_points.split(' ')[0].split(',')[0]) + 10,
                    )}
                    y={Number(fz.polygon_points.split(' ')[0].split(',')[1]) + 16}
                    textAnchor={fz.id === 'FZ-01' ? 'middle' : 'start'}
                    className="fill-sky-300/80 text-[8px] font-mono"
                  >
                    {fz.id === 'FZ-01' ? `Eastside Basin • ${fz.water_level_m}m` : `${fz.name} • ${fz.water_level_m}m`}
                  </text>
                </motion.g>
              ))}
          </AnimatePresence>

          {/* Graph Edges */}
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
                          : '#182438'
                  }
                  strokeWidth={edge.is_bridge ? 5.5 : isBoatOnly ? 2.2 : 1.7}
                  strokeDasharray={isBlocked ? '4 4' : isBoatOnly ? '5 4' : undefined}
                  strokeOpacity={isBlocked ? 0.92 : 0.85}
                />
                {edge.is_bridge && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <rect
                      x={-22}
                      y={-11}
                      width={44}
                      height={22}
                      rx={2}
                      fill={isBlocked ? '#38090D' : '#0A1220'}
                      stroke={isBlocked ? '#EF4444' : '#38BDF8'}
                      strokeWidth={isBlocked ? 1.8 : 1.1}
                    />
                    <text
                      x={0}
                      y={3}
                      textAnchor="middle"
                      className={`text-[9.5px] font-mono font-bold ${
                        isBlocked ? 'fill-red-300' : 'fill-sky-200'
                      }`}
                    >
                      {edge.bridge_id}
                    </text>
                    {isBlocked && (
                      <>
                        <circle r={21} fill="none" stroke="#EF4444" strokeWidth={1.3} className="animate-ping-slow" />
                        <text x={0} y={23} textAnchor="middle" className="fill-red-400 text-[8.5px] font-mono font-bold">
                          BLOCKED
                        </text>
                      </>
                    )}
                  </g>
                )}
              </g>
            );
          })}

          {/* Ghost Diff Routes */}
          {ghostAssignments.map((ga) => {
            const d = buildPathD(ga.route_to_incident.path);
            if (!d) return null;
            return (
              <path
                key={`ghost-${ga.assignment_id}`}
                d={d}
                fill="none"
                stroke="#F59E0B"
                strokeOpacity={hasAnyHighlight ? 0.2 : 0.48}
                strokeWidth={2.5}
                strokeDasharray="6 6"
              />
            );
          })}

          {/* Active / Proposed Routes */}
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
                    : '#22D3EE';

            const targetOpacity = isInvalidated
              ? 0.6
              : hasAnyHighlight
                ? isHighlighted
                  ? 1
                  : 0.16
                : 0.85;

            return (
              <g key={`route-${asn.assignment_id}`}>
                {dInc && (
                  <motion.path
                    d={dInc}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isHighlighted ? 4 : 2.3}
                    strokeDasharray={isInvalidated ? '5 5' : undefined}
                    className={!isInvalidated ? 'animate-route-flow' : undefined}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: targetOpacity }}
                    transition={{ duration: 0.35, ease: SENTINEL_EASE }}
                  />
                )}
                {dSh && !isInvalidated && (
                  <motion.path
                    d={dSh}
                    fill="none"
                    stroke="#A78BFA"
                    strokeWidth={isHighlighted ? 3 : 1.8}
                    strokeDasharray="4 4"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: hasAnyHighlight ? (isHighlighted ? 0.9 : 0.14) : 0.72 }}
                    transition={{ duration: 0.4, ease: SENTINEL_EASE }}
                  />
                )}
              </g>
            );
          })}

          {/* Animated Dispatched Unit Travel Dots along real route waypoints */}
          {Object.entries(movedUnitWaypoints).map(([uid, wp]) => (
            <motion.circle
              key={`travel-${uid}`}
              r={4.2}
              fill="#10B981"
              stroke="#EAE8E3"
              strokeWidth={1.2}
              initial={{ cx: wp.xs[0], cy: wp.ys[0], opacity: 0.9 }}
              animate={{ cx: wp.xs, cy: wp.ys, opacity: [0.95, 1, 0.85] }}
              transition={{ duration: 1.6, ease: SENTINEL_EASE }}
            />
          ))}

          {/* Nodes, Incidents, Units & Shelters */}
          {city_graph.nodes.map((node) => {
            const nodeIncs = incidentByNode[node.id] || [];
            const nodeUnits = unitsByNode[node.id] || [];
            const shelter = shelterByNode[node.id];
            const isSelected = selectedEntity?.id === node.id;

            const fill =
              node.node_type === 'hospital'
                ? '#EC4899'
                : node.node_type === 'depot'
                  ? '#818CF8'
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
                  })
                }
                onMouseLeave={() => setHoveredInfo(null)}
              >
                <circle
                  r={node.node_type === 'junction' ? 4.5 : 7}
                  fill={fill}
                  stroke={isSelected ? '#FFFFFF' : '#05080F'}
                  strokeWidth={isSelected ? 2 : 1.4}
                />
                <text
                  x={0}
                  y={16.5}
                  textAnchor="middle"
                  className="fill-slate-400/90 text-[8px] font-mono pointer-events-none"
                >
                  {node.id}
                </text>

                {shelter && (
                  <g
                    transform="translate(11, -16)"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onSelectEntity({ type: 'shelter', id: shelter.id });
                    }}
                  >
                    <rect
                      x={0}
                      y={-8}
                      width={52}
                      height={15}
                      rx={2}
                      fill={shelter.status === 'full' ? '#38090D' : '#063B2D'}
                      stroke={shelter.status === 'full' ? '#EF4444' : '#10B981'}
                      strokeWidth={0.9}
                    />
                    <text
                      x={26}
                      y={2.5}
                      textAnchor="middle"
                      className="fill-slate-100 text-[8px] font-mono font-semibold"
                    >
                      {shelter.occupied}/{shelter.capacity}
                    </text>
                  </g>
                )}

                {nodeIncs.map((inc, idx) => {
                  const color = SEVERITY_COLORS[inc.severity] || '#F59E0B';
                  const offsetX = -13 - idx * 13;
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
                        })
                      }
                    >
                      {inc.severity === 'critical' && !isResolved && (
                        <circle r={11} fill="none" stroke={color} strokeWidth={1.3} className="animate-ping-slow" />
                      )}
                      <polygon
                        points="0,-7.5 7.5,5.5 -7.5,5.5"
                        fill={isResolved ? '#10B981' : color}
                        stroke="#05080F"
                        strokeWidth={isActiveHl ? 2 : 1.1}
                      />
                      <text
                        x={0}
                        y={-9.5}
                        textAnchor="middle"
                        className="fill-slate-200 text-[7.5px] font-mono font-bold"
                      >
                        {inc.id.replace('INC-', '')}
                      </text>
                    </g>
                  );
                })}

                {nodeUnits.map((u, idx) => {
                  const ox = 10 + idx * 10.5;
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
                        })
                      }
                    >
                      <rect
                        x={-4.5}
                        y={-4.5}
                        width={9}
                        height={9}
                        rx={u.transport_mode === 'boat' ? 4.5 : 1.5}
                        fill={unavailable ? '#475569' : u.transport_mode === 'boat' ? '#38BDF8' : '#22D3EE'}
                        stroke="#05080F"
                        strokeWidth={1.1}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>

        {/* Subtle Hover Telemetry Pill */}
        {hoveredInfo && (
          <div className="pointer-events-none absolute top-3 left-3 z-20 px-3 py-1.5 rounded-sm bg-[#09101E]/95 border border-sky-400/35 shadow-xl max-w-xs">
            <div className="text-[11px] font-mono font-semibold text-sky-200">{hoveredInfo.title}</div>
            <div className="text-[10px] text-slate-300">{hoveredInfo.subtitle}</div>
          </div>
        )}

        {/* Click Inspector Overlay */}
        <AnimatePresence>
          {inspectedDetail && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.25, ease: SENTINEL_EASE }}
              className="absolute bottom-3 right-3 z-20 w-72 p-3.5 rounded-sm bg-[#09101E]/95 border border-white/[0.15] shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-sky-400/15 text-sky-300 border border-sky-400/30 rounded-sm">
                  {inspectedDetail.badge}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectEntity(null)}
                  className="text-[10px] font-mono text-slate-400 hover:text-white"
                >
                  ESC / Close
                </button>
              </div>
              <div className="text-xs font-semibold text-[#EAE8E3] mb-1.5">{inspectedDetail.title}</div>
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

      {/* Crisp Footer Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[#090F1D] border-t border-white/[0.08] text-[10px] font-mono text-slate-400">
        <div className="flex flex-wrap items-center gap-3.5">
          <span className="inline-flex items-center gap-1"><span className="text-red-400">▲</span> Critical</span>
          <span className="inline-flex items-center gap-1"><span className="text-amber-400">▲</span> High</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 bg-cyan-400 inline-block" /> Road Unit</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-400 inline-block" /> Boat</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Shelter</span>
          <span className="inline-flex items-center gap-1"><span className="w-4 h-0.5 bg-cyan-400 inline-block" /> Route</span>
          <span className="inline-flex items-center gap-1"><span className="w-4 h-0.5 bg-amber-400 border-b border-dashed inline-block" /> Ghost Diff</span>
          <span className="inline-flex items-center gap-1"><span className="w-4 h-0.5 bg-violet-400 inline-block" /> Evac → Shelter</span>
        </div>
        <span className="text-slate-500">Click marker to isolate route</span>
      </div>
    </div>
  );
};

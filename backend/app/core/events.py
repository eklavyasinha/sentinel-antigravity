from __future__ import annotations

import re
import uuid
from typing import Optional

from app.core.models import (
    CrisisEventInput,
    EventLogEntry,
    Incident,
    PlanVersion,
    SimulationState,
    utc_now_iso,
)
from app.core.routing import calculate_route, validate_route_live


def parse_natural_language_event(text: str) -> list[CrisisEventInput]:
    """
    Deterministic keyword/entity parser for natural-language crisis injection.
    Treats text strictly as untrusted data and maps only to supported safe crisis events.
    """
    lower = text.lower()
    parsed: list[CrisisEventInput] = []

    # 1. Bridge blockage detection (B3, B1, or generic bridge)
    if any(k in lower for k in ("block", "collapse", "closed", "impassable", "out", "washout", "damaged")):
        if "b3" in lower or "central river bridge" in lower or "central bridge" in lower:
            parsed.append(CrisisEventInput(event_type="bridge_blocked", target_id="B3"))
        if "b1" in lower or "north causeway" in lower:
            parsed.append(CrisisEventInput(event_type="bridge_blocked", target_id="B1"))

    # 2. Shelter capacity / full / closed detection
    if any(k in lower for k in ("capacity", "full", "overflow", "reached max", "no beds")):
        if "riverside" in lower or "sh-riverside" in lower:
            parsed.append(CrisisEventInput(event_type="shelter_full", target_id="SH-RIVERSIDE"))
        elif "docklands" in lower or "sh-docklands" in lower:
            parsed.append(CrisisEventInput(event_type="shelter_full", target_id="SH-DOCKLANDS"))
        elif "metro" in lower or "sh-metro" in lower:
            parsed.append(CrisisEventInput(event_type="shelter_full", target_id="SH-METRO"))
        elif "summit" in lower or "sh-summit" in lower:
            parsed.append(CrisisEventInput(event_type="shelter_full", target_id="SH-SUMMIT"))
        elif "shelter" in lower:
            parsed.append(CrisisEventInput(event_type="shelter_full", target_id="SH-RIVERSIDE"))
    elif "shelter" in lower and any(k in lower for k in ("unavailable", "evacuated", "flooded", "offline")):
        if "riverside" in lower:
            parsed.append(CrisisEventInput(event_type="shelter_unavailable", target_id="SH-RIVERSIDE"))
        elif "docklands" in lower:
            parsed.append(CrisisEventInput(event_type="shelter_unavailable", target_id="SH-DOCKLANDS"))
        elif "metro" in lower:
            parsed.append(CrisisEventInput(event_type="shelter_unavailable", target_id="SH-METRO"))

    # 3. Unit unavailable detection
    unit_match = re.search(r"\b(u-[a-z]+-\d+)\b", lower)
    if unit_match and any(k in lower for k in ("unavailable", "offline", "disabled", "stalled", "breakdown", "out of service")):
        parsed.append(
            CrisisEventInput(event_type="unit_unavailable", target_id=unit_match.group(1).upper())
        )
    elif any(k in lower for k in ("boat", "ambulance", "rescue", "bus", "unit")) and any(
        k in lower for k in ("unavailable", "offline", "disabled", "stalled", "breakdown")
    ):
        if "boat 1" in lower or "boat alpha" in lower:
            parsed.append(CrisisEventInput(event_type="unit_unavailable", target_id="U-BOAT-1"))
        elif "boat 2" in lower or "boat bravo" in lower:
            parsed.append(CrisisEventInput(event_type="unit_unavailable", target_id="U-BOAT-2"))
        elif "rescue 1" in lower:
            parsed.append(CrisisEventInput(event_type="unit_unavailable", target_id="U-RESCUE-1"))
        elif "evac" in lower:
            parsed.append(CrisisEventInput(event_type="unit_unavailable", target_id="U-EVAC-1"))

    # 4. Flood level rise
    if any(k in lower for k in ("flood level", "water level", "surge rise", "rising water", "inundat")):
        parsed.append(CrisisEventInput(event_type="flood_level_increased", target_id="FZ-01"))

    # 5. Additional incident
    if any(k in lower for k in ("new incident", "additional incident", "collapse", "stranded", "trapped", "medical emergency", "fire", "leak")):
        if not (len(parsed) > 0 and "collapse" in lower and "bridge" in lower):
            severity = "critical" if any(k in lower for k in ("critical", "trapped", "urgent", "life")) else "high"
            cap = "water_rescue" if any(k in lower for k in ("water", "flood", "boat", "submerged")) else (
                "als_trauma" if "medical" in lower or "cardiac" in lower else "rescue"
            )
            node_id = "N22" if cap == "water_rescue" else ("N18" if "harbor" in lower else "N19")
            parsed.append(
                CrisisEventInput(
                    event_type="additional_incident",
                    parameters={
                        "title": text.strip()[:72],
                        "description": f"Reported crisis escalation: {text.strip()}",
                        "node_id": node_id,
                        "severity": severity,
                        "required_capability": cap,
                        "boat_required": cap == "water_rescue",
                    },
                )
            )

    # 6. Road edge explicit ID (E01..E45)
    edge_match = re.search(r"\b(e\d{2}|e-b[13])\b", lower)
    if edge_match and any(k in lower for k in ("block", "closed", "impassable")):
        eid = edge_match.group(1).upper()
        if eid == "E-B3":
            if not any(p.event_type == "bridge_blocked" and p.target_id == "B3" for p in parsed):
                parsed.append(CrisisEventInput(event_type="bridge_blocked", target_id="B3"))
        elif eid == "E-B1":
            if not any(p.event_type == "bridge_blocked" and p.target_id == "B1" for p in parsed):
                parsed.append(CrisisEventInput(event_type="bridge_blocked", target_id="B1"))
        else:
            parsed.append(CrisisEventInput(event_type="road_blocked", target_id=eid))

    return parsed


def _latest_plan(state: SimulationState) -> Optional[PlanVersion]:
    if state.active_plan_id:
        for p in state.plan_versions:
            if p.plan_id == state.active_plan_id:
                return p
    if state.plan_versions:
        return state.plan_versions[-1]
    return None


def _recompute_impacted_assignments(
    state: SimulationState,
    event_label: str,
    run_id: str,
) -> dict[str, list[str]]:
    """
    Identify assignments invalidated by the latest state mutation.
    If the current plan is ACTIVE:
      - Mark ONLY affected assignments INVALIDATED.
      - Preserve unaffected ACTIVE assignments.
      - Reopen affected incidents and free affected available units.
    """
    plan = _latest_plan(state)
    impacted_ids: list[str] = []
    preserved_ids: list[str] = []

    if plan is None:
        return {"impacted_assignments": [], "preserved_active": [], "impacted_incidents": []}

    unit_map = {u.id: u for u in state.resources}
    shelter_map = {s.id: s for s in state.shelters}
    inc_map = {i.id: i for i in state.incidents}

    impacted_incidents: list[str] = []

    for asn in plan.assignments:
        if asn.status == "INVALIDATED":
            continue

        reasons: list[str] = []
        ok_inc, inc_issues = validate_route_live(state.city_graph, asn.route_to_incident)
        if not ok_inc:
            reasons.extend(inc_issues)

        if asn.route_to_shelter is not None:
            ok_sh, sh_issues = validate_route_live(state.city_graph, asn.route_to_shelter)
            if not ok_sh:
                reasons.extend(sh_issues)

        unit = unit_map.get(asn.unit_id)
        if unit and unit.status == "unavailable":
            reasons.append(f"Assigned unit {unit.id} became unavailable")

        if asn.shelter_id and asn.evacuees_routed > 0:
            shelter = shelter_map.get(asn.shelter_id)
            if shelter and shelter.status != "open":
                reasons.append(f"Target shelter {shelter.id} is {shelter.status.upper()}")
            elif shelter and shelter.occupied + asn.evacuees_routed > shelter.capacity:
                reasons.append(f"Target shelter {shelter.id} lacks remaining capacity")

        if reasons:
            impacted_ids.append(asn.assignment_id)
            impacted_incidents.append(asn.incident_id)
            asn.status = "INVALIDATED"
            asn.invalidation_reason = f"{event_label}: {'; '.join(reasons)}"
            if unit and unit.status != "unavailable":
                unit.status = "available"
                unit.assigned_incident_id = None
            inc = inc_map.get(asn.incident_id)
            if inc and inc.status != "resolved":
                inc.status = "open"
        else:
            if asn.status == "ACTIVE":
                preserved_ids.append(asn.assignment_id)

    # Also detect if any open incident has no active/proposed assignment (e.g., new incident)
    covered = {a.incident_id for a in plan.assignments if a.status != "INVALIDATED"}
    for inc in state.incidents:
        if inc.status != "resolved" and inc.id not in covered and inc.id not in impacted_incidents:
            impacted_incidents.append(inc.id)

    if impacted_ids or impacted_incidents:
        state.events.append(
            EventLogEntry(
                event_id=f"EVT-{uuid.uuid4().hex[:8]}",
                run_id=run_id,
                event_type="impact_analysis",
                category="state",
                title="Plan Impact Analysis Complete",
                description=(
                    f"{len(impacted_ids)} assignment(s) INVALIDATED, {len(preserved_ids)} unaffected assignment(s) "
                    f"preserved ACTIVE, {len(impacted_incidents)} incident(s) require replanning."
                ),
                actor="event_engine",
                severity="warning" if impacted_ids else "info",
                data={
                    "impacted_assignments": impacted_ids,
                    "preserved_active": preserved_ids,
                    "impacted_incidents": impacted_incidents,
                },
            )
        )

    return {
        "impacted_assignments": impacted_ids,
        "preserved_active": preserved_ids,
        "impacted_incidents": impacted_incidents,
    }


def apply_single_event(
    state: SimulationState,
    event_input: CrisisEventInput,
    run_id: str,
) -> dict:
    """Validate and apply one structured crisis event to SimulationState."""
    etype = event_input.event_type
    target = event_input.target_id
    params = event_input.parameters or {}

    if etype == "bridge_blocked":
        bridge_id = (target or "B3").upper()
        matched_edges = [e for e in state.city_graph.edges if e.bridge_id == bridge_id]
        if not matched_edges:
            raise ValueError(f"Unknown bridge_id '{bridge_id}'. Valid bridges: B1, B3.")
        for edge in matched_edges:
            edge.status = "blocked"
        label = f"Bridge {bridge_id} Blocked"
        desc = f"{matched_edges[0].name} ({matched_edges[0].source} <-> {matched_edges[0].target}) is now BLOCKED due to flood scour."
        sev = "critical"

    elif etype == "road_blocked":
        edge_id = (target or "").upper()
        matched_edges = [e for e in state.city_graph.edges if e.id.upper() == edge_id]
        if not matched_edges:
            raise ValueError(f"Unknown road edge '{edge_id}'.")
        for edge in matched_edges:
            edge.status = "blocked"
        label = f"Road {edge_id} Blocked"
        desc = f"{matched_edges[0].name} ({edge_id}) is now impassable."
        sev = "warning"

    elif etype == "shelter_full":
        sid = (target or "SH-RIVERSIDE").upper()
        matched = [s for s in state.shelters if s.id.upper() == sid]
        if not matched:
            raise ValueError(f"Unknown shelter '{sid}'.")
        shelter = matched[0]
        shelter.occupied = shelter.capacity
        shelter.status = "full"
        shelter.notes = f"At maximum capacity ({shelter.occupied}/{shelter.capacity}); 0 beds remaining."
        label = f"{shelter.name} Capacity Reached"
        desc = f"{shelter.name} ({shelter.id}) reached {shelter.occupied}/{shelter.capacity} capacity and is closed to new intakes."
        sev = "warning"

    elif etype == "shelter_unavailable":
        sid = (target or "SH-RIVERSIDE").upper()
        matched = [s for s in state.shelters if s.id.upper() == sid]
        if not matched:
            raise ValueError(f"Unknown shelter '{sid}'.")
        shelter = matched[0]
        shelter.status = "unavailable"
        label = f"{shelter.name} Unavailable"
        desc = f"{shelter.name} ({shelter.id}) has been marked UNAVAILABLE due to local inundation."
        sev = "critical"

    elif etype == "unit_unavailable":
        uid = (target or "U-BOAT-1").upper()
        matched = [u for u in state.resources if u.id.upper() == uid]
        if not matched:
            raise ValueError(f"Unknown unit '{uid}'.")
        unit = matched[0]
        unit.status = "unavailable"
        unit.assigned_incident_id = None
        label = f"Unit {unit.id} Unavailable"
        desc = f"{unit.name} ({unit.id}) reported mechanical failure and is offline."
        sev = "warning"

    elif etype == "flood_level_increased":
        fz_id = (target or "FZ-01").upper()
        matched_fz = [z for z in state.city_graph.flood_zones if z.id.upper() == fz_id]
        if not matched_fz:
            raise ValueError(f"Unknown flood zone '{fz_id}'.")
        fz = matched_fz[0]
        fz.water_level_m = round(fz.water_level_m + 0.7, 1)
        fz.severity = "severe"
        # Turn Basin Connector E40 into boat-only if surge increases
        for edge in state.city_graph.edges:
            if edge.id == "E40":
                edge.status = "flooded_boat_only"
                edge.allowed_modes = ["boat"]
        label = f"Flood Surge Rise in {fz.name}"
        desc = f"Water level in {fz.name} rose to {fz.water_level_m}m; Basin Connector (E40) restricted to boats only."
        sev = "warning"

    elif etype == "additional_incident":
        next_num = len(state.incidents) + 1
        new_id = f"INC-{next_num:02d}"
        node_id = params.get("node_id", "N22")
        node_obj = next((n for n in state.city_graph.nodes if n.id == node_id), None)
        district_id = node_obj.district_id if node_obj else "D1"
        req_cap = params.get("required_capability", "water_rescue")
        new_inc = Incident(
            id=new_id,
            title=params.get("title", "Eastside Flood Basin Secondary Collapse"),
            description=params.get(
                "description",
                "Flash surge trapped 6 residents on flooded lower structure requiring boat extraction.",
            ),
            node_id=node_id,
            district_id=district_id,
            severity=params.get("severity", "critical"),
            priority_score=int(params.get("priority_score", 94)),
            urgency="immediate",
            required_capability=req_cap,
            evacuees=int(params.get("evacuees", 6)),
            shelter_needed=bool(params.get("shelter_needed", True)),
            boat_required=bool(params.get("boat_required", req_cap == "water_rescue")),
            vulnerability_note=params.get("vulnerability_note", "Emerging surge distress call."),
            created_at_tick=state.tick,
        )
        state.incidents.append(new_inc)
        label = f"New Incident {new_id}: {new_inc.title}"
        desc = f"{new_inc.severity.upper()} incident at {node_id} ({district_id}) requiring {req_cap}."
        sev = "critical"
    else:
        raise ValueError(f"Unsupported event_type '{etype}'.")

    state.tick += 1
    state.last_updated = utc_now_iso()
    state.events.append(
        EventLogEntry(
            event_id=f"EVT-{uuid.uuid4().hex[:8]}",
            run_id=run_id,
            event_type=f"crisis_{etype}",
            category="crisis_event",
            title=label,
            description=desc,
            actor="crisis_injector",
            severity=sev,  # type: ignore[arg-type]
            data={"event_type": etype, "target_id": target, "parameters": params},
        )
    )

    impact = _recompute_impacted_assignments(state, label, run_id)
    return {"label": label, "description": desc, "impact": impact}


def simulate_plan_execution(
    state: SimulationState,
    run_id: str,
    steps: int = 3,
) -> dict:
    """
    Execute approved ACTIVE plan in simulation only.
    Enforces human approval gate: refuses to run if active_plan_id is missing or not ACTIVE.
    """
    if not state.active_plan_id:
        raise PermissionError("HUMAN_APPROVAL_REQUIRED: No approved ACTIVE plan available for simulated execution.")

    plan = next((p for p in state.plan_versions if p.plan_id == state.active_plan_id), None)
    if plan is None or plan.status not in ("ACTIVE", "EXECUTING"):
        raise PermissionError(
            f"HUMAN_APPROVAL_REQUIRED: Plan status is '{plan.status if plan else 'NONE'}'; operator approval required first."
        )

    # Ensure latest plan isn't waiting on an unapproved revision
    latest = state.plan_versions[-1] if state.plan_versions else None
    if latest and latest.plan_id != plan.plan_id and latest.status == "PROPOSED":
        raise PermissionError(
            f"HUMAN_APPROVAL_REQUIRED: Revised Plan v{latest.version} is PROPOSED and awaits fresh human approval before execution."
        )

    plan.status = "EXECUTING"
    state.execution_status = "running"

    unit_map = {u.id: u for u in state.resources}
    inc_map = {i.id: i for i in state.incidents}
    shelter_map = {s.id: s for s in state.shelters}

    dispatched: list[str] = []
    completed: list[str] = []
    evacuated_total = 0

    for asn in plan.assignments:
        if asn.status == "INVALIDATED":
            continue
        unit = unit_map.get(asn.unit_id)
        inc = inc_map.get(asn.incident_id)
        if not unit or not inc:
            continue

        # Transition through simulated dispatch -> arrival -> completion
        if steps >= 1:
            asn.status = "DISPATCHED"
            unit.status = "dispatched"
            inc.status = "dispatched"
            dispatched.append(asn.assignment_id)

        if steps >= 2:
            asn.status = "ON_SCENE"
            unit.status = "on_scene"
            unit.current_node_id = inc.node_id
            inc.status = "in_progress"

        if steps >= 3:
            asn.status = "COMPLETED"
            inc.status = "resolved"
            unit.status = "available"
            unit.assigned_incident_id = None
            if asn.shelter_id and asn.evacuees_routed > 0:
                shelter = shelter_map.get(asn.shelter_id)
                if shelter:
                    unit.current_node_id = shelter.node_id
                    if shelter.occupied + asn.evacuees_routed <= shelter.capacity:
                        shelter.occupied += asn.evacuees_routed
                        if shelter.occupied >= shelter.capacity:
                            shelter.status = "full"
                        shelter.notes = (
                            f"{shelter.remaining_capacity} bed(s) remaining ({shelter.occupied}/{shelter.capacity}, "
                            f"status: {shelter.status.upper()})."
                        )
                    evacuated_total += asn.evacuees_routed
            completed.append(asn.assignment_id)

    if steps >= 3:
        plan.status = "COMPLETED"
        state.execution_status = "completed"
        state.workflow_phase = "SIMULATION_COMPLETED"
        if state.briefing:
            open_shelters = [
                f"{s.name} ({s.remaining_capacity} beds open)"
                for s in state.shelters
                if s.status == "open"
            ]
            blocked_bridges = [
                e.bridge_id for e in state.city_graph.edges if e.is_bridge and e.status == "blocked"
            ]
            state.briefing.internal_briefing = (
                f"[SIMULATED OPS BRIEFING] Nova City simulation completed at tick {state.tick + steps}: "
                f"Plan v{plan.version} ({plan.strategy}, status COMPLETED) dispatched {len(dispatched)} unit(s), "
                f"resolved {len(completed)} incident(s), and sheltered {evacuated_total} simulated evacuee(s)."
            )
            state.briefing.public_advisory_draft = (
                f"[SIMULATED PUBLIC ADVISORY — DO NOT BROADCAST] Post-dispatch shelter availability: "
                f"{', '.join(open_shelters)}. "
                + (
                    f"Bridge {', '.join(blocked_bridges)} remains closed; emergency detours operate via North Causeway Bridge B1."
                    if blocked_bridges
                    else "Follow local warden guidance."
                )
            )

    state.tick += steps
    state.last_updated = utc_now_iso()

    state.events.append(
        EventLogEntry(
            event_id=f"EVT-{uuid.uuid4().hex[:8]}",
            run_id=run_id,
            event_type="simulated_execution",
            category="execution",
            title=f"Simulated Execution Complete (Plan v{plan.version})",
            description=(
                f"[SIMULATION ONLY] Dispatched {len(dispatched)} unit(s), completed {len(completed)} response "
                f"mission(s), sheltered {evacuated_total} simulated evacuee(s)."
            ),
            actor="simulation_engine",
            severity="success",
            data={
                "plan_id": plan.plan_id,
                "plan_version": plan.version,
                "dispatched": dispatched,
                "completed": completed,
                "evacuated_total": evacuated_total,
                "is_simulated": True,
            },
        )
    )

    return {
        "plan_id": plan.plan_id,
        "plan_version": plan.version,
        "status": plan.status,
        "dispatched_count": len(dispatched),
        "completed_count": len(completed),
        "evacuated_total": evacuated_total,
        "is_simulated": True,
    }

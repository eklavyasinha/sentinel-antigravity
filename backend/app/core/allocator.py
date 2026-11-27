from __future__ import annotations

from typing import Optional

from app.core.models import (
    Assignment,
    Incident,
    ResourceUnit,
    RouteResult,
    Shelter,
    SimulationState,
)
from app.core.routing import calculate_route

SEVERITY_RANK = {"critical": 4, "high": 3, "medium": 2, "low": 1}
URGENCY_RANK = {"immediate": 3, "urgent": 2, "standard": 1}


def _select_shelter_greedy(
    state: SimulationState,
    from_node: str,
    transport_mode: str,
) -> tuple[Optional[Shelter], Optional[RouteResult]]:
    """Baseline shelter selector: picks geographically closest open shelter ignoring remaining capacity."""
    best_shelter: Optional[Shelter] = None
    best_route: Optional[RouteResult] = None
    best_cost = float("inf")
    for shelter in state.shelters:
        if shelter.status != "open":
            continue
        route = calculate_route(
            state.city_graph,
            from_node,
            shelter.node_id,
            transport_mode=transport_mode,  # type: ignore[arg-type]
        )
        if route.feasible and route.total_cost < best_cost:
            best_cost = route.total_cost
            best_shelter = shelter
            best_route = route
    return best_shelter, best_route


def _select_shelter_constrained(
    state: SimulationState,
    from_node: str,
    evacuees: int,
    transport_mode: str,
    projected_loads: dict[str, int],
) -> tuple[Optional[Shelter], Optional[RouteResult]]:
    """Constraint-aware shelter selector: enforces remaining shelter capacity."""
    best_shelter: Optional[Shelter] = None
    best_route: Optional[RouteResult] = None
    best_cost = float("inf")
    for shelter in state.shelters:
        if shelter.status != "open":
            continue
        current_load = projected_loads.get(shelter.id, shelter.occupied)
        if current_load + evacuees > shelter.capacity:
            continue
        route = calculate_route(
            state.city_graph,
            from_node,
            shelter.node_id,
            transport_mode=transport_mode,  # type: ignore[arg-type]
        )
        if route.feasible and route.total_cost < best_cost:
            best_cost = route.total_cost
            best_shelter = shelter
            best_route = route
    return best_shelter, best_route


def allocate_baseline_greedy(state: SimulationState) -> tuple[list[Assignment], list[str], dict[str, int]]:
    """
    Deliberately simple baseline allocator (FIFO greedy nearest-capable-unit).

    Documented limitations:
    1. Processes incidents in arrival/ID order rather than criticality/priority.
    2. Does not reserve scarce specialty units (e.g., swiftwater boats, ALS trauma) for incidents that strictly require them.
    3. Routes evacuees to nearest open shelter without cumulative capacity accounting.
    """
    assignments: list[Assignment] = []
    unassigned: list[str] = []
    used_units: set[str] = set()
    shelter_loads: dict[str, int] = {s.id: s.occupied for s in state.shelters}

    ordered_incidents = sorted(
        [inc for inc in state.incidents if inc.status != "resolved"],
        key=lambda i: i.id,
    )

    for rank, inc in enumerate(ordered_incidents, start=1):
        best_unit: Optional[ResourceUnit] = None
        best_route: Optional[RouteResult] = None
        best_cost = float("inf")

        for unit in state.resources:
            if unit.status == "unavailable" or unit.id in used_units:
                continue
            if inc.required_capability not in unit.capabilities:
                continue
            if inc.boat_required and unit.transport_mode != "boat":
                continue
            if inc.evacuees > 0 and unit.capacity < inc.evacuees:
                continue
            route = calculate_route(
                state.city_graph,
                unit.current_node_id,
                inc.node_id,
                transport_mode=unit.transport_mode,
            )
            if route.feasible and route.total_cost < best_cost:
                best_cost = route.total_cost
                best_unit = unit
                best_route = route

        if best_unit is None or best_route is None:
            unassigned.append(inc.id)
            continue

        used_units.add(best_unit.id)
        shelter_id: Optional[str] = None
        shelter_route: Optional[RouteResult] = None
        evacuees_routed = 0
        if inc.shelter_needed and inc.evacuees > 0:
            shelter, s_route = _select_shelter_greedy(
                state, inc.node_id, best_unit.transport_mode
            )
            if shelter is not None and s_route is not None:
                shelter_id = shelter.id
                shelter_route = s_route
                evacuees_routed = inc.evacuees
                shelter_loads[shelter.id] = shelter_loads.get(shelter.id, shelter.occupied) + evacuees_routed

        assignments.append(
            Assignment(
                assignment_id=f"ASN-G-{inc.id}",
                incident_id=inc.id,
                unit_id=best_unit.id,
                shelter_id=shelter_id,
                evacuees_routed=evacuees_routed,
                route_to_incident=best_route,
                route_to_shelter=shelter_route,
                status="PROPOSED",
                priority_rank=rank,
                rationale=(
                    f"Greedy FIFO nearest capable unit ({best_unit.id}, cost {best_route.total_cost}) "
                    f"without scarcity reservation or shelter capacity accounting."
                ),
            )
        )

    return assignments, unassigned, shelter_loads


def allocate_constraint_aware(
    state: SimulationState,
    preserve_assignments: Optional[list[Assignment]] = None,
) -> tuple[list[Assignment], list[str], dict[str, int]]:
    """
    Constraint-aware allocation strategy.

    Enforces:
    - Preservation of unaffected ACTIVE assignments during active-plan replans.
    - Priority-first ordering (critical > high > medium > low, then priority_score, then scarcity).
    - Specialty preservation penalty so scarce boats / ALS trauma / hazmat units are not wasted on
      generic incidents when standard units can serve them.
    - Cumulative shelter capacity limits across all routed evacuees.
    - Zero double-booking of units.
    """
    preserved: list[Assignment] = []
    used_units: set[str] = set()
    covered_incidents: set[str] = set()
    shelter_loads: dict[str, int] = {s.id: s.occupied for s in state.shelters}

    if preserve_assignments:
        for asn in preserve_assignments:
            if asn.status == "ACTIVE":
                preserved.append(asn.model_copy(deep=True))
                used_units.add(asn.unit_id)
                covered_incidents.add(asn.incident_id)
                if asn.shelter_id:
                    shelter_loads[asn.shelter_id] = (
                        shelter_loads.get(asn.shelter_id, 0) + asn.evacuees_routed
                    )

    remaining_incidents = [
        inc
        for inc in state.incidents
        if inc.status != "resolved" and inc.id not in covered_incidents
    ]

    # Count capable available units per required_capability to prioritize constrained incidents first
    def _capable_count(inc: Incident) -> int:
        return sum(
            1
            for u in state.resources
            if u.status != "unavailable"
            and u.id not in used_units
            and inc.required_capability in u.capabilities
            and (not inc.boat_required or u.transport_mode == "boat")
        )

    ordered_incidents = sorted(
        remaining_incidents,
        key=lambda i: (
            -SEVERITY_RANK[i.severity],
            -i.priority_score,
            -URGENCY_RANK[i.urgency],
            _capable_count(i),
            i.id,
        ),
    )

    # Track unmet critical/high specialty demand dynamically across remaining incidents
    new_assignments: list[Assignment] = []
    unassigned: list[str] = []

    for idx, inc in enumerate(ordered_incidents, start=1):
        unmet_water_rescue = sum(
            1
            for rem in ordered_incidents[idx:]
            if rem.required_capability == "water_rescue"
        )
        unmet_als_trauma = sum(
            1
            for rem in ordered_incidents[idx:]
            if rem.required_capability == "als_trauma" and rem.severity in ("critical", "high")
        )
        unmet_hazmat = sum(
            1
            for rem in ordered_incidents[idx:]
            if rem.required_capability == "hazmat"
        )

        best_score = float("inf")
        best_unit: Optional[ResourceUnit] = None
        best_route: Optional[RouteResult] = None
        best_shelter: Optional[Shelter] = None
        best_shelter_route: Optional[RouteResult] = None

        for unit in state.resources:
            if unit.status == "unavailable" or unit.id in used_units:
                continue
            if inc.required_capability not in unit.capabilities:
                continue
            if inc.boat_required and unit.transport_mode != "boat":
                continue
            if inc.evacuees > 0 and unit.capacity < inc.evacuees:
                continue

            route = calculate_route(
                state.city_graph,
                unit.current_node_id,
                inc.node_id,
                transport_mode=unit.transport_mode,
            )
            if not route.feasible:
                continue

            cand_shelter: Optional[Shelter] = None
            cand_shelter_route: Optional[RouteResult] = None
            shelter_cost = 0.0
            if inc.shelter_needed and inc.evacuees > 0:
                cand_shelter, cand_shelter_route = _select_shelter_constrained(
                    state,
                    inc.node_id,
                    inc.evacuees,
                    unit.transport_mode,
                    shelter_loads,
                )
                if cand_shelter is None or cand_shelter_route is None:
                    continue
                shelter_cost = cand_shelter_route.total_cost * 0.4

            # Specialty-preservation penalty: avoid burning scarce specialized units on generic low/medium calls
            scarcity_penalty = 0.0
            if (
                "water_rescue" in unit.capabilities
                and inc.required_capability != "water_rescue"
                and unmet_water_rescue > 0
            ):
                scarcity_penalty += 25.0
            if (
                "als_trauma" in unit.capabilities
                and inc.required_capability != "als_trauma"
                and (unmet_als_trauma > 0 or inc.severity in ("low", "medium"))
            ):
                scarcity_penalty += 18.0
            if (
                "hazmat" in unit.capabilities
                and inc.required_capability != "hazmat"
                and unmet_hazmat > 0
            ):
                scarcity_penalty += 15.0

            effective_cost = route.total_cost + shelter_cost + scarcity_penalty
            if effective_cost < best_score:
                best_score = effective_cost
                best_unit = unit
                best_route = route
                best_shelter = cand_shelter
                best_shelter_route = cand_shelter_route

        if best_unit is None or best_route is None:
            unassigned.append(inc.id)
            continue

        used_units.add(best_unit.id)
        evacuees_routed = 0
        if inc.shelter_needed and inc.evacuees > 0 and best_shelter is not None:
            evacuees_routed = inc.evacuees
            shelter_loads[best_shelter.id] = (
                shelter_loads.get(best_shelter.id, best_shelter.occupied) + evacuees_routed
            )

        bridges_txt = (
            f" via {', '.join(best_route.uses_bridges)}"
            if best_route.uses_bridges
            else ""
        )
        shelter_txt = (
            f" -> Shelter {best_shelter.id} ({shelter_loads[best_shelter.id]}/{best_shelter.capacity})"
            if best_shelter is not None
            else ""
        )
        new_assignments.append(
            Assignment(
                assignment_id=f"ASN-C-{inc.id}",
                incident_id=inc.id,
                unit_id=best_unit.id,
                shelter_id=best_shelter.id if best_shelter else None,
                evacuees_routed=evacuees_routed,
                route_to_incident=best_route,
                route_to_shelter=best_shelter_route,
                status="PROPOSED",
                priority_rank=idx,
                rationale=(
                    f"Priority-{inc.severity.upper()} constraint-aware match: {best_unit.id} "
                    f"(route cost {best_route.total_cost}{bridges_txt}){shelter_txt}."
                ),
            )
        )

    combined = preserved + new_assignments
    # Re-number priority rank cleanly by incident severity
    inc_map = {i.id: i for i in state.incidents}
    combined.sort(
        key=lambda a: (
            -SEVERITY_RANK[inc_map[a.incident_id].severity],
            -inc_map[a.incident_id].priority_score,
            a.incident_id,
        )
    )
    for rank, asn in enumerate(combined, start=1):
        asn.priority_rank = rank

    return combined, unassigned, shelter_loads

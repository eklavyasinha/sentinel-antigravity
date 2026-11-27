from __future__ import annotations

import uuid
from collections import Counter

from app.core.models import (
    AssignmentDiffItem,
    CritiqueItem,
    EvaluationReport,
    ExecutionMode,
    PlanDiff,
    PlanVersion,
    ScoreBreakdown,
    SimulationState,
)
from app.core.routing import calculate_route, validate_route_live


def evaluate_plan(
    state: SimulationState,
    plan: PlanVersion,
    execution_mode: ExecutionMode = "RULES",
) -> EvaluationReport:
    """
    Deterministic 100-point rubric validator for proposed or active response plans.

    Rubric:
    - Incident Coverage: 30
    - Route Feasibility: 20
    - Resource Feasibility: 15
    - Priority Alignment: 15
    - Shelter Feasibility: 10
    - Conflict Prevention: 10
    """
    critiques: list[CritiqueItem] = []
    warnings: list[str] = []
    passed_checks: list[str] = []

    inc_map = {i.id: i for i in state.incidents}
    unit_map = {u.id: u for u in state.resources}
    shelter_map = {s.id: s for s in state.shelters}

    active_incidents = [i for i in state.incidents if i.status != "resolved"]
    covered_ids = {a.incident_id for a in plan.assignments if a.status != "INVALIDATED"}

    # 1. Incident Coverage (30)
    uncovered = [i for i in active_incidents if i.id not in covered_ids]
    if not active_incidents:
        coverage_score = 30.0
    else:
        base_ratio = len(covered_ids) / len(active_incidents)
        coverage_score = 30.0 * base_ratio
        for inc in uncovered:
            penalty = 8.0 if inc.severity == "critical" else (4.0 if inc.severity == "high" else 2.0)
            coverage_score = max(0.0, coverage_score - penalty)
            critiques.append(
                CritiqueItem(
                    code="UNCOVERED_INCIDENT",
                    severity="critical" if inc.severity in ("critical", "high") else "warning",
                    category="incident_coverage",
                    message=(
                        f"{inc.severity.upper()} incident {inc.id} ({inc.title}) is UNCOVERED "
                        f"(required capability: {inc.required_capability})."
                    ),
                    affected_incident_ids=[inc.id],
                    recommendation="Reallocate scarce capable units by priority before assigning generic tasks.",
                )
            )
            warnings.append(f"Uncovered {inc.severity} incident: {inc.id}")
    coverage_score = round(coverage_score, 1)
    if not uncovered:
        passed_checks.append(f"All {len(active_incidents)} active incidents covered.")

    # 2. Route Feasibility (20)
    route_issues = 0
    invalidated_count = 0
    for asn in plan.assignments:
        if asn.status == "INVALIDATED":
            invalidated_count += 1
            route_issues += 1
            critiques.append(
                CritiqueItem(
                    code="ASSIGNMENT_INVALIDATED",
                    severity="critical",
                    category="route_feasibility",
                    message=f"Assignment {asn.assignment_id} ({asn.unit_id} -> {asn.incident_id}) invalidated: {asn.invalidation_reason}",
                    affected_incident_ids=[asn.incident_id],
                    affected_unit_ids=[asn.unit_id],
                    recommendation="Recalculate detour route or reallocate unaffected unit.",
                )
            )
            continue

        ok, issues = validate_route_live(state.city_graph, asn.route_to_incident)
        if not ok:
            route_issues += 1
            critiques.append(
                CritiqueItem(
                    code="INVALID_INCIDENT_ROUTE",
                    severity="critical",
                    category="route_feasibility",
                    message=f"Unit {asn.unit_id} route to {asn.incident_id} failed live graph check: {'; '.join(issues)}",
                    affected_incident_ids=[asn.incident_id],
                    affected_unit_ids=[asn.unit_id],
                    recommendation="Re-route via intact crossing (e.g., North Causeway Bridge B1) or reassign local unit.",
                )
            )
            warnings.append(f"Blocked/invalid route for {asn.unit_id} -> {asn.incident_id}")

        if asn.route_to_shelter is not None:
            ok_s, issues_s = validate_route_live(state.city_graph, asn.route_to_shelter)
            if not ok_s:
                route_issues += 1
                critiques.append(
                    CritiqueItem(
                        code="INVALID_SHELTER_ROUTE",
                        severity="critical",
                        category="route_feasibility",
                        message=f"Shelter route {asn.incident_id} -> {asn.shelter_id} failed: {'; '.join(issues_s)}",
                        affected_incident_ids=[asn.incident_id],
                        affected_shelter_ids=[asn.shelter_id] if asn.shelter_id else [],
                        recommendation="Select an alternative reachable shelter.",
                    )
                )

    route_score = round(max(0.0, 20.0 - route_issues * 6.0), 1)
    if route_issues == 0:
        passed_checks.append("All incident and shelter routes pass live Nova City graph checks.")

    # 3. Resource Feasibility (15)
    resource_penalties = 0.0
    for asn in plan.assignments:
        if asn.status == "INVALIDATED":
            continue
        unit = unit_map.get(asn.unit_id)
        inc = inc_map.get(asn.incident_id)
        if unit is None or inc is None:
            resource_penalties += 5.0
            continue
        if unit.status == "unavailable":
            resource_penalties += 6.0
            critiques.append(
                CritiqueItem(
                    code="UNIT_UNAVAILABLE",
                    severity="critical",
                    category="resource_feasibility",
                    message=f"Assigned unit {unit.id} is marked UNAVAILABLE.",
                    affected_incident_ids=[inc.id],
                    affected_unit_ids=[unit.id],
                    recommendation="Replace unavailable unit with an available capable unit.",
                )
            )
        if inc.required_capability not in unit.capabilities:
            resource_penalties += 6.0
            critiques.append(
                CritiqueItem(
                    code="CAPABILITY_MISMATCH",
                    severity="critical",
                    category="resource_feasibility",
                    message=f"Unit {unit.id} lacks required capability '{inc.required_capability}' for {inc.id}.",
                    affected_incident_ids=[inc.id],
                    affected_unit_ids=[unit.id],
                    recommendation="Assign a unit certified for the required capability.",
                )
            )
        if inc.boat_required and unit.transport_mode != "boat":
            resource_penalties += 6.0
            critiques.append(
                CritiqueItem(
                    code="BOAT_REQUIRED",
                    severity="critical",
                    category="resource_feasibility",
                    message=f"Incident {inc.id} is in deep flood water and requires a boat unit, not {unit.transport_mode}.",
                    affected_incident_ids=[inc.id],
                    affected_unit_ids=[unit.id],
                    recommendation="Dispatch swiftwater boat unit.",
                )
            )
        if inc.evacuees > 0 and unit.capacity < inc.evacuees:
            resource_penalties += 4.0
            critiques.append(
                CritiqueItem(
                    code="UNIT_CAPACITY_EXCEEDED",
                    severity="warning",
                    category="resource_feasibility",
                    message=f"Unit {unit.id} capacity ({unit.capacity}) is below evacuee count ({inc.evacuees}).",
                    affected_incident_ids=[inc.id],
                    affected_unit_ids=[unit.id],
                )
            )
        # Check scarce boat misallocation when a water_rescue incident is uncovered
        if (
            "water_rescue" in unit.capabilities
            and inc.required_capability != "water_rescue"
            and any(u.required_capability == "water_rescue" for u in uncovered)
        ):
            resource_penalties += 3.5
            critiques.append(
                CritiqueItem(
                    code="SCARCE_ASSET_MISALLOCATION",
                    severity="warning",
                    category="resource_feasibility",
                    message=(
                        f"Scarce swiftwater boat {unit.id} assigned to road-accessible {inc.id} "
                        f"({inc.severity}) while water-rescue incident remains uncovered."
                    ),
                    affected_incident_ids=[inc.id] + [u.id for u in uncovered if u.required_capability == "water_rescue"],
                    affected_unit_ids=[unit.id],
                    recommendation="Reserve swiftwater boats for water_rescue incidents and assign land rescue units.",
                )
            )
    resource_score = round(max(0.0, 15.0 - resource_penalties), 1)
    if resource_penalties == 0:
        passed_checks.append("All unit capabilities, transport modes, and capacities verified.")

    # 4. Priority Alignment (15)
    priority_penalties = 0.0
    # Penalty if any uncovered critical/high incident exists while low/medium incidents received units
    covered_low_med = [
        asn
        for asn in plan.assignments
        if asn.status != "INVALIDATED"
        and inc_map.get(asn.incident_id)
        and inc_map[asn.incident_id].severity in ("low", "medium")
    ]
    uncovered_crit_high = [i for i in uncovered if i.severity in ("critical", "high")]
    if uncovered_crit_high and covered_low_med:
        priority_penalties += 7.0
        critiques.append(
            CritiqueItem(
                code="PRIORITY_INVERSION",
                severity="critical",
                category="priority_alignment",
                message=(
                    f"Priority inversion: {len(covered_low_med)} low/medium incidents were allocated resources "
                    f"while critical/high incident(s) {', '.join(i.id for i in uncovered_crit_high)} went uncovered."
                ),
                affected_incident_ids=[i.id for i in uncovered_crit_high],
                recommendation="Sort incidents by severity & urgency before allocation.",
            )
        )

    # Check ALS Trauma priority mismatch: if a low/medium medical incident uses ALS unit while a critical ALS incident got a slower unit
    als_asn_by_inc = {
        asn.incident_id: asn
        for asn in plan.assignments
        if asn.status != "INVALIDATED"
        and unit_map.get(asn.unit_id)
        and "als_trauma" in unit_map[asn.unit_id].capabilities
    }
    for low_inc_id, low_asn in als_asn_by_inc.items():
        low_inc = inc_map[low_inc_id]
        if low_inc.required_capability != "als_trauma" and low_inc.severity == "low":
            # Check if a critical als_trauma incident took a worse route than low_asn.unit_id could give
            for crit_inc_id, crit_asn in als_asn_by_inc.items():
                crit_inc = inc_map[crit_inc_id]
                if crit_inc.severity == "critical" and crit_inc.required_capability == "als_trauma":
                    alt_route = calculate_route(
                        state.city_graph,
                        unit_map[low_asn.unit_id].current_node_id,
                        crit_inc.node_id,
                        transport_mode="road",
                    )
                    if alt_route.feasible and alt_route.total_cost + 2 < crit_asn.route_to_incident.total_cost:
                        priority_penalties += 5.0
                        critiques.append(
                            CritiqueItem(
                                code="ALS_PRIORITY_MISMATCH",
                                severity="warning",
                                category="priority_alignment",
                                message=(
                                    f"Closest ALS Trauma unit {low_asn.unit_id} was dispatched to LOW-severity {low_inc_id}, "
                                    f"forcing CRITICAL {crit_inc_id} to wait for {crit_asn.unit_id} "
                                    f"(cost {crit_asn.route_to_incident.total_cost} vs {alt_route.total_cost})."
                                ),
                                affected_incident_ids=[crit_inc_id, low_inc_id],
                                affected_unit_ids=[low_asn.unit_id, crit_asn.unit_id],
                                recommendation="Assign closest ALS unit to critical cardiac/trauma emergencies first.",
                            )
                        )
    priority_score = round(max(0.0, 15.0 - priority_penalties), 1)
    if priority_penalties == 0:
        passed_checks.append("Resource allocation aligns strictly with incident severity and urgency.")

    # 5. Shelter Feasibility (10)
    shelter_penalties = 0.0
    projected_additions: dict[str, int] = {}
    for asn in plan.assignments:
        if asn.status == "INVALIDATED":
            continue
        inc = inc_map.get(asn.incident_id)
        if inc and inc.shelter_needed and inc.evacuees > 0:
            if not asn.shelter_id:
                shelter_penalties += 5.0
                critiques.append(
                    CritiqueItem(
                        code="MISSING_SHELTER_ASSIGNMENT",
                        severity="critical",
                        category="shelter_feasibility",
                        message=f"Evacuation incident {inc.id} ({inc.evacuees} evacuees) has no assigned shelter.",
                        affected_incident_ids=[inc.id],
                        recommendation="Assign an open shelter with sufficient remaining capacity.",
                    )
                )
            else:
                projected_additions[asn.shelter_id] = (
                    projected_additions.get(asn.shelter_id, 0) + asn.evacuees_routed
                )

    for sid, added in projected_additions.items():
        shelter = shelter_map.get(sid)
        if shelter is None:
            shelter_penalties += 5.0
            continue
        if shelter.status != "open":
            shelter_penalties += 6.0
            critiques.append(
                CritiqueItem(
                    code="SHELTER_NOT_OPEN",
                    severity="critical",
                    category="shelter_feasibility",
                    message=f"Shelter {shelter.name} ({sid}) status is '{shelter.status.upper()}' and cannot accept {added} evacuees.",
                    affected_shelter_ids=[sid],
                    recommendation="Divert evacuees to Docklands Shelter or Metro Civic Shelter.",
                )
            )
        elif shelter.occupied + added > shelter.capacity:
            overflow = (shelter.occupied + added) - shelter.capacity
            shelter_penalties += 8.0
            critiques.append(
                CritiqueItem(
                    code="SHELTER_CAPACITY_EXCEEDED",
                    severity="critical",
                    category="shelter_feasibility",
                    message=(
                        f"{shelter.name} ({sid}) capacity exceeded: {shelter.occupied} occupied + {added} routed "
                        f"= {shelter.occupied + added} / {shelter.capacity} (+{overflow} overflow)."
                    ),
                    affected_shelter_ids=[sid],
                    recommendation="Split evacuee routing across Docklands Shelter and Metro Civic Shelter.",
                )
            )
            warnings.append(f"Shelter overflow at {sid} (+{overflow} beds)")
    shelter_score = round(max(0.0, 10.0 - shelter_penalties), 1)
    if shelter_penalties == 0:
        passed_checks.append("All shelter capacities respected with zero overflow.")

    # 6. Conflict Prevention (10)
    conflict_penalties = 0.0
    active_unit_counts = Counter(
        asn.unit_id for asn in plan.assignments if asn.status != "INVALIDATED"
    )
    for uid, count in active_unit_counts.items():
        if count > 1:
            conflict_penalties += 5.0
            critiques.append(
                CritiqueItem(
                    code="UNIT_DOUBLE_BOOKED",
                    severity="critical",
                    category="conflict_prevention",
                    message=f"Unit {uid} is double-booked across {count} incidents.",
                    affected_unit_ids=[uid],
                    recommendation="Ensure 1:1 active unit assignment.",
                )
            )
    inc_counts = Counter(
        asn.incident_id for asn in plan.assignments if asn.status != "INVALIDATED"
    )
    for iid, count in inc_counts.items():
        if count > 1:
            conflict_penalties += 3.0
            critiques.append(
                CritiqueItem(
                    code="DUPLICATE_INCIDENT_ASSIGNMENT",
                    severity="warning",
                    category="conflict_prevention",
                    message=f"Incident {iid} has {count} concurrent assignments.",
                    affected_incident_ids=[iid],
                )
            )
    conflict_score = round(max(0.0, 10.0 - conflict_penalties), 1)
    if conflict_penalties == 0:
        passed_checks.append("Zero double-booking or unit resource conflicts detected.")

    total = round(
        coverage_score
        + route_score
        + resource_score
        + priority_score
        + shelter_score
        + conflict_score,
        1,
    )

    has_critical = any(c.severity == "critical" for c in critiques)
    verdict = "NEEDS_REVISION" if (has_critical or total < 80.0) else "APPROVED_PROPOSAL"

    explanations = {
        "incident_coverage": f"{len(covered_ids)}/{len(active_incidents)} active incidents covered ({len(uncovered)} uncovered).",
        "route_feasibility": f"{route_issues} route constraint violations detected over live Nova City graph.",
        "resource_feasibility": "Specialty asset scarcity and capability verification across assigned units.",
        "priority_alignment": "Severity-first ordering and critical emergency asset priority check.",
        "shelter_feasibility": "Cumulative evacuee load vs remaining shelter capacity verification.",
        "conflict_prevention": "Double-booking and duplicate incident assignment verification.",
    }

    summary = (
        f"Plan v{plan.version} ({plan.strategy}) scored {total}/100 — {verdict}. "
        f"Detected {len(critiques)} critique item(s)."
        if critiques
        else f"Plan v{plan.version} ({plan.strategy}) scored {total}/100 — {verdict}. All deterministic checks passed."
    )

    return EvaluationReport(
        evaluation_id=f"EVAL-{uuid.uuid4().hex[:8]}",
        plan_id=plan.plan_id,
        plan_version=plan.version,
        verdict=verdict,
        score=ScoreBreakdown(
            incident_coverage=coverage_score,
            route_feasibility=route_score,
            resource_feasibility=resource_score,
            priority_alignment=priority_score,
            shelter_feasibility=shelter_score,
            conflict_prevention=conflict_score,
            total=total,
            explanations=explanations,
        ),
        critiques=critiques,
        warnings=warnings,
        passed_checks=passed_checks,
        summary=summary,
        execution_mode=execution_mode,
    )


def compare_plan_versions(
    state: SimulationState,
    from_plan: PlanVersion,
    to_plan: PlanVersion,
) -> PlanDiff:
    """Compute a detailed structured diff between two plan versions."""
    inc_map = {i.id: i for i in state.incidents}
    from_map = {a.incident_id: a for a in from_plan.assignments}
    to_map = {a.incident_id: a for a in to_plan.assignments}

    all_inc_ids = sorted(set(from_map.keys()) | set(to_map.keys()))
    changes: list[AssignmentDiffItem] = []

    preserved_active = 0
    invalidated_count = sum(1 for a in from_plan.assignments if a.status == "INVALIDATED")
    routes_changed = 0
    units_reallocated = 0
    shelters_changed = 0

    for iid in all_inc_ids:
        inc = inc_map.get(iid)
        title = inc.title if inc else iid
        a_old = from_map.get(iid)
        a_new = to_map.get(iid)

        if a_old is None and a_new is not None:
            changes.append(
                AssignmentDiffItem(
                    incident_id=iid,
                    incident_title=title,
                    change_type="newly_covered",
                    to_unit_id=a_new.unit_id,
                    to_shelter_id=a_new.shelter_id,
                    to_cost=a_new.route_to_incident.total_cost,
                    to_path=a_new.route_to_incident.path,
                    reason=f"Newly covered by {a_new.unit_id} (cost {a_new.route_to_incident.total_cost}).",
                )
            )
            continue

        if a_old is not None and a_new is None:
            changes.append(
                AssignmentDiffItem(
                    incident_id=iid,
                    incident_title=title,
                    change_type="removed",
                    from_unit_id=a_old.unit_id,
                    from_shelter_id=a_old.shelter_id,
                    from_cost=a_old.route_to_incident.total_cost,
                    from_path=a_old.route_to_incident.path,
                    reason="No longer assigned in target plan.",
                )
            )
            continue

        assert a_old is not None and a_new is not None
        unit_changed = a_old.unit_id != a_new.unit_id
        shelter_changed = a_old.shelter_id != a_new.shelter_id
        route_changed = a_old.route_to_incident.path != a_new.route_to_incident.path

        if unit_changed:
            units_reallocated += 1
        if shelter_changed:
            shelters_changed += 1
        if route_changed:
            routes_changed += 1

        if unit_changed:
            ctype = "unit_reallocated"
            reason = (
                f"Unit reallocated from {a_old.unit_id} (cost {a_old.route_to_incident.total_cost}) "
                f"to {a_new.unit_id} (cost {a_new.route_to_incident.total_cost})."
            )
        elif shelter_changed:
            ctype = "shelter_changed"
            reason = f"Shelter diverted from {a_old.shelter_id} to {a_new.shelter_id}."
        elif route_changed:
            ctype = "route_changed"
            reason = (
                f"Route recalculated for {a_new.unit_id}: cost {a_old.route_to_incident.total_cost} -> "
                f"{a_new.route_to_incident.total_cost} ({' -> '.join(a_new.route_to_incident.path)})."
            )
        else:
            ctype = "unchanged"
            if a_new.status == "ACTIVE":
                preserved_active += 1
            reason = f"Assignment {a_new.unit_id} -> {iid} remained valid and unchanged."

        changes.append(
            AssignmentDiffItem(
                incident_id=iid,
                incident_title=title,
                change_type=ctype,
                from_unit_id=a_old.unit_id,
                to_unit_id=a_new.unit_id,
                from_shelter_id=a_old.shelter_id,
                to_shelter_id=a_new.shelter_id,
                from_cost=a_old.route_to_incident.total_cost,
                to_cost=a_new.route_to_incident.total_cost,
                from_path=a_old.route_to_incident.path,
                to_path=a_new.route_to_incident.path,
                reason=reason,
            )
        )

    from_score = from_plan.evaluation.score.total if from_plan.evaluation else 0.0
    to_score = to_plan.evaluation.score.total if to_plan.evaluation else 0.0
    delta = round(to_score - from_score, 1)

    return PlanDiff(
        from_plan_id=from_plan.plan_id,
        from_version=from_plan.version,
        to_plan_id=to_plan.plan_id,
        to_version=to_plan.version,
        from_score=from_score,
        to_score=to_score,
        score_delta=delta,
        summary=(
            f"v{from_plan.version} ({from_score}) -> v{to_plan.version} ({to_score}): "
            f"{routes_changed} route change(s), {units_reallocated} unit reallocation(s), "
            f"{shelters_changed} shelter diversion(s), {preserved_active} preserved ACTIVE."
        ),
        changes=changes,
        preserved_active_count=preserved_active,
        invalidated_count=invalidated_count,
        routes_changed_count=routes_changed,
        units_reallocated_count=units_reallocated,
        shelters_changed_count=shelters_changed,
    )

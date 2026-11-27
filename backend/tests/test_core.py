from __future__ import annotations

import os
import tempfile

import pytest

from app.core.allocator import allocate_baseline_greedy, allocate_constraint_aware
from app.core.evaluator import compare_plan_versions, evaluate_plan
from app.core.events import (
    apply_single_event,
    parse_natural_language_event,
    simulate_plan_execution,
)
from app.core.models import CrisisEventInput, PlanVersion
from app.core.routing import calculate_alternative_route, calculate_route
from app.core.tools import ToolExecutor
from app.data.nova_city import build_nova_city_scenario
from app.rag.retriever import BM25Retriever
from app.storage.store import MemoryStateStore, SQLiteStateStore


def test_nova_city_graph_structure():
    state = build_nova_city_scenario()
    g = state.city_graph
    assert len(g.districts) == 3
    assert len(g.nodes) == 25
    assert len(g.edges) >= 40
    bridges = [e for e in g.edges if e.is_bridge]
    assert {b.bridge_id for b in bridges} == {"B1", "B3"}
    assert len(state.incidents) == 9
    assert len(state.resources) == 13
    assert len(state.shelters) == 4


def test_routing_dijkstra_and_bridge_detour():
    state = build_nova_city_scenario()
    # Direct across B3 from Civic Depot (N11) to St. Jude (N20): N11 -> N14 -> N18 -> N20 = 3+3+3 = 9
    r_open = calculate_route(state.city_graph, "N11", "N20", transport_mode="road")
    assert r_open.feasible is True
    assert r_open.total_cost == 9.0
    assert "B3" in r_open.uses_bridges

    # South Floodway is boat-only
    r_road_sf = calculate_route(state.city_graph, "N15", "N25", transport_mode="road")
    assert "E-SF1" not in r_road_sf.edge_ids

    r_boat_sf = calculate_route(state.city_graph, "N15", "N25", transport_mode="boat")
    assert r_boat_sf.feasible is True
    assert r_boat_sf.edge_ids == ["E-SF1"]
    assert r_boat_sf.total_cost == 5.0

    # Block B3 -> must detour via B1
    r_alt = calculate_alternative_route(
        state.city_graph, "N11", "N20", transport_mode="road", avoid_bridges=["B3"]
    )
    assert r_alt.feasible is True
    assert "B3" not in r_alt.uses_bridges
    assert "B1" in r_alt.uses_bridges
    assert r_alt.total_cost > r_open.total_cost

    # Block BOTH B1 and B3 -> road unreachable from Midtown (N11) to Harbor (N20)
    r_none = calculate_alternative_route(
        state.city_graph, "N11", "N20", transport_mode="road", avoid_bridges=["B1", "B3"]
    )
    assert r_none.feasible is False


def test_baseline_greedy_fails_evaluator_and_constraint_aware_fixes_it():
    state = build_nova_city_scenario()

    # Plan v1: Baseline Greedy
    g_asn, g_unassigned, g_loads = allocate_baseline_greedy(state)
    plan_v1 = PlanVersion(
        plan_id="PLAN-1",
        version=1,
        strategy="baseline_greedy",
        status="DRAFT",
        assignments=g_asn,
        unassigned_incidents=g_unassigned,
        shelter_loads=g_loads,
    )
    eval_v1 = evaluate_plan(state, plan_v1)

    assert "INC-07" in g_unassigned  # Critical water rescue starved of boats!
    assert g_loads["SH-RIVERSIDE"] > 90  # Shelter capacity violated!
    assert eval_v1.verdict == "NEEDS_REVISION"
    assert eval_v1.score.total < 80.0
    crit_codes = {c.code for c in eval_v1.critiques}
    assert "UNCOVERED_INCIDENT" in crit_codes
    assert "SHELTER_CAPACITY_EXCEEDED" in crit_codes

    # Plan v2: Constraint-Aware
    c_asn, c_unassigned, c_loads = allocate_constraint_aware(state)
    plan_v2 = PlanVersion(
        plan_id="PLAN-2",
        version=2,
        strategy="constraint_aware",
        status="PROPOSED",
        assignments=c_asn,
        unassigned_incidents=c_unassigned,
        shelter_loads=c_loads,
    )
    eval_v2 = evaluate_plan(state, plan_v2)

    assert c_unassigned == []
    assert len(c_asn) == 9
    assert len({a.unit_id for a in c_asn}) == 9  # zero double booking
    for shelter in state.shelters:
        assert c_loads[shelter.id] <= shelter.capacity
    assert eval_v2.verdict == "APPROVED_PROPOSAL"
    assert eval_v2.score.total >= 95.0

    # Verify at least 2 active routes cross B3 in Plan v2 so B3 blockage triggers real impact
    b3_assignments = [a for a in c_asn if "B3" in a.route_to_incident.uses_bridges]
    assert len(b3_assignments) >= 2


def test_active_plan_b3_blockage_partial_invalidation_and_replan():
    state = build_nova_city_scenario()
    c_asn, c_unassigned, c_loads = allocate_constraint_aware(state)
    for a in c_asn:
        a.status = "ACTIVE"
    plan_v2 = PlanVersion(
        plan_id="PLAN-2",
        version=2,
        strategy="constraint_aware",
        status="ACTIVE",
        assignments=c_asn,
        unassigned_incidents=c_unassigned,
        shelter_loads=c_loads,
    )
    plan_v2.evaluation = evaluate_plan(state, plan_v2)
    state.plan_versions.append(plan_v2)
    state.active_plan_id = plan_v2.plan_id

    # Execution refuses if latest plan is still PROPOSED; works if ACTIVE
    # First inject B3 blockage and Riverside full via NL parser
    parsed = parse_natural_language_event(
        "Bridge B3 is blocked and Riverside Shelter has reached capacity."
    )
    assert len(parsed) == 2
    assert parsed[0].event_type == "bridge_blocked" and parsed[0].target_id == "B3"
    assert parsed[1].event_type == "shelter_full" and parsed[1].target_id == "SH-RIVERSIDE"

    for ev in parsed:
        apply_single_event(state, ev, run_id="RUN-TEST")

    # Check partial invalidation: B3-crossing assignments became INVALIDATED, unaffected stayed ACTIVE
    invalidated = [a for a in plan_v2.assignments if a.status == "INVALIDATED"]
    still_active = [a for a in plan_v2.assignments if a.status == "ACTIVE"]
    assert len(invalidated) >= 2
    assert len(still_active) >= 4

    # Replan preserving unaffected ACTIVE assignments
    r_asn, r_unassigned, r_loads = allocate_constraint_aware(
        state, preserve_assignments=plan_v2.assignments
    )
    plan_v3 = PlanVersion(
        plan_id="PLAN-3",
        version=3,
        strategy="replan",
        status="PROPOSED",
        assignments=r_asn,
        unassigned_incidents=r_unassigned,
        shelter_loads=r_loads,
    )
    plan_v3.evaluation = evaluate_plan(state, plan_v3)
    state.plan_versions.append(plan_v3)

    assert r_unassigned == []
    assert plan_v3.evaluation.verdict == "APPROVED_PROPOSAL"
    assert plan_v3.status == "PROPOSED"

    diff = compare_plan_versions(state, plan_v2, plan_v3)
    assert diff.routes_changed_count >= 2
    assert diff.units_reallocated_count >= 1  # U-EVAC-1 -> U-EVAC-3 on Harbor side!
    assert diff.shelters_changed_count >= 1  # SH-RIVERSIDE -> alternative open shelter!
    assert diff.preserved_active_count == len(still_active)
    assert diff.invalidated_count == len(invalidated)

    # Human approval gate blocks execution while Plan v3 is PROPOSED
    with pytest.raises(PermissionError):
        simulate_plan_execution(state, run_id="RUN-TEST")

    # Approve Plan v3 -> ACTIVE -> Simulated execution succeeds
    plan_v2.status = "SUPERSEDED"
    plan_v3.status = "ACTIVE"
    for a in plan_v3.assignments:
        a.status = "ACTIVE"
    state.active_plan_id = plan_v3.plan_id

    exec_res = simulate_plan_execution(state, run_id="RUN-TEST")
    assert exec_res["completed_count"] == 9
    assert exec_res["is_simulated"] is True
    assert all(i.status == "resolved" for i in state.incidents)


def test_bm25_rag_retrieval_and_tools():
    retriever = BM25Retriever()
    chunks = retriever.query("Bridge B3 closed detour North Causeway B1 Harbor Ward", top_k=3)
    assert len(chunks) >= 2
    assert chunks[0].document_id == "DOC-02"
    assert chunks[0].source_type == "SIMULATED_REFERENCE_NOTE"
    assert chunks[0].score > 0

    state = build_nova_city_scenario()
    executor = ToolExecutor(state, run_id="RUN-TOOLS")
    res, rec = executor.execute("knowledge", "retrieve_knowledge", {"query": "Riverside shelter capacity overflow", "top_k": 3})
    assert rec.success is True
    assert res["chunks"][0]["document_id"] == "DOC-03"
    assert len(state.tool_calls) == 1
    assert len(state.retrieved_chunks) >= 1


def test_session_isolation_sqlite_and_memory():
    mem = MemoryStateStore()
    s1 = build_nova_city_scenario(session_id="sess-a")
    s2 = build_nova_city_scenario(session_id="sess-b")
    mem.save(s1)
    mem.save(s2)

    loaded_a = mem.get("sess-a")
    loaded_b = mem.get("sess-b")
    assert loaded_a is not None and loaded_b is not None
    apply_single_event(loaded_a, CrisisEventInput(event_type="bridge_blocked", target_id="B3"), "R1")
    mem.save(loaded_a)

    b_after = mem.get("sess-b")
    assert b_after is not None
    b3_in_a = next(e for e in mem.get("sess-a").city_graph.edges if e.bridge_id == "B3")
    b3_in_b = next(e for e in b_after.city_graph.edges if e.bridge_id == "B3")
    assert b3_in_a.status == "blocked"
    assert b3_in_b.status == "open"

    with tempfile.TemporaryDirectory() as tmp:
        db = SQLiteStateStore(os.path.join(tmp, "test.db"))
        db.save(loaded_a)
        db.save(loaded_b)
        assert db.list_sessions() == ["sess-a", "sess-b"]
        assert db.get("sess-a").tick == 1
        assert db.get("sess-b").tick == 0


def test_double_booking_unit_unavailable_flood_rise_and_new_incident():
    state = build_nova_city_scenario()
    c_asn, c_unassigned, c_loads = allocate_constraint_aware(state)
    # Intentionally inject duplicate unit assignment to verify evaluator catches double-booking
    c_asn[1].unit_id = c_asn[0].unit_id
    bad_plan = PlanVersion(
        plan_id="PLAN-DUP",
        version=1,
        strategy="constraint_aware",
        status="DRAFT",
        assignments=c_asn,
        unassigned_incidents=c_unassigned,
        shelter_loads=c_loads,
    )
    rep = evaluate_plan(state, bad_plan)
    assert rep.verdict == "NEEDS_REVISION"
    assert any(c.code == "UNIT_DOUBLE_BOOKED" for c in rep.critiques)

    # Test unit_unavailable, flood_level_increased, and additional_incident events
    state2 = build_nova_city_scenario()
    apply_single_event(state2, CrisisEventInput(event_type="unit_unavailable", target_id="U-BOAT-1"), "R2")
    u1 = next(u for u in state2.resources if u.id == "U-BOAT-1")
    assert u1.status == "unavailable"

    apply_single_event(state2, CrisisEventInput(event_type="flood_level_increased", target_id="FZ-01"), "R2")
    e40 = next(e for e in state2.city_graph.edges if e.id == "E40")
    assert e40.status == "flooded_boat_only"

    apply_single_event(
        state2,
        CrisisEventInput(
            event_type="additional_incident",
            parameters={"title": "East Pier Surge Collapse", "node_id": "N22", "required_capability": "water_rescue"},
        ),
        "R2",
    )
    assert len(state2.incidents) == 10
    assert state2.incidents[-1].id == "INC-10"


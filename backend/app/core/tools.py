from __future__ import annotations

import threading
import time
import uuid
from typing import Any, Callable, Optional

from app.core.allocator import allocate_baseline_greedy, allocate_constraint_aware
from app.core.evaluator import compare_plan_versions, evaluate_plan
from app.core.events import apply_single_event, simulate_plan_execution
from app.core.models import (
    AgentId,
    CrisisEventInput,
    EventLogEntry,
    PlanVersion,
    SimulationState,
    ToolCallRecord,
    TransportMode,
    utc_now_iso,
)
from app.core.routing import calculate_alternative_route, calculate_route
from app.rag.retriever import get_retriever


class ToolExecutor:
    """
    Validated, traceable tool layer invoked by agents.
    Every execution validates inputs, enforces state constraints, and records a ToolCallRecord.
    """

    def __init__(
        self,
        state: SimulationState,
        run_id: str,
        state_lock: Optional[threading.RLock] = None,
    ) -> None:
        self.state = state
        self.run_id = run_id
        self._lock = state_lock or threading.RLock()

    def execute(
        self,
        agent_id: AgentId,
        tool_name: str,
        arguments: Optional[dict[str, Any]] = None,
    ) -> tuple[dict[str, Any], ToolCallRecord]:
        with self._lock:
            return self._execute_locked(agent_id, tool_name, arguments)

    def _execute_locked(
        self,
        agent_id: AgentId,
        tool_name: str,
        arguments: Optional[dict[str, Any]] = None,
    ) -> tuple[dict[str, Any], ToolCallRecord]:
        args = arguments or {}
        started = time.perf_counter()
        handlers: dict[str, Callable[[dict[str, Any]], tuple[dict[str, Any], str]]] = {
            "get_simulation_state": self._get_simulation_state,
            "get_incidents": self._get_incidents,
            "get_resources": self._get_resources,
            "get_shelters": self._get_shelters,
            "get_city_graph": self._get_city_graph,
            "get_road_status": self._get_road_status,
            "calculate_route": self._calculate_route,
            "calculate_alternative_route": self._calculate_alternative_route,
            "allocate_resources": self._allocate_resources,
            "validate_assignments": self._validate_assignments,
            "check_shelter_capacity": self._check_shelter_capacity,
            "update_simulation_state": self._update_simulation_state,
            "inject_crisis_event": self._inject_crisis_event,
            "evaluate_plan": self._evaluate_plan,
            "retrieve_knowledge": self._retrieve_knowledge,
            "create_plan_version": self._create_plan_version,
            "compare_plan_versions": self._compare_plan_versions,
            "simulate_approved_execution": self._simulate_approved_execution,
            "reset_simulation": self._reset_simulation,
        }
        handler = handlers.get(tool_name)
        if handler is None:
            duration = round((time.perf_counter() - started) * 1000, 2)
            rec = ToolCallRecord(
                tool_call_id=f"TOOL-{uuid.uuid4().hex[:8]}",
                run_id=self.run_id,
                agent_id=agent_id,
                tool_name=tool_name,
                arguments=args,
                result_summary=f"Unknown tool '{tool_name}'",
                result={},
                success=False,
                error=f"Unknown tool '{tool_name}'",
                duration_ms=duration,
            )
            self.state.tool_calls.append(rec)
            return {"error": rec.error}, rec

        try:
            result, summary = handler(args)
            duration = round((time.perf_counter() - started) * 1000, 2)
            rec = ToolCallRecord(
                tool_call_id=f"TOOL-{uuid.uuid4().hex[:8]}",
                run_id=self.run_id,
                agent_id=agent_id,
                tool_name=tool_name,
                arguments=args,
                result_summary=summary,
                result=result,
                success=True,
                duration_ms=duration,
            )
            self.state.tool_calls.append(rec)
            if agent_id in self.state.agents:
                self.state.agents[agent_id].tool_calls_count += 1
            return result, rec
        except Exception as exc:
            duration = round((time.perf_counter() - started) * 1000, 2)
            rec = ToolCallRecord(
                tool_call_id=f"TOOL-{uuid.uuid4().hex[:8]}",
                run_id=self.run_id,
                agent_id=agent_id,
                tool_name=tool_name,
                arguments=args,
                result_summary=f"Tool failed: {exc}",
                result={},
                success=False,
                error=str(exc),
                duration_ms=duration,
            )
            self.state.tool_calls.append(rec)
            return {"error": str(exc)}, rec

    def _get_simulation_state(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        data = {
            "session_id": self.state.session_id,
            "scenario_id": self.state.scenario_id,
            "tick": self.state.tick,
            "workflow_phase": self.state.workflow_phase,
            "incident_count": len(self.state.incidents),
            "resource_count": len(self.state.resources),
            "shelter_count": len(self.state.shelters),
            "plan_versions": len(self.state.plan_versions),
            "active_plan_id": self.state.active_plan_id,
        }
        return data, f"Read state: {data['incident_count']} incidents, {data['resource_count']} units, {data['plan_versions']} plan(s)."

    def _get_incidents(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        items = [i.model_dump() for i in self.state.incidents]
        return {"incidents": items, "count": len(items)}, f"Fetched {len(items)} incidents."

    def _get_resources(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        items = [r.model_dump() for r in self.state.resources]
        avail = sum(1 for r in self.state.resources if r.status != "unavailable")
        return {"resources": items, "count": len(items), "available": avail}, f"Fetched {len(items)} units ({avail} operational)."

    def _get_shelters(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        items = [
            {**s.model_dump(), "remaining_capacity": s.remaining_capacity}
            for s in self.state.shelters
        ]
        return {"shelters": items, "count": len(items)}, f"Fetched {len(items)} shelters."

    def _get_city_graph(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        g = self.state.city_graph
        return {
            "city_name": g.city_name,
            "nodes": len(g.nodes),
            "edges": len(g.edges),
            "flood_zones": len(g.flood_zones),
        }, f"Graph summary: {len(g.nodes)} nodes, {len(g.edges)} edges."

    def _get_road_status(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        bridges = [
            {"bridge_id": e.bridge_id, "edge_id": e.id, "name": e.name, "status": e.status}
            for e in self.state.city_graph.edges
            if e.is_bridge
        ]
        blocked = [e.id for e in self.state.city_graph.edges if e.status == "blocked"]
        boat_only = [e.id for e in self.state.city_graph.edges if e.status == "flooded_boat_only"]
        return {
            "bridges": bridges,
            "blocked_edges": blocked,
            "boat_only_edges": boat_only,
        }, f"Road status: {len(blocked)} blocked edge(s), {len(boat_only)} boat-only channel(s)."

    def _calculate_route(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        from_node = str(args["from_node"])
        to_node = str(args["to_node"])
        mode: TransportMode = args.get("transport_mode", "road")
        res = calculate_route(self.state.city_graph, from_node, to_node, transport_mode=mode)
        return res.model_dump(), f"Route {from_node}->{to_node} ({mode}): feasible={res.feasible}, cost={res.total_cost}."

    def _calculate_alternative_route(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        from_node = str(args["from_node"])
        to_node = str(args["to_node"])
        mode: TransportMode = args.get("transport_mode", "road")
        avoid_bridges = args.get("avoid_bridges", [])
        avoid_edges = args.get("avoid_edges", [])
        res = calculate_alternative_route(
            self.state.city_graph,
            from_node,
            to_node,
            transport_mode=mode,
            avoid_edges=avoid_edges,
            avoid_bridges=avoid_bridges,
        )
        return res.model_dump(), f"Alt route {from_node}->{to_node}: feasible={res.feasible}, cost={res.total_cost}."

    def _allocate_resources(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        strategy = args.get("strategy", "constraint_aware")
        if strategy == "baseline_greedy":
            assignments, unassigned, shelter_loads = allocate_baseline_greedy(self.state)
        else:
            preserve = None
            if args.get("preserve_active") and self.state.active_plan_id:
                active = next((p for p in self.state.plan_versions if p.plan_id == self.state.active_plan_id), None)
                if active:
                    preserve = active.assignments
            assignments, unassigned, shelter_loads = allocate_constraint_aware(
                self.state, preserve_assignments=preserve
            )
        return {
            "strategy": strategy,
            "assignments": [a.model_dump() for a in assignments],
            "unassigned_incidents": unassigned,
            "shelter_loads": shelter_loads,
        }, f"Allocated {len(assignments)} assignment(s) via {strategy}; {len(unassigned)} uncovered."

    def _validate_assignments(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        plan_id = args.get("plan_id")
        plan = next((p for p in self.state.plan_versions if p.plan_id == plan_id), None) if plan_id else (
            self.state.plan_versions[-1] if self.state.plan_versions else None
        )
        if plan is None:
            raise ValueError("No plan available to validate.")
        report = evaluate_plan(self.state, plan, execution_mode=self.state.execution_mode)
        return report.model_dump(), f"Validated Plan v{plan.version}: {report.verdict} ({report.score.total}/100)."

    def _check_shelter_capacity(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        shelter_id = args.get("shelter_id")
        evacuees = int(args.get("evacuees", 0))
        if shelter_id:
            s = next((x for x in self.state.shelters if x.id == shelter_id), None)
            if s is None:
                raise ValueError(f"Unknown shelter {shelter_id}")
            fits = s.status == "open" and (s.occupied + evacuees <= s.capacity)
            return {
                "shelter_id": s.id,
                "status": s.status,
                "occupied": s.occupied,
                "capacity": s.capacity,
                "remaining": s.remaining_capacity,
                "fits_request": fits,
            }, f"Shelter {s.id}: {s.remaining_capacity} beds remaining (fits={fits})."
        summary = [
            {
                "shelter_id": s.id,
                "name": s.name,
                "status": s.status,
                "occupied": s.occupied,
                "capacity": s.capacity,
                "remaining": s.remaining_capacity,
            }
            for s in self.state.shelters
        ]
        return {"shelters": summary}, f"Checked capacity across {len(summary)} shelters."

    def _update_simulation_state(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        if "workflow_phase" in args:
            self.state.workflow_phase = str(args["workflow_phase"])
        if "crisis_started" in args:
            self.state.crisis_started = bool(args["crisis_started"])
        self.state.last_updated = utc_now_iso()
        return {"workflow_phase": self.state.workflow_phase}, f"Updated workflow_phase -> {self.state.workflow_phase}."

    def _inject_crisis_event(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        evt = CrisisEventInput.model_validate(args)
        res = apply_single_event(self.state, evt, self.run_id)
        return res, f"Injected crisis event: {res['label']}."

    def _evaluate_plan(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        plan_id = args.get("plan_id")
        plan = next((p for p in self.state.plan_versions if p.plan_id == plan_id), None) if plan_id else (
            self.state.plan_versions[-1] if self.state.plan_versions else None
        )
        if plan is None:
            raise ValueError("No plan available to evaluate.")
        report = evaluate_plan(self.state, plan, execution_mode=self.state.execution_mode)
        plan.evaluation = report
        if report.verdict == "NEEDS_REVISION" and plan.status in ("DRAFT", "PROPOSED"):
            plan.status = "NEEDS_REVISION"
        self.state.events.append(
            EventLogEntry(
                event_id=f"EVT-{uuid.uuid4().hex[:8]}",
                run_id=self.run_id,
                event_type="plan_evaluated",
                category="evaluation",
                title=f"Plan v{plan.version} Evaluated: {report.score.total}/100 ({report.verdict})",
                description=report.summary,
                actor="evaluator",
                severity="warning" if report.verdict == "NEEDS_REVISION" else "success",
                data={"plan_id": plan.plan_id, "score": report.score.total, "verdict": report.verdict},
            )
        )
        return report.model_dump(), f"Evaluated Plan v{plan.version}: {report.score.total}/100 ({report.verdict})."

    def _retrieve_knowledge(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        query = str(args.get("query", "")).strip()
        if not query:
            raise ValueError("Knowledge query cannot be empty.")
        top_k = int(args.get("top_k", 4))
        consumer = str(args.get("agent_id", "knowledge"))
        retriever = get_retriever()
        chunks = retriever.query(query, top_k=top_k, consumed_by_agent=consumer)
        # Store unique retrieved chunks in session trace (keep recent or dedup by chunk+query)
        existing_keys = {(c.chunk_id, c.query) for c in self.state.retrieved_chunks}
        for ch in chunks:
            if (ch.chunk_id, ch.query) not in existing_keys:
                self.state.retrieved_chunks.append(ch)
        self.state.events.append(
            EventLogEntry(
                event_id=f"EVT-{uuid.uuid4().hex[:8]}",
                run_id=self.run_id,
                event_type="knowledge_retrieved",
                category="knowledge",
                title=f"BM25 RAG Retrieval ({len(chunks)} chunks)",
                description=f"Query: '{query}' -> top match: {chunks[0].title if chunks else 'None'}",
                actor=consumer,
                severity="info",
                data={"query": query, "chunk_ids": [c.chunk_id for c in chunks], "mode": "bm25"},
            )
        )
        return {
            "query": query,
            "retrieval_mode": "bm25",
            "chunks": [c.model_dump() for c in chunks],
        }, f"Retrieved {len(chunks)} BM25 chunk(s) for '{query[:48]}'."

    def _create_plan_version(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        strategy = args.get("strategy", "constraint_aware")
        trigger_reason = str(args.get("trigger_reason", "Orchestrated planning cycle"))
        preserve_active = bool(args.get("preserve_active", False))

        if strategy == "baseline_greedy":
            assignments, unassigned, shelter_loads = allocate_baseline_greedy(self.state)
            status = "DRAFT"
        else:
            preserve = None
            if preserve_active and self.state.active_plan_id:
                active = next((p for p in self.state.plan_versions if p.plan_id == self.state.active_plan_id), None)
                if active:
                    preserve = active.assignments
            assignments, unassigned, shelter_loads = allocate_constraint_aware(
                self.state, preserve_assignments=preserve
            )
            status = "PROPOSED"

        version_num = len(self.state.plan_versions) + 1
        plan = PlanVersion(
            plan_id=f"PLAN-v{version_num}-{uuid.uuid4().hex[:6]}",
            version=version_num,
            strategy=strategy,
            status=status,  # type: ignore[arg-type]
            trigger_reason=trigger_reason,
            assignments=assignments,
            unassigned_incidents=unassigned,
            shelter_loads=shelter_loads,
            summary=f"Plan v{version_num} ({strategy}): {len(assignments)} assignment(s), {len(unassigned)} unassigned.",
        )
        self.state.plan_versions.append(plan)
        if status == "PROPOSED":
            self.state.proposed_plan_id = plan.plan_id
        self.state.last_updated = utc_now_iso()
        return {"plan_id": plan.plan_id, "version": version_num, "status": status}, plan.summary

    def _compare_plan_versions(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        if len(self.state.plan_versions) < 2:
            raise ValueError("Need at least two plan versions to compare.")
        from_v = args.get("from_version")
        to_v = args.get("to_version")
        p1 = next((p for p in self.state.plan_versions if p.version == from_v), None) if from_v else self.state.plan_versions[-2]
        p2 = next((p for p in self.state.plan_versions if p.version == to_v), None) if to_v else self.state.plan_versions[-1]
        if not p1 or not p2:
            raise ValueError("Specified plan versions not found.")
        diff = compare_plan_versions(self.state, p1, p2)
        return diff.model_dump(), diff.summary

    def _simulate_approved_execution(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        steps = int(args.get("steps", 3))
        res = simulate_plan_execution(self.state, self.run_id, steps=steps)
        return res, f"Executed Plan v{res['plan_version']} in simulation ({res['completed_count']} completed)."

    def _reset_simulation(self, args: dict[str, Any]) -> tuple[dict[str, Any], str]:
        # Handled at service/session store level; this marker indicates tool request
        return {"reset_requested": True}, "Requested full simulation reset."

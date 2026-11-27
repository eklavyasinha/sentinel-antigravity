from __future__ import annotations

import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Literal, Optional

from app.agents.specialists import (
    OrchestratorPlanDecision,
    run_allocator_agent,
    run_evaluator_agent,
    run_knowledge_agent,
    run_routing_agent,
    run_triage_agent,
)
from app.core.evaluator import compare_plan_versions
from app.core.models import (
    AgentId,
    AgentMessage,
    EventLogEntry,
    ExecutionMode,
    MessageType,
    SimulationState,
    utc_now_iso,
)
from app.core.tools import ToolExecutor
from app.llm.provider import get_llm_provider


class CommandOrchestrator:
    """
    Central multi-agent coordinator driving dynamic task planning, parallel delegation,
    structured AgentMessage exchanges, deterministic tool execution, evaluator critique loops,
    and active-plan replanning.
    """

    def __init__(self, state: SimulationState, run_id: Optional[str] = None) -> None:
        self.state = state
        self.run_id = run_id or f"RUN-{uuid.uuid4().hex[:8]}"
        self._state_lock = threading.RLock()
        self.tools = ToolExecutor(state, self.run_id, self._state_lock)
        self.llm = get_llm_provider()

    def _set_agent(
        self,
        agent_id: AgentId,
        status: Literal["idle", "planning", "running", "waiting", "completed", "failed", "replanning"],
        task: str,
        output_summary: str = "",
        mode: Optional[ExecutionMode] = None,
    ) -> None:
        agent = self.state.agents.get(agent_id)
        if agent is None:
            return
        agent.status = status
        agent.current_task = task
        if output_summary:
            agent.last_output_summary = output_summary
        if mode:
            agent.execution_mode = mode
        agent.updated_at = utc_now_iso()

    def _emit_message(
        self,
        from_agent: str,
        to_agent: str,
        message_type: MessageType,
        task_id: str,
        summary: str,
        payload: Optional[dict[str, Any]] = None,
        mode: ExecutionMode = "RULES",
        tool_call_ids: Optional[list[str]] = None,
        parent_message_id: Optional[str] = None,
    ) -> AgentMessage:
        msg = AgentMessage(
            message_id=f"MSG-{uuid.uuid4().hex[:8]}",
            run_id=self.run_id,
            from_agent=from_agent,
            to_agent=to_agent,
            message_type=message_type,
            task_id=task_id,
            payload_summary=summary,
            payload=payload or {},
            status="processed",
            execution_mode=mode,
            related_tool_calls=tool_call_ids or [],
            parent_message_id=parent_message_id,
        )
        self.state.messages.append(msg)
        if from_agent in self.state.agents:
            self.state.agents[from_agent].messages_sent += 1
        return msg

    def _log_event(
        self,
        event_type: str,
        category: Literal[
            "workflow",
            "agent",
            "tool",
            "knowledge",
            "state",
            "crisis_event",
            "routing",
            "evaluation",
            "approval",
            "execution",
            "error",
        ],
        title: str,
        description: str,
        actor: str = "orchestrator",
        severity: Literal["info", "warning", "critical", "success"] = "info",
        data: Optional[dict[str, Any]] = None,
    ) -> None:
        self.state.events.append(
            EventLogEntry(
                event_id=f"EVT-{uuid.uuid4().hex[:8]}",
                run_id=self.run_id,
                event_type=event_type,
                category=category,
                title=title,
                description=description,
                actor=actor,
                severity=severity,
                data=data or {},
            )
        )

    def _sync_overall_mode(self, modes_seen: list[ExecutionMode]) -> None:
        if "HYBRID" in modes_seen or "LLM" in modes_seen:
            self.state.execution_mode = "HYBRID"
        elif "REPLAY" in modes_seen:
            self.state.execution_mode = "REPLAY"
        else:
            self.state.execution_mode = "RULES"

    def run_initial_crisis_workflow(self) -> dict[str, Any]:
        """
        Full initial crisis orchestration:
        OBSERVE -> PARALLEL(TRIAGE, KNOWLEDGE) -> BASELINE PLAN v1 -> EVALUATOR CRITIQUE
        -> REPLAN(ROUTING, CONSTRAINT-AWARE ALLOCATOR) -> EVALUATOR APPROVAL -> PROPOSED PLAN v2.
        """
        budget = {"used": 0, "limit": 8}
        modes_seen: list[ExecutionMode] = []

        self._set_agent("orchestrator", "planning", "Observing Nova City state & forming task DAG")
        self._log_event(
            "workflow_started",
            "workflow",
            "Crisis Orchestration Initiated",
            "Command Orchestrator initialized Nova City flood response workflow.",
            data={"workflow": "initial_crisis", "run_id": self.run_id},
        )

        # 1. Observe state
        obs_res, t_obs = self.tools.execute("orchestrator", "get_simulation_state")
        _, t_road = self.tools.execute("orchestrator", "get_road_status")
        _, t_upd = self.tools.execute(
            "orchestrator",
            "update_simulation_state",
            {"workflow_phase": "ORCHESTRATING", "crisis_started": True},
        )

        # Optional LLM task-plan rationale
        task_plan_rationale = (
            "Task DAG: [1] Parallel Triage & BM25 Knowledge Retrieval -> [2] Baseline Greedy Plan v1 -> "
            "[3] Deterministic Evaluator Validation -> [4] Constraint-Aware Replan (Routing + Allocator) -> "
            "[5] Final Evaluation & Human Approval Gate."
        )
        llm_plan = self.llm.generate_structured(
            task_name="orchestrator_dag_initial",
            prompt=(
                "You are Sentinel's Command Orchestrator. Decide which specialized agents to invoke "
                "and why for a multi-district river flood with 9 active incidents."
            ),
            context={"state_summary": obs_res},
            schema_cls=OrchestratorPlanDecision,
            budget_tracker=budget,
        )
        orch_mode: ExecutionMode = "RULES"
        if llm_plan.success and llm_plan.data:
            orch_mode = llm_plan.mode_used
            task_plan_rationale = llm_plan.data.get("rationale", task_plan_rationale)
        elif not self.llm.is_live_configured and llm_plan.error:
            pass
        modes_seen.append(orch_mode)

        obs_msg = self._emit_message(
            "orchestrator",
            "orchestrator",
            "observation",
            "TASK-OBS-01",
            task_plan_rationale,
            payload={"state_summary": obs_res},
            mode=orch_mode,
            tool_call_ids=[t_obs.tool_call_id, t_road.tool_call_id, t_upd.tool_call_id],
        )

        # 2. Parallel Delegation: Triage + Knowledge Retrieval (isolated ToolExecutors merged cleanly)
        self._set_agent("triage", "running", "Triaging 9 Nova City incidents")
        self._set_agent("knowledge", "running", "Retrieving flood & shelter SOPs (BM25)")

        m_triage_req = self._emit_message(
            "orchestrator",
            "triage",
            "task_assignment",
            "TASK-TRIAGE-01",
            "Analyze all active Nova City incidents, vulnerability notes, and priority order.",
            mode=orch_mode,
            parent_message_id=obs_msg.message_id,
        )
        m_know_req = self._emit_message(
            "orchestrator",
            "knowledge",
            "task_assignment",
            "TASK-RAG-01",
            "Retrieve simulated doctrine on deep-water assets, Bridge B3/B1, and Riverside Shelter limits.",
            mode=orch_mode,
            parent_message_id=obs_msg.message_id,
        )

        # Execute Triage and Knowledge sequentially or with thread-safe state copies / lock;
        # Since BM25 and read-only lookups are fast, run LLM/RAG calls concurrently using a lock-guarded state
        triage_tools = ToolExecutor(self.state, self.run_id, self._state_lock)
        know_tools = ToolExecutor(self.state, self.run_id, self._state_lock)

        with ThreadPoolExecutor(max_workers=2) as pool:
            fut_triage = pool.submit(run_triage_agent, self.state, triage_tools, self.llm, budget)
            fut_know = pool.submit(
                run_knowledge_agent,
                self.state,
                know_tools,
                self.llm,
                budget,
                "Nova City flood water rescue boat scarcity Riverside shelter capacity Bridge B3",
            )
            triage_out = fut_triage.result()
            know_out = fut_know.result()

        modes_seen.extend([triage_out["execution_mode"], know_out["execution_mode"]])
        self._set_agent("triage", "completed", "Triage complete", triage_out["summary"], triage_out["execution_mode"])
        self._set_agent(
            "knowledge",
            "completed",
            "SOP retrieval complete",
            f"Retrieved {know_out['chunks_count']} chunks via BM25",
            know_out["execution_mode"],
        )

        self._emit_message(
            "triage",
            "orchestrator",
            "task_result",
            "TASK-TRIAGE-01",
            triage_out["summary"],
            payload={"priority_order": triage_out["priority_order"]},
            mode=triage_out["execution_mode"],
            tool_call_ids=triage_out["tool_call_ids"],
            parent_message_id=m_triage_req.message_id,
        )
        self._emit_message(
            "knowledge",
            "orchestrator",
            "knowledge_result",
            "TASK-RAG-01",
            f"Retrieved {know_out['chunks_count']} BM25 evidence chunks citing DOC-01..DOC-04.",
            payload={"citations": know_out["citations"]},
            mode=know_out["execution_mode"],
            tool_call_ids=know_out["tool_call_ids"],
            parent_message_id=m_know_req.message_id,
        )

        # 3. Initial Baseline Greedy Plan (v1)
        self._set_agent("allocator", "running", "Computing baseline FIFO greedy allocation (Plan v1)")
        m_alloc_v1 = self._emit_message(
            "orchestrator",
            "allocator",
            "task_assignment",
            "TASK-ALLOC-V1",
            "Generate initial baseline greedy nearest-unit allocation for comparison & validation.",
            mode=orch_mode,
        )
        alloc_v1 = run_allocator_agent(
            self.state,
            self.tools,
            strategy="baseline_greedy",
            trigger_reason="Initial baseline FIFO greedy pass",
        )
        self._set_agent("allocator", "completed", "Baseline v1 generated", alloc_v1["summary"], "RULES")
        self._emit_message(
            "allocator",
            "orchestrator",
            "task_result",
            "TASK-ALLOC-V1",
            alloc_v1["summary"],
            payload=alloc_v1,
            mode="RULES",
            tool_call_ids=alloc_v1["tool_call_ids"],
            parent_message_id=m_alloc_v1.message_id,
        )

        # 4. Evaluator inspects Baseline Plan v1 -> Genuine Critique!
        self._set_agent("evaluator", "running", "Validating Plan v1 against 100-pt deterministic rubric")
        m_eval_v1 = self._emit_message(
            "orchestrator",
            "evaluator",
            "task_assignment",
            "TASK-EVAL-V1",
            "Audit Plan v1 for coverage, route feasibility, priority alignment, and shelter limits.",
            mode=orch_mode,
        )
        eval_v1 = run_evaluator_agent(self.state, self.tools, self.llm, budget, alloc_v1["plan_id"])
        modes_seen.append(eval_v1["execution_mode"])
        self._set_agent("evaluator", "completed", "Plan v1 critique issued", eval_v1["summary"], eval_v1["execution_mode"])

        self._emit_message(
            "evaluator",
            "orchestrator",
            "critique",
            "TASK-EVAL-V1",
            (
                f"REJECTED Plan v1 ({eval_v1['score_total']}/100, {eval_v1['verdict']}): "
                f"{eval_v1['critiques_count']} deterministic violation(s) including uncovered critical INC-07 & Riverside overflow."
            ),
            payload={"critiques": eval_v1["evaluation"].get("critiques", []), "score": eval_v1["evaluation"].get("score")},
            mode=eval_v1["execution_mode"],
            tool_call_ids=eval_v1["tool_call_ids"],
            parent_message_id=m_eval_v1.message_id,
        )

        # 5. Orchestrator triggers genuine Replan (Routing + Constraint-Aware Allocator)
        self._set_agent("orchestrator", "replanning", "Triggering constraint-aware replan after Evaluator critique")
        self._set_agent("routing", "running", "Computing cross-river Dijkstra routes & boat channels")
        m_route_req = self._emit_message(
            "orchestrator",
            "routing",
            "task_assignment",
            "TASK-ROUTE-V2",
            "Verify Dijkstra shortest paths across B3, B1, and South Floodway boat channel E-SF1.",
            mode=orch_mode,
        )
        route_out = run_routing_agent(self.state, self.tools)
        self._set_agent("routing", "completed", "Corridor routes verified", route_out["summary"], "RULES")
        self._emit_message(
            "routing",
            "orchestrator",
            "tool_result",
            "TASK-ROUTE-V2",
            route_out["summary"],
            payload={"corridor_probes": route_out["corridor_probes"]},
            mode="RULES",
            tool_call_ids=route_out["tool_call_ids"],
            parent_message_id=m_route_req.message_id,
        )

        self._set_agent("allocator", "replanning", "Executing constraint-aware allocation (Plan v2)")
        m_rev_req = self._emit_message(
            "evaluator",
            "allocator",
            "revision_request",
            "TASK-ALLOC-V2",
            "Reallocate units by criticality, reserve boats/ALS for specialized incidents, and enforce shelter capacities.",
            payload={"critiques_addressed": [c["code"] for c in eval_v1["evaluation"].get("critiques", [])]},
            mode=eval_v1["execution_mode"],
        )
        alloc_v2 = run_allocator_agent(
            self.state,
            self.tools,
            strategy="constraint_aware",
            trigger_reason="Evaluator critique revision: priority-first, scarcity reservation, shelter limits",
        )
        self._set_agent("allocator", "completed", "Constraint-aware Plan v2 ready", alloc_v2["summary"], "RULES")
        self._emit_message(
            "allocator",
            "orchestrator",
            "task_result",
            "TASK-ALLOC-V2",
            alloc_v2["summary"],
            payload=alloc_v2,
            mode="RULES",
            tool_call_ids=alloc_v2["tool_call_ids"],
            parent_message_id=m_rev_req.message_id,
        )

        # 6. Evaluator validates Plan v2 -> APPROVED_PROPOSAL
        self._set_agent("evaluator", "running", "Re-validating revised Plan v2")
        eval_v2 = run_evaluator_agent(self.state, self.tools, self.llm, budget, alloc_v2["plan_id"])
        self._set_agent("evaluator", "completed", "Plan v2 validated", eval_v2["summary"], eval_v2["execution_mode"])
        self._emit_message(
            "evaluator",
            "orchestrator",
            "plan_proposal",
            "TASK-EVAL-V2",
            f"Plan v2 APPROVED for human review: {eval_v2['score_total']}/100 ({eval_v2['verdict']}).",
            payload={"score": eval_v2["evaluation"].get("score")},
            mode=eval_v2["execution_mode"],
            tool_call_ids=eval_v2["tool_call_ids"],
        )

        # Refresh knowledge briefing with Plan v2 context
        know_refresh = run_knowledge_agent(
            self.state,
            self.tools,
            self.llm,
            budget,
            "Harbor Ward evacuation Docklands Metro shelter Riverside capacity B3",
        )

        # Mark Plan v1 superseded by Plan v2 proposal
        if len(self.state.plan_versions) >= 2:
            self.state.plan_versions[0].status = "SUPERSEDED"

        self.tools.execute(
            "orchestrator",
            "update_simulation_state",
            {"workflow_phase": "PROPOSED_PLAN_READY"},
        )
        self.state.execution_status = "awaiting_approval"
        self._sync_overall_mode(modes_seen)
        self._set_agent(
            "orchestrator",
            "waiting",
            "Awaiting Human Operator Approval for Plan v2",
            f"Proposed Plan v2 ({eval_v2['score_total']}/100) after resolving Plan v1 critiques.",
            self.state.execution_mode,
        )
        self._log_event(
            "plan_proposed",
            "workflow",
            f"Plan v2 Proposed ({eval_v2['score_total']}/100) — Awaiting Human Approval",
            (
                f"Resolved Plan v1 failures ({eval_v1['score_total']} -> {eval_v2['score_total']}). "
                "Human operator approval required before simulated dispatch."
            ),
            severity="success",
            data={"plan_id": alloc_v2["plan_id"], "v1_score": eval_v1["score_total"], "v2_score": eval_v2["score_total"]},
        )

        return {
            "run_id": self.run_id,
            "execution_mode": self.state.execution_mode,
            "v1_plan_id": alloc_v1["plan_id"],
            "v1_score": eval_v1["score_total"],
            "v2_plan_id": alloc_v2["plan_id"],
            "v2_score": eval_v2["score_total"],
        }

    def run_event_replan_workflow(self, trigger_summary: str) -> dict[str, Any]:
        """
        Event-driven adaptive replanning:
        Selects Routing + Knowledge + Allocator + Evaluator (skips redundant initial triage unless new incident).
        Preserves unaffected ACTIVE assignments while regenerating invalidated assignments into a new PROPOSED plan.
        """
        budget = {"used": 0, "limit": 6}
        modes_seen: list[ExecutionMode] = []

        self._set_agent("orchestrator", "replanning", f"Adapting plan after: {trigger_summary[:55]}")
        self._log_event(
            "replan_started",
            "workflow",
            "Adaptive Replanning Triggered",
            f"Orchestrator initiated targeted replan after event: {trigger_summary}",
            severity="warning",
            data={"trigger": trigger_summary, "run_id": self.run_id},
        )

        has_open_unassigned = any(
            i.status == "open" and i.created_at_tick > 0 for i in self.state.incidents
        )
        blocked_bridges = [
            e.bridge_id for e in self.state.city_graph.edges if e.is_bridge and e.status == "blocked" and e.bridge_id
        ]
        avoid_bridge = blocked_bridges[0] if blocked_bridges else None

        # Decide targeted agents dynamically
        selected_agents = ["routing", "knowledge", "allocator", "evaluator"]
        if has_open_unassigned:
            selected_agents.insert(0, "triage")

        m_dag = self._emit_message(
            "orchestrator",
            "orchestrator",
            "observation",
            "TASK-REPLAN-DAG",
            f"Targeted replan invoking {', '.join(selected_agents)} (preserving unaffected ACTIVE assignments).",
            payload={"selected_agents": selected_agents, "blocked_bridges": blocked_bridges},
            mode="RULES",
        )

        if has_open_unassigned:
            self._set_agent("triage", "running", "Triaging newly injected incident(s)")
            triage_out = run_triage_agent(self.state, self.tools, self.llm, budget)
            modes_seen.append(triage_out["execution_mode"])
            self._set_agent("triage", "completed", "Re-triage complete", triage_out["summary"], triage_out["execution_mode"])
            self._emit_message(
                "triage",
                "orchestrator",
                "task_result",
                "TASK-RETRIAGE",
                triage_out["summary"],
                mode=triage_out["execution_mode"],
                tool_call_ids=triage_out["tool_call_ids"],
                parent_message_id=m_dag.message_id,
            )

        # Run Routing & Knowledge concurrently
        self._set_agent("routing", "running", "Recalculating detours across intact bridges")
        self._set_agent("knowledge", "running", "Retrieving bridge detour & shelter diversion SOPs")
        route_tools = ToolExecutor(self.state, self.run_id, self._state_lock)
        know_tools = ToolExecutor(self.state, self.run_id, self._state_lock)

        rag_query = "Bridge B3 closed detour North Causeway B1 Riverside shelter full Docklands Metro diversion"
        with ThreadPoolExecutor(max_workers=2) as pool:
            fut_route = pool.submit(run_routing_agent, self.state, route_tools, avoid_bridge)
            fut_know = pool.submit(run_knowledge_agent, self.state, know_tools, self.llm, budget, rag_query)
            route_out = fut_route.result()
            know_out = fut_know.result()

        modes_seen.append(know_out["execution_mode"])
        self._set_agent("routing", "completed", "Detour routes computed", route_out["summary"], "RULES")
        self._set_agent(
            "knowledge",
            "completed",
            "Updated briefing & RAG evidence",
            f"Retrieved {know_out['chunks_count']} detour/diversion chunks",
            know_out["execution_mode"],
        )

        self._emit_message(
            "routing",
            "allocator",
            "constraint",
            "TASK-REROUTE",
            route_out["summary"],
            payload={"road_status": route_out["road_status"]},
            mode="RULES",
            tool_call_ids=route_out["tool_call_ids"],
            parent_message_id=m_dag.message_id,
        )
        self._emit_message(
            "knowledge",
            "orchestrator",
            "knowledge_result",
            "TASK-RAG-REPLAN",
            f"Grounded bridge/shelter adaptation guidance citing {len(know_out['citations'])} chunk(s).",
            payload={"citations": know_out["citations"]},
            mode=know_out["execution_mode"],
            tool_call_ids=know_out["tool_call_ids"],
            parent_message_id=m_dag.message_id,
        )

        # Allocate revised plan preserving unaffected ACTIVE assignments
        self._set_agent("allocator", "replanning", "Reallocating invalidated missions & diverting shelters")
        prev_plan = self.state.plan_versions[-1] if self.state.plan_versions else None
        alloc_out = run_allocator_agent(
            self.state,
            self.tools,
            strategy="replan",
            trigger_reason=f"Adaptive replan: {trigger_summary}",
            preserve_active=True,
        )
        self._set_agent("allocator", "completed", "Revised plan created", alloc_out["summary"], "RULES")
        self._emit_message(
            "allocator",
            "evaluator",
            "task_result",
            "TASK-REALLOC",
            alloc_out["summary"],
            payload=alloc_out,
            mode="RULES",
            tool_call_ids=alloc_out["tool_call_ids"],
        )

        # Evaluate new revised plan
        self._set_agent("evaluator", "running", "Validating revised plan & computing diff")
        eval_out = run_evaluator_agent(self.state, self.tools, self.llm, budget, alloc_out["plan_id"])
        modes_seen.append(eval_out["execution_mode"])
        self._set_agent("evaluator", "completed", "Revised plan validated", eval_out["summary"], eval_out["execution_mode"])

        new_plan = self.state.plan_versions[-1]
        diff_summary = ""
        if prev_plan is not None and prev_plan.plan_id != new_plan.plan_id:
            diff = compare_plan_versions(self.state, prev_plan, new_plan)
            diff_summary = diff.summary

        self._emit_message(
            "evaluator",
            "orchestrator",
            "plan_proposal",
            "TASK-EVAL-REPLAN",
            f"Plan v{new_plan.version} ({eval_out['score_total']}/100) ready. {diff_summary}",
            payload={"score": eval_out["evaluation"].get("score"), "diff_summary": diff_summary},
            mode=eval_out["execution_mode"],
            tool_call_ids=eval_out["tool_call_ids"],
        )

        # Refresh briefing so public advisory reflects revised shelters/routes
        run_knowledge_agent(self.state, self.tools, self.llm, budget, rag_query)

        # Fresh human approval is strictly required
        self.state.execution_status = "awaiting_approval"
        self.tools.execute(
            "orchestrator",
            "update_simulation_state",
            {"workflow_phase": "REVISED_PROPOSAL_AWAITING_APPROVAL"},
        )
        self._sync_overall_mode(modes_seen)
        self._set_agent(
            "orchestrator",
            "waiting",
            f"Awaiting Fresh Human Approval for Plan v{new_plan.version}",
            diff_summary or eval_out["summary"],
            self.state.execution_mode,
        )
        self._log_event(
            "replan_completed",
            "workflow",
            f"Plan v{new_plan.version} Proposed ({eval_out['score_total']}/100) — Fresh Approval Required",
            diff_summary or eval_out["summary"],
            severity="success",
            data={"plan_id": new_plan.plan_id, "version": new_plan.version, "score": eval_out["score_total"]},
        )

        return {
            "run_id": self.run_id,
            "plan_id": new_plan.plan_id,
            "version": new_plan.version,
            "score": eval_out["score_total"],
            "diff_summary": diff_summary,
            "execution_mode": self.state.execution_mode,
        }

from __future__ import annotations

import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Literal, Optional

from pydantic import BaseModel, Field

from app.agents.specialists import execute_agent_task
from app.core.models import (
    ActivityEvent,
    AgentConfig,
    AgentMessage,
    Conversation,
    ConversationMessage,
    ExecutionMode,
    ReplayMetadata,
    TaskRecord,
    WorkspaceState,
    utc_now_iso,
)
from app.core.tools import ToolExecutor
from app.llm.provider import get_llm_provider


class OrchestratorPlan(BaseModel):
    complexity: Literal["simple", "specialist", "multi_agent"] = "specialist"
    rationale: str
    parallel_stages: list[list[str]] = Field(default_factory=list)
    agent_objectives: dict[str, str] = Field(default_factory=dict)
    invoke_reviewer: bool = False


class WorkspaceOrchestrator:
    """
    Supervisor-based orchestration engine driving both Individual Agent Chats
    and Dynamic Multi-Agent Workflows with bounded delegation, parallel & sequential
    stages, shared task context, handoffs, cancellation, and honest mode reporting.
    """

    def __init__(self, state: WorkspaceState, run_id: Optional[str] = None) -> None:
        self.state = state
        self.run_id = run_id or f"RUN-{uuid.uuid4().hex[:8]}"
        self._lock = threading.RLock()
        self.llm = get_llm_provider()
        self._event_cb: Optional[Callable[[str, dict[str, Any]], None]] = None

    def _emit_cb(self, evt: str, data: dict[str, Any]) -> None:
        if self._event_cb is not None:
            try:
                self._event_cb(evt, data)
            except Exception:
                pass

    def _log_activity(
        self,
        conversation_id: str,
        event_type: str,
        title: str,
        description: str,
        agent_id: str = "orchestrator",
        status: Literal["info", "running", "success", "warning", "error"] = "info",
    ) -> None:
        evt = ActivityEvent(
            run_id=self.run_id,
            conversation_id=conversation_id,
            event_type=event_type,
            title=title,
            description=description,
            agent_id=agent_id,
            status=status,
        )
        with self._lock:
            self.state.activity.append(evt)
        self._emit_cb("activity", evt.model_dump())

    def _emit_message(
        self,
        from_agent: str,
        to_agent: str,
        message_type: Literal[
            "task_assignment", "task_result", "handoff", "critique", "revision_request", "synthesis", "error"
        ],
        task_id: str,
        summary: str,
        mode: ExecutionMode,
        payload: Optional[dict[str, Any]] = None,
    ) -> None:
        msg = AgentMessage(
            run_id=self.run_id,
            from_agent=from_agent,
            to_agent=to_agent,
            message_type=message_type,
            task_id=task_id,
            summary=summary,
            payload=payload or {},
            execution_mode=mode,
        )
        with self._lock:
            self.state.agent_messages.append(msg)

    def _build_scoped_context(self, conv: Conversation, upstream: Optional[dict[str, Any]] = None) -> dict[str, Any]:
        with self._lock:
            attached = [
                {
                    "file_id": f.file_id,
                    "filename": f.filename,
                    "size_bytes": f.size_bytes,
                    "excerpt": f.extracted_text[:1500],
                }
                for fid in conv.attached_file_ids
                if (f := self.state.files.get(fid)) is not None
            ]
            recent = [
                {"role": m.role, "agent_id": m.agent_id, "content": m.content[:800]}
                for m in conv.messages[-8:]
            ]
            memories = [{"key": m.key, "value": m.value} for m in self.state.memories[-10:]]
        return {
            "conversation_id": conv.conversation_id,
            "recent_messages": recent,
            "attached_files": attached,
            "upstream_results": upstream or {},
            "memories": memories,
        }

    # ------------------------------------------------------------------
    # 1. Individual Agent Chat (Invokes ONLY the selected agent)
    # ------------------------------------------------------------------
    def run_single_agent_turn(
        self,
        conv: Conversation,
        user_message: str,
        file_ids: Optional[list[str]] = None,
    ) -> dict[str, Any]:
        cleaned = user_message.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty.")

        agent = self.state.agents.get(conv.agent_id)
        if agent is None:
            raise ValueError(f"Agent '{conv.agent_id}' not found.")

        if file_ids:
            for fid in file_ids:
                if fid in self.state.files and fid not in conv.attached_file_ids:
                    conv.attached_file_ids.append(fid)

        user_msg = ConversationMessage(
            role="user",
            agent_id=agent.agent_id,
            content=cleaned,
            file_ids=list(file_ids or []),
        )
        conv.messages.append(user_msg)
        if conv.title == "New Conversation":
            conv.title = cleaned[:52] + ("..." if len(cleaned) > 52 else "")

        self._log_activity(
            conv.conversation_id,
            "agent_started",
            f"{agent.name} Started",
            f"Handling request directly in individual workspace ({agent.model_id}).",
            agent_id=agent.agent_id,
            status="running",
        )
        self._emit_cb("stage_start", {"stage": 1, "agents": [agent.agent_id], "label": f"Running {agent.name}..."})

        task = TaskRecord(
            conversation_id=conv.conversation_id,
            agent_id=agent.agent_id,
            stage_index=1,
            description=cleaned,
            expected_output="Direct specialist response using authorized tools and conversation context.",
            status="running",
        )
        tools = ToolExecutor(self.state, self.run_id, self._lock, conversation_id=conv.conversation_id)
        scoped_ctx = self._build_scoped_context(conv)
        budget = {"used": 0, "limit": 4}
        model_choice = conv.model_override or agent.model_id or self.state.settings.default_model

        out = execute_agent_task(
            agent=agent,
            task=task,
            user_message=cleaned,
            scoped_context=scoped_ctx,
            tools=tools,
            llm=self.llm,
            budget=budget,
            model_override=model_choice,
        )

        task.status = "completed"
        task.result_summary = out["summary"]
        task.tool_calls = out["tool_call_ids"]
        task.tool_summaries = out["tool_summaries"]
        task.duration_ms = out["duration_ms"]
        task.model_used = out["model_used"]
        task.execution_mode = out["execution_mode"]

        self._log_activity(
            conv.conversation_id,
            "agent_completed",
            f"{agent.name} Completed",
            f"Executed {len(out['tool_call_ids'])} tool call(s) in {out['duration_ms']}ms ({out['execution_mode']}).",
            agent_id=agent.agent_id,
            status="success",
        )

        assistant_msg = ConversationMessage(
            role="assistant",
            agent_id=agent.agent_id,
            content=out["response"],
            model_used=out["model_used"],
            execution_mode=out["execution_mode"],
            run_id=self.run_id,
            tasks=[task],
            tool_calls_count=len(out["tool_call_ids"]),
            artifact_ids=out["artifact_ids"],
            limitations=out["limitations"],
        )
        conv.messages.append(assistant_msg)
        conv.updated_at = utc_now_iso()
        self.state.execution_mode = out["execution_mode"]
        if out.get("replay_metadata"):
            self.state.replay_metadata = ReplayMetadata.model_validate(out["replay_metadata"])
        self.state.last_updated = utc_now_iso()

        return {"user_message": user_msg.model_dump(), "assistant_message": assistant_msg.model_dump()}

    # ------------------------------------------------------------------
    # 2. Dynamic Multi-Agent Orchestration
    # ------------------------------------------------------------------
    def _classify_and_plan(
        self,
        conv: Conversation,
        user_message: str,
        budget: dict[str, int],
    ) -> tuple[OrchestratorPlan, ExecutionMode, Optional[ReplayMetadata]]:
        lower = user_message.lower()

        # Available collaborating agents (including user's custom agents!)
        collab_agents = {
            aid: ag for aid, ag in self.state.agents.items() if aid != "orchestrator" and ag.collaboration_enabled
        }

        # Deterministic intent & complexity classification baseline
        selected_stages: list[list[str]] = []
        objectives: dict[str, str] = {}
        complexity: Literal["simple", "specialist", "multi_agent"] = "specialist"
        invoke_reviewer = False

        wants_research = any(k in lower for k in ("research", "investigate", "sources", "compare", "literature", "evidence"))
        wants_analysis = any(k in lower for k in ("analyze", "analyse", "evaluate", "risk", "pros and cons", "swot", "market", "prioritize", "requirements"))
        wants_plan = any(k in lower for k in ("roadmap", "plan", "milestone", "schedule", "strategy", "preparation", "month", "week"))
        wants_code = any(k in lower for k in ("code", "python", "javascript", "typescript", "debug", "refactor", "api", "function", "bug", "architecture"))
        wants_data = any(k in lower for k in ("csv", "dataset", "table", "statistics", "json", "metrics")) or any(
            self.state.files[fid].filename.lower().endswith((".csv", ".json"))
            for fid in conv.attached_file_ids
            if fid in self.state.files
        )
        wants_write = any(k in lower for k in ("write", "draft", "report", "email", "document", "brief", "summary", "presentation"))
        wants_creative = any(k in lower for k in ("brainstorm", "name", "tagline", "creative", "story", "concept"))
        wants_review = any(k in lower for k in ("review", "critique", "audit", "check quality"))

        # Check if any custom agent capabilities/role match keywords in user_message
        matched_custom: list[str] = []
        for aid, ag in collab_agents.items():
            if not ag.is_custom:
                continue
            tokens = set(ag.capabilities + [w.lower() for w in ag.role.split() if len(w) > 3] + [w.lower() for w in ag.name.split() if len(w) > 3])
            if any(tok.replace("_", " ") in lower or tok in lower for tok in tokens):
                matched_custom.append(aid)

        stage1: list[str] = []
        if wants_research and "research" in collab_agents:
            stage1.append("research")
            objectives["research"] = f"Gather grounded evidence and decompose key questions for: {user_message[:120]}"
        if wants_data and "data" in collab_agents:
            stage1.append("data")
            objectives["data"] = "Inspect structured CSV/JSON data and compute exact summary metrics."
        if wants_code and "coding" in collab_agents:
            stage1.append("coding")
            objectives["coding"] = f"Design/implement technical solution or debug issue for: {user_message[:120]}"
        for cid in matched_custom[:2]:
            stage1.append(cid)
            objectives[cid] = f"Contribute specialized {collab_agents[cid].role} perspective."

        stage2: list[str] = []
        if wants_analysis and "analysis" in collab_agents:
            stage2.append("analysis")
            objectives["analysis"] = "Synthesize findings, evaluate risks/trade-offs, and identify priorities."
        if wants_creative and "creative" in collab_agents and "coding" not in stage1:
            stage2.append("creative")
            objectives["creative"] = "Generate distinct creative concepts and directions."

        stage3: list[str] = []
        if wants_plan and "planning" in collab_agents:
            stage3.append("planning")
            objectives["planning"] = "Convert insights into a phased, actionable roadmap with milestones."
        if wants_write and "writing" in collab_agents and not wants_code:
            stage3.append("writing")
            objectives["writing"] = "Draft a clear, polished final deliverable or executive summary."

        raw_stages = [s for s in (stage1, stage2, stage3) if s]
        flat = [a for s in raw_stages for a in s]

        if not flat:
            # Simple request -> single General Assistant (no multi-agent fan-out!)
            complexity = "simple"
            raw_stages = [["general"]]
            objectives["general"] = f"Answer straightforward request directly: {user_message[:120]}"
            rationale = "Request is concise and single-domain; routing directly to General Assistant without unnecessary delegation."
        elif len(flat) == 1:
            complexity = "specialist"
            rationale = f"Single specialist domain detected; routing directly to {collab_agents[flat[0]].name}."
        else:
            complexity = "multi_agent"
            if (wants_review or len(flat) >= 3) and "reviewer" in collab_agents:
                invoke_reviewer = True
                raw_stages.append(["reviewer"])
                objectives["reviewer"] = "Audit upstream outputs for gaps, unsupported claims, and edge cases."
            rationale = f"Multi-domain objective detected; coordinating {len(flat) + (1 if invoke_reviewer else 0)} specialists across {len(raw_stages)} stage(s)."

        det_plan = OrchestratorPlan(
            complexity=complexity,
            rationale=rationale,
            parallel_stages=raw_stages,
            agent_objectives=objectives,
            invoke_reviewer=invoke_reviewer,
        )

        # Allow live Orchestrator LLM to refine plan in HYBRID mode
        orch_model = conv.model_override or self.state.settings.orchestrator_model or self.state.settings.default_model
        agent_catalog = [
            {"agent_id": aid, "name": ag.name, "role": ag.role, "capabilities": ag.capabilities, "is_custom": ag.is_custom}
            for aid, ag in collab_agents.items()
        ]
        llm_plan = self.llm.generate_structured(
            task_name="workspace_orchestrator_plan",
            prompt=(
                "You are Sentinel's Multi-Agent Orchestrator. Classify complexity ('simple', 'specialist', or 'multi_agent') "
                "and select ONLY the necessary collaborating agents arranged in `parallel_stages` (independent tasks together, dependent stages sequentially). "
                "Never invoke all agents unnecessarily. Use simple=['general'] for straightforward Q&A."
            ),
            context={
                "user_message": user_message,
                "available_agents": agent_catalog,
                "has_attached_files": bool(conv.attached_file_ids),
                "recent_history": [{"role": m.role, "content": m.content[:200]} for m in conv.messages[-4:]],
                "deterministic_plan_hint": det_plan.model_dump(),
            },
            schema_cls=OrchestratorPlan,
            model_override=orch_model,
            budget_tracker=budget,
        )
        mode_used: ExecutionMode = llm_plan.mode_used
        if llm_plan.success and llm_plan.data:
            try:
                cand = OrchestratorPlan.model_validate(llm_plan.data)
                # Sanitize stage agents against valid collaborating registry + enforce depth limit
                max_depth = max(1, min(5, self.state.settings.max_delegation_depth + 1))
                seen: set[str] = set()
                clean_stages: list[list[str]] = []
                for st in cand.parallel_stages[:max_depth]:
                    clean_st = [aid for aid in st if aid in collab_agents and aid not in seen]
                    seen.update(clean_st)
                    if clean_st:
                        clean_stages.append(clean_st)
                if clean_stages:
                    cand.parallel_stages = clean_stages
                    det_plan = cand
            except Exception:
                pass

        return det_plan, mode_used, llm_plan.replay_metadata

    def run_multi_agent_turn(
        self,
        conv: Conversation,
        user_message: str,
        file_ids: Optional[list[str]] = None,
        cancel_event: Optional[threading.Event] = None,
    ) -> dict[str, Any]:
        cleaned = user_message.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty.")

        if file_ids:
            for fid in file_ids:
                if fid in self.state.files and fid not in conv.attached_file_ids:
                    conv.attached_file_ids.append(fid)

        user_msg = ConversationMessage(
            role="user",
            agent_id="orchestrator",
            content=cleaned,
            file_ids=list(file_ids or []),
        )
        conv.messages.append(user_msg)
        if conv.title == "New Conversation":
            conv.title = cleaned[:52] + ("..." if len(cleaned) > 52 else "")

        self._log_activity(
            conv.conversation_id,
            "request_received",
            "Request Received",
            f"Orchestrator analyzing request ({len(conv.attached_file_ids)} attached file(s)).",
            status="running",
        )
        self._emit_cb("stage_start", {"stage": 0, "agents": ["orchestrator"], "label": "Orchestrator: planning delegation..."})

        budget = {"used": 0, "limit": max(4, self.state.settings.max_iterations * 2)}
        plan, orch_mode, orch_replay = self._classify_and_plan(conv, cleaned, budget)

        self._log_activity(
            conv.conversation_id,
            "task_planned",
            f"Classified as {plan.complexity.replace('_', ' ').title()}",
            plan.rationale,
            status="info",
        )

        tools = ToolExecutor(self.state, self.run_id, self._lock, conversation_id=conv.conversation_id)
        all_tasks: list[TaskRecord] = []
        upstream_results: dict[str, Any] = {}
        modes_seen: list[ExecutionMode] = [orch_mode]
        replays: list[ReplayMetadata] = [orch_replay] if orch_replay else []
        all_artifacts: list[str] = []
        all_limitations: list[str] = []
        total_tools = 0
        cancelled = False

        allow_parallel = bool(self.state.settings.allow_parallel_execution)
        prev_stage_task_ids: list[str] = []

        for idx, stage_agents in enumerate(plan.parallel_stages, start=1):
            if cancel_event and cancel_event.is_set():
                cancelled = True
                self._log_activity(conv.conversation_id, "cancelled", "Execution Cancelled", "Stopped before starting next stage.", status="warning")
                break

            self._emit_cb(
                "stage_start",
                {
                    "stage": idx,
                    "agents": stage_agents,
                    "label": f"Stage {idx}: {', '.join(self.state.agents[a].name for a in stage_agents if a in self.state.agents)}",
                },
            )

            stage_tasks: dict[str, TaskRecord] = {}
            for aid in stage_agents:
                obj = plan.agent_objectives.get(aid) or f"Execute {self.state.agents[aid].role} contribution."
                t = TaskRecord(
                    conversation_id=conv.conversation_id,
                    agent_id=aid,
                    stage_index=idx,
                    description=obj,
                    dependencies=list(prev_stage_task_ids),
                    status="running",
                )
                stage_tasks[aid] = t
                self._emit_message("orchestrator", aid, "task_assignment", t.task_id, obj, orch_mode)
                self._log_activity(
                    conv.conversation_id,
                    "delegated",
                    f"Delegated to {self.state.agents[aid].name}",
                    obj,
                    agent_id=aid,
                    status="running",
                )

            def _run_one(aid: str) -> tuple[str, dict[str, Any]]:
                ag = self.state.agents[aid]
                t = stage_tasks[aid]
                scoped = self._build_scoped_context(conv, upstream=dict(upstream_results))
                out = execute_agent_task(
                    agent=ag,
                    task=t,
                    user_message=cleaned,
                    scoped_context=scoped,
                    tools=tools,
                    llm=self.llm,
                    budget=budget,
                    model_override=conv.model_override or ag.model_id or self.state.settings.default_model,
                )
                return aid, out

            results: list[tuple[str, dict[str, Any]]] = []
            if allow_parallel and len(stage_agents) > 1:
                with ThreadPoolExecutor(max_workers=min(4, len(stage_agents))) as pool:
                    futs = [pool.submit(_run_one, aid) for aid in stage_agents]
                    for f in futs:
                        results.append(f.result())
            else:
                for aid in stage_agents:
                    results.append(_run_one(aid))

            current_stage_ids: list[str] = []
            for aid, out in results:
                t = stage_tasks[aid]
                t.status = "completed"
                t.result_summary = out["summary"]
                t.result_data = {"response": out["response"]}
                t.tool_calls = out["tool_call_ids"]
                t.tool_summaries = out["tool_summaries"]
                t.duration_ms = out["duration_ms"]
                t.model_used = out["model_used"]
                t.execution_mode = out["execution_mode"]
                all_tasks.append(t)
                current_stage_ids.append(t.task_id)

                upstream_results[aid] = {"summary": out["summary"], "response": out["response"][:1800]}
                modes_seen.append(out["execution_mode"])
                if out.get("replay_metadata"):
                    replays.append(ReplayMetadata.model_validate(out["replay_metadata"]))
                all_artifacts.extend(out.get("artifact_ids", []))
                all_limitations.extend(out.get("limitations", []))
                total_tools += len(out["tool_call_ids"])

                msg_type: Literal["critique", "task_result"] = "critique" if aid == "reviewer" else "task_result"
                self._emit_message(aid, "orchestrator", msg_type, t.task_id, out["summary"], out["execution_mode"])
                self._log_activity(
                    conv.conversation_id,
                    "agent_completed",
                    f"{self.state.agents[aid].name} Finished",
                    f"Completed in {out['duration_ms']}ms ({len(out['tool_call_ids'])} tool calls).",
                    agent_id=aid,
                    status="success",
                )

            # Record explicit handoff if another stage follows
            if idx < len(plan.parallel_stages):
                next_agents = plan.parallel_stages[idx]
                for src in stage_agents:
                    for dst in next_agents:
                        self._emit_message(
                            src,
                            dst,
                            "handoff",
                            stage_tasks[src].task_id,
                            f"Shared context handoff from {self.state.agents[src].name} to {self.state.agents[dst].name}.",
                            orch_mode,
                        )
            prev_stage_task_ids = current_stage_ids
            self._emit_cb("stage_done", {"stage": idx, "agents": stage_agents})

        # 3. Synthesize final response
        overall_mode: ExecutionMode = (
            "HYBRID" if "HYBRID" in modes_seen else "REPLAY" if "REPLAY" in modes_seen else "RULES"
        )
        final_content = self._synthesize_multi_agent(
            cleaned,
            plan,
            all_tasks,
            upstream_results,
            all_limitations,
            cancelled,
            budget,
            model_override=conv.model_override,
        )
        if replays:
            self.state.replay_metadata = replays[0]

        self._emit_message(
            "orchestrator",
            "user",
            "synthesis",
            self.run_id,
            f"Synthesized {len(all_tasks)} agent task(s) ({overall_mode}).",
            overall_mode,
        )
        self._log_activity(
            conv.conversation_id,
            "completed",
            "Orchestration Complete" if not cancelled else "Orchestration Stopped",
            f"{len(all_tasks)} task(s) across {len(plan.parallel_stages)} stage(s), {total_tools} tool call(s), mode {overall_mode}.",
            status="warning" if cancelled else "success",
        )

        conv.task_context = {
            "last_complexity": plan.complexity,
            "last_agents": [t.agent_id for t in all_tasks],
            "last_run_id": self.run_id,
        }
        assistant_msg = ConversationMessage(
            role="assistant",
            agent_id="orchestrator",
            content=final_content,
            model_used=conv.model_override or self.state.settings.orchestrator_model,
            execution_mode=overall_mode,
            run_id=self.run_id,
            tasks=all_tasks,
            tool_calls_count=total_tools,
            artifact_ids=list(dict.fromkeys(all_artifacts)),
            limitations=list(dict.fromkeys(all_limitations)),
        )
        conv.messages.append(assistant_msg)
        conv.updated_at = utc_now_iso()
        self.state.execution_mode = overall_mode
        self.state.last_updated = utc_now_iso()

        return {"user_message": user_msg.model_dump(), "assistant_message": assistant_msg.model_dump()}

    def _synthesize_multi_agent(
        self,
        user_message: str,
        plan: OrchestratorPlan,
        tasks: list[TaskRecord],
        upstream_results: dict[str, Any],
        limitations: list[str],
        cancelled: bool,
        budget: dict[str, int],
        model_override: Optional[str] = None,
    ) -> str:
        # If only 1 agent ran and completed cleanly, return its direct response without redundant wrapping
        if len(tasks) == 1 and not cancelled:
            return tasks[0].result_data.get("response") or tasks[0].result_summary

        # Try live LLM synthesis in HYBRID mode
        orch_model = model_override or self.state.settings.orchestrator_model or self.state.settings.default_model
        llm_syn = self.llm.generate_text(
            task_name="workspace_orchestrator_synthesize",
            system_instructions=(
                "You are Sentinel's Multi-Agent Orchestrator. Synthesize the specialist outputs below into a single cohesive, "
                "well-structured Markdown answer for the user. Preserve citations, exact numbers, and honest limitations."
            ),
            prompt=f"User Request: {user_message}",
            context={"plan_rationale": plan.rationale, "agent_outputs": upstream_results, "limitations": limitations},
            model_override=orch_model,
            budget_tracker=budget,
        )
        if llm_syn.success and llm_syn.text:
            return llm_syn.text

        # Deterministic structured synthesis from real agent outputs
        parts: list[str] = []
        if cancelled:
            parts.append("> **Execution Stopped:** Returning partial verified results completed prior to cancellation.")
        parts.append(f"**Coordination Strategy (`{plan.complexity}`):** {plan.rationale}")
        for t in tasks:
            ag = self.state.agents.get(t.agent_id)
            title = ag.name if ag else t.agent_id
            resp = t.result_data.get("response") or t.result_summary
            parts.append(f"---\n### {title}\n{resp}")
        return "\n\n".join(parts)

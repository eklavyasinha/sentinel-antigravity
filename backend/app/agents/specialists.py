from __future__ import annotations

from typing import Any, Optional
from pydantic import BaseModel, Field

from app.core.models import (
    AgentId,
    EvaluationReport,
    ExecutionMode,
    RetrievedChunk,
    SimulationBriefing,
    SimulationState,
)
from app.core.tools import ToolExecutor
from app.llm.provider import LLMProvider


class OrchestratorPlanDecision(BaseModel):
    selected_agents: list[str] = Field(description="Ordered agent ids to invoke.")
    rationale: str = Field(description="Why these agents and task order were chosen.")
    parallel_stages: list[list[str]] = Field(description="Groups of independent agent steps.")


class TriageAssessmentOutput(BaseModel):
    priority_order: list[str] = Field(description="Incident IDs ranked highest priority first.")
    vulnerability_highlights: list[str] = Field(description="Key life-safety and access observations.")
    summary: str = Field(description="Grounded triage summary.")


class KnowledgeSummaryOutput(BaseModel):
    internal_briefing: str
    public_advisory_draft: str
    recommendations: list[str]
    uncertainties: list[str]


class CritiqueSummaryOutput(BaseModel):
    executive_critique: str
    top_risks: list[str]


def run_triage_agent(
    state: SimulationState,
    tools: ToolExecutor,
    llm: LLMProvider,
    budget: dict[str, int],
) -> dict[str, Any]:
    inc_res, t1 = tools.execute("triage", "get_incidents")
    rag_res, t2 = tools.execute(
        "triage",
        "retrieve_knowledge",
        {
            "query": "flood deep water triage ALS trauma senior care priority inversion",
            "top_k": 3,
            "agent_id": "triage",
        },
    )
    incidents = inc_res.get("incidents", [])
    sev_weight = {"critical": 4, "high": 3, "medium": 2, "low": 1}
    ranked = sorted(
        incidents,
        key=lambda i: (-sev_weight.get(i["severity"], 0), -i["priority_score"], i["id"]),
    )
    priority_order = [i["id"] for i in ranked]
    vulnerabilities = [
        f"{i['id']} ({i['severity'].upper()}, {i['node_id']}): {i['vulnerability_note']}"
        for i in ranked[:4]
    ]
    citations = [f"{c['document_id']} ({c['title']})" for c in rag_res.get("chunks", [])]

    mode: ExecutionMode = "RULES"
    summary = (
        f"Prioritized {len(priority_order)} open incidents strictly by life-safety acuity: "
        f"{', '.join(priority_order[:4])} lead queue. Cited {', '.join(citations[:2])}."
    )

    llm_res = llm.generate_structured(
        task_name="incident_triage",
        prompt=(
            "You are Sentinel's Incident Triage Agent. Rank open incidents by severity, urgency, "
            "and vulnerability using ONLY the provided incidents and retrieved simulated reference notes."
        ),
        context={"incidents": incidents, "citations": citations},
        schema_cls=TriageAssessmentOutput,
        budget_tracker=budget,
    )
    if llm_res.success and llm_res.data:
        mode = llm_res.mode_used
        summary = llm_res.data.get("summary", summary)
        vulnerabilities = llm_res.data.get("vulnerability_highlights", vulnerabilities)

    return {
        "priority_order": priority_order,
        "vulnerability_highlights": vulnerabilities,
        "citations": citations,
        "summary": summary,
        "execution_mode": mode,
        "tool_call_ids": [t1.tool_call_id, t2.tool_call_id],
    }


def run_knowledge_agent(
    state: SimulationState,
    tools: ToolExecutor,
    llm: LLMProvider,
    budget: dict[str, int],
    query_text: str,
) -> dict[str, Any]:
    rag_res, t1 = tools.execute(
        "knowledge",
        "retrieve_knowledge",
        {"query": query_text, "top_k": 4, "agent_id": "knowledge"},
    )
    chunks = rag_res.get("chunks", [])
    citations = [
        f"[{c['chunk_id']}] {c['title']} — {c['source']} (score {c['score']})"
        for c in chunks
    ]
    blocked_bridges = [
        e.bridge_id for e in state.city_graph.edges if e.is_bridge and e.status == "blocked"
    ]
    full_shelters = [s.id for s in state.shelters if s.status != "open"]
    open_shelters = [
        f"{s.name} ({s.remaining_capacity} beds open)"
        for s in state.shelters
        if s.status == "open"
    ]

    latest_plan = state.plan_versions[-1] if state.plan_versions else None
    mode: ExecutionMode = "RULES"

    internal_brief = (
        f"[SIMULATED OPS BRIEFING] Nova City scenario at tick {state.tick}: "
        f"{len([i for i in state.incidents if i.status != 'resolved'])} active incident(s). "
        + (
            f"Blocked crossing(s): {', '.join(blocked_bridges)}. "
            if blocked_bridges
            else "River crossings B1 and B3 currently open. "
        )
        + (
            f"Closed/full shelter(s): {', '.join(full_shelters)}. "
            if full_shelters
            else ""
        )
        + (
            f"Current plan v{latest_plan.version} ({latest_plan.strategy}, status {latest_plan.status}) covers "
            f"{len(latest_plan.assignments)} assignment(s)."
            if latest_plan
            else "Awaiting resource allocation."
        )
    )
    advisory = (
        f"[SIMULATED PUBLIC ADVISORY — DO NOT BROADCAST] Residents in Harbor Ward should utilize "
        f"designated open shelters: {', '.join(open_shelters)}. "
        + (
            f"Avoid Bridge {', '.join(blocked_bridges)} due to active flood closure; emergency detours operate via North Causeway Bridge B1."
            if blocked_bridges
            else "Follow local evacuation wardens and await official dispatch updates."
        )
    )
    inference_notes = [
        "Inferred priority separation between swiftwater boat missions (South Quay Marsh) and road-accessible extractions.",
        "Recommended proactive evacuee diversion to Docklands and Metro Civic shelters to keep Riverside within 90-bed ceiling.",
    ]
    uncertainty_notes = [
        "Simulation edge costs reflect abstract graph weights, not live traffic telemetry.",
        "Secondary flood crest progression in Eastside Flood Basin (FZ-01) remains dynamic.",
    ]

    llm_res = llm.generate_structured(
        task_name="knowledge_briefing",
        prompt=(
            "You are Sentinel's Knowledge & Communication Agent. Synthesize a concise SIMULATED internal "
            "briefing and SIMULATED public advisory strictly grounded in the retrieved reference chunks and state."
        ),
        context={
            "blocked_bridges": blocked_bridges,
            "full_shelters": full_shelters,
            "open_shelters": open_shelters,
            "chunks": [{"id": c["chunk_id"], "title": c["title"], "text": c["text"]} for c in chunks],
        },
        schema_cls=KnowledgeSummaryOutput,
        budget_tracker=budget,
    )
    if llm_res.success and llm_res.data:
        mode = llm_res.mode_used
        internal_brief = llm_res.data.get("internal_briefing", internal_brief)
        advisory = llm_res.data.get("public_advisory_draft", advisory)
        inference_notes = llm_res.data.get("recommendations", inference_notes)
        uncertainty_notes = llm_res.data.get("uncertainties", uncertainty_notes)

    state.briefing = SimulationBriefing(
        internal_briefing=internal_brief,
        public_advisory_draft=advisory,
        evidence_citations=citations,
        inference_notes=inference_notes,
        uncertainty_notes=uncertainty_notes,
        is_simulated=True,
    )

    return {
        "chunks_count": len(chunks),
        "citations": citations,
        "briefing": state.briefing.model_dump(),
        "execution_mode": mode,
        "tool_call_ids": [t1.tool_call_id],
    }


def run_routing_agent(
    state: SimulationState,
    tools: ToolExecutor,
    avoid_bridge: Optional[str] = None,
) -> dict[str, Any]:
    road_res, t1 = tools.execute("routing", "get_road_status")
    tool_ids = [t1.tool_call_id]

    probes: list[dict[str, Any]] = []
    # Probe key Midtown -> Harbor corridors so routing metrics are explicitly traced
    corridors = [("N11", "N18", "road"), ("N10", "N20", "road"), ("N15", "N25", "boat")]
    for frm, to, mode in corridors:
        if avoid_bridge and mode == "road":
            r, tr = tools.execute(
                "routing",
                "calculate_alternative_route",
                {
                    "from_node": frm,
                    "to_node": to,
                    "transport_mode": mode,
                    "avoid_bridges": [avoid_bridge],
                },
            )
        else:
            r, tr = tools.execute(
                "routing",
                "calculate_route",
                {"from_node": frm, "to_node": to, "transport_mode": mode},
            )
        tool_ids.append(tr.tool_call_id)
        probes.append(r)

    return {
        "road_status": road_res,
        "corridor_probes": probes,
        "summary": (
            f"Inspected graph status ({len(road_res.get('blocked_edges', []))} blocked) and verified "
            f"{len(probes)} critical cross-river logistics corridors via Dijkstra."
        ),
        "execution_mode": "RULES",
        "tool_call_ids": tool_ids,
    }


def run_allocator_agent(
    state: SimulationState,
    tools: ToolExecutor,
    strategy: str,
    trigger_reason: str,
    preserve_active: bool = False,
) -> dict[str, Any]:
    _, t1 = tools.execute("allocator", "get_resources")
    _, t2 = tools.execute("allocator", "check_shelter_capacity")
    plan_res, t3 = tools.execute(
        "allocator",
        "create_plan_version",
        {
            "strategy": strategy,
            "trigger_reason": trigger_reason,
            "preserve_active": preserve_active,
        },
    )
    return {
        "plan_id": plan_res.get("plan_id"),
        "version": plan_res.get("version"),
        "status": plan_res.get("status"),
        "summary": t3.result_summary,
        "execution_mode": "RULES",
        "tool_call_ids": [t1.tool_call_id, t2.tool_call_id, t3.tool_call_id],
    }


def run_evaluator_agent(
    state: SimulationState,
    tools: ToolExecutor,
    llm: LLMProvider,
    budget: dict[str, int],
    plan_id: str,
) -> dict[str, Any]:
    eval_res, t1 = tools.execute("evaluator", "evaluate_plan", {"plan_id": plan_id})
    mode: ExecutionMode = "RULES"

    if eval_res.get("verdict") == "NEEDS_REVISION":
        llm_res = llm.generate_structured(
            task_name="evaluator_critique",
            prompt=(
                "You are Sentinel's Evaluator / Critic Agent. Summarize the deterministic rubric failures "
                "found in this plan without altering numbers or inventing extra issues."
            ),
            context={
                "score": eval_res.get("score"),
                "critiques": eval_res.get("critiques", []),
            },
            schema_cls=CritiqueSummaryOutput,
            budget_tracker=budget,
        )
        if llm_res.success and llm_res.data:
            mode = llm_res.mode_used
            plan = next((p for p in state.plan_versions if p.plan_id == plan_id), None)
            if plan and plan.evaluation:
                plan.evaluation.llm_rationale = llm_res.data.get("executive_critique")
                plan.evaluation.execution_mode = mode

    return {
        "evaluation": eval_res,
        "verdict": eval_res.get("verdict"),
        "score_total": eval_res.get("score", {}).get("total"),
        "critiques_count": len(eval_res.get("critiques", [])),
        "summary": t1.result_summary,
        "execution_mode": mode,
        "tool_call_ids": [t1.tool_call_id],
    }

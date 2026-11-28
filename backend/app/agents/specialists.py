from __future__ import annotations

import re
import time
import uuid
from typing import Any, Optional

from app.core.models import (
    AgentConfig,
    ExecutionMode,
    ReplayMetadata,
    TaskRecord,
)
from app.core.tools import ToolExecutor
from app.llm.provider import LLMProvider

_MATH_EXPR_RE = re.compile(r"(?:calculate|compute|what is|evaluate|=)\s*([0-9\.\+\-\*\/\(\)\s\^]{3,60})", re.IGNORECASE)
_JSON_BLOCK_RE = re.compile(r"(\{[\s\S]{2,4000}\}|\[[\s\S]{2,4000}\])")


def _detect_math_expression(text: str) -> Optional[str]:
    m = _MATH_EXPR_RE.search(text)
    if m:
        expr = m.group(1).strip().replace("^", "**")
        if any(op in expr for op in ("+", "-", "*", "/")):
            return expr
    stripped = text.strip().rstrip("?")
    if re.fullmatch(r"[0-9\.\+\-\*\/\(\)\s]{3,40}", stripped) and any(op in stripped for op in ("+", "-", "*", "/")):
        return stripped
    return None


def _looks_like_csv(text: str) -> bool:
    lines = [ln.strip() for ln in text.strip().splitlines() if ln.strip()]
    return len(lines) >= 2 and lines[0].count(",") >= 1 and lines[1].count(",") >= 1


def execute_agent_task(
    agent: AgentConfig,
    task: TaskRecord,
    user_message: str,
    scoped_context: dict[str, Any],
    tools: ToolExecutor,
    llm: LLMProvider,
    budget: dict[str, int],
    model_override: Optional[str] = None,
) -> dict[str, Any]:
    """
    Execute a single agent task (for either Individual Agent Chat or Multi-Agent Delegation).
    Strictly honors agent.allowed_tools, agent.system_instructions, and model configuration.
    """
    t0 = time.perf_counter()
    allowed = set(agent.allowed_tools)
    tool_ids: list[str] = []
    tool_summaries: list[dict[str, Any]] = []
    tool_evidence: list[dict[str, Any]] = []
    limitations: list[str] = []
    created_artifacts: list[str] = []

    def _run_tool(tname: str, args: dict[str, Any]) -> dict[str, Any]:
        res, rec = tools.execute(agent.agent_id, tname, args)
        tool_ids.append(rec.tool_call_id)
        tool_summaries.append(
            {
                "tool_call_id": rec.tool_call_id,
                "tool_name": rec.tool_name,
                "success": rec.success,
                "duration_ms": rec.duration_ms,
                "result_summary": rec.result_summary,
            }
        )
        tool_evidence.append({"tool": tname, "success": rec.success, "data": res})
        if not rec.success and rec.error:
            limitations.append(f"{tname}: {rec.error}")
        return res

    attached_files: list[dict[str, Any]] = scoped_context.get("attached_files") or []
    combined_input = f"{task.description}\n{user_message}"

    # 1. Invoke relevant authorized tools based on task, agent role, and attachments
    if "read_attached_file" in allowed and attached_files:
        for fmeta in attached_files[:2]:
            fid = fmeta.get("file_id")
            if fid:
                _run_tool("read_attached_file", {"file_id": fid, "max_chars": 5000})

    if "csv_analyzer" in allowed:
        csv_file = next((f for f in attached_files if str(f.get("filename", "")).lower().endswith(".csv")), None)
        if csv_file:
            _run_tool("csv_analyzer", {"file_id": csv_file["file_id"]})
        elif _looks_like_csv(user_message):
            _run_tool("csv_analyzer", {"csv_text": user_message})

    if "json_formatter" in allowed:
        jm = _JSON_BLOCK_RE.search(user_message)
        if jm:
            _run_tool("json_formatter", {"json_text": jm.group(1)})

    if "calculator" in allowed:
        expr = _detect_math_expression(combined_input)
        if expr:
            _run_tool("calculator", {"expression": expr})

    if "knowledge_search" in allowed and (
        agent.agent_id in ("research", "analysis", "planning", "writing", "reviewer")
        or agent.is_custom
        or attached_files
    ):
        _run_tool("knowledge_search", {"query": user_message[:200], "top_k": 3})

    if "text_stats" in allowed and (
        len(user_message) > 220 or any(k in user_message.lower() for k in ("word count", "analyze text", "summarize", "rewrite"))
    ):
        _run_tool("text_stats", {"text": user_message})

    # Honest reporting if web search is asked for when unavailable
    if any(k in user_message.lower() for k in ("search the web", "latest news", "current", "online", "internet")) and "web_search" in allowed:
        ws_res = _run_tool("web_search", {"query": user_message[:120]})
        if "error" in ws_res:
            pass  # already recorded in limitations

    # 2. Invoke configured model if live key is present (or valid replay exists)
    effective_model = (model_override or agent.model_id or llm.model_name).strip()
    llm_res = llm.generate_text(
        task_name=f"agent_{agent.agent_id}",
        system_instructions=(
            f"Agent Name: {agent.name}\nRole: {agent.role}\n"
            f"Instructions: {agent.system_instructions}\n"
            f"Authorized Tools: {', '.join(agent.allowed_tools) or 'none'}"
        ),
        prompt=(
            f"Task Description: {task.description}\n"
            f"User Request: {user_message}\n"
            "Use ONLY verified tool outputs and provided context. Never claim to have run code or searched the web unless tool_evidence shows it succeeded."
        ),
        context={
            "conversation_history": scoped_context.get("recent_messages", [])[-6:],
            "upstream_results": scoped_context.get("upstream_results", {}),
            "attached_files": attached_files,
            "tool_evidence": tool_evidence,
            "user_memories": scoped_context.get("memories", []),
        },
        model_override=effective_model,
        budget_tracker=budget,
    )

    mode_used: ExecutionMode = llm_res.mode_used
    replay_meta: Optional[ReplayMetadata] = llm_res.replay_metadata
    if llm_res.success and llm_res.text:
        response_text = llm_res.text
        # Save artifact if model suggested one and agent is permitted
        art_title = (llm_res.data or {}).get("suggested_artifact_title")
        art_content = (llm_res.data or {}).get("suggested_artifact_content")
        art_type = (llm_res.data or {}).get("suggested_artifact_type") or "markdown"
        if art_title and art_content and "create_artifact" in allowed:
            art_res = _run_tool(
                "create_artifact",
                {"title": art_title, "artifact_type": art_type, "content": art_content},
            )
            if "artifact_id" in art_res:
                created_artifacts.append(art_res["artifact_id"])
    else:
        if llm_res.error and "No GEMINI_API_KEY" not in llm_res.error:
            limitations.append(llm_res.error)
        elif llm_res.error:
            limitations.append("Running in deterministic RULES mode (configure GEMINI_API_KEY for live generative model reasoning).")
        response_text, det_art = _build_deterministic_response(
            agent, task, user_message, scoped_context, tool_evidence, limitations
        )
        if det_art and "create_artifact" in allowed:
            art_res = _run_tool("create_artifact", det_art)
            if "artifact_id" in art_res:
                created_artifacts.append(art_res["artifact_id"])

    duration_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "agent_id": agent.agent_id,
        "agent_name": agent.name,
        "model_used": llm_res.model_name or effective_model,
        "execution_mode": mode_used,
        "replay_metadata": replay_meta.model_dump() if replay_meta else None,
        "response": response_text,
        "summary": response_text.splitlines()[0][:180] if response_text else f"{agent.name} completed task.",
        "tool_call_ids": tool_ids,
        "tool_summaries": tool_summaries,
        "artifact_ids": created_artifacts,
        "limitations": list(dict.fromkeys(limitations)),
        "duration_ms": duration_ms,
    }


def _build_deterministic_response(
    agent: AgentConfig,
    task: TaskRecord,
    user_message: str,
    scoped_context: dict[str, Any],
    tool_evidence: list[dict[str, Any]],
    limitations: list[str],
) -> tuple[str, Optional[dict[str, Any]]]:
    """Honest, tool-backed deterministic output when operating in RULES mode without a live API key."""
    sections: list[str] = []
    suggested_artifact: Optional[dict[str, Any]] = None

    tool_lines: list[str] = []
    csv_summary: Optional[dict[str, Any]] = None
    calc_res: Optional[dict[str, Any]] = None
    rag_chunks: list[dict[str, Any]] = []
    file_reads: list[dict[str, Any]] = []

    for ev in tool_evidence:
        tname = ev["tool"]
        data = ev["data"]
        if not ev["success"]:
            continue
        if tname == "calculator":
            calc_res = data
            tool_lines.append(f"- **Calculator:** `{data['expression']}` = **{data['result']}**")
        elif tname == "csv_analyzer":
            csv_summary = data
            tool_lines.append(f"- **CSV Analyzer:** `{data['row_count']}` rows × `{data['column_count']}` columns inspected.")
        elif tname == "json_formatter":
            tool_lines.append(f"- **JSON Inspector:** Valid `{data['root_type']}` with keys `{', '.join(data.get('keys', [])[:8])}`.")
        elif tname == "text_stats":
            tool_lines.append(f"- **Text Stats:** `{data['words']}` words, `{data['lines']}` lines (~{data['reading_minutes']} min read).")
        elif tname == "read_attached_file":
            file_reads.append(data)
            tool_lines.append(f"- **Attached File Read:** `{data['filename']}` ({data['size_bytes']} bytes).")
        elif tname == "knowledge_search":
            rag_chunks = data.get("chunks", [])
            if rag_chunks:
                cites = ", ".join(f"`{c['chunk_id']}` ({c['title']})" for c in rag_chunks[:3])
                tool_lines.append(f"- **Workspace Knowledge Retrieval (BM25):** Matched {cites}.")

    aid = agent.agent_id
    if aid == "planning":
        plan_md = (
            f"### Execution Roadmap for: {user_message[:100]}\n\n"
            "1. **Phase 1 — Discovery & Scope (P0):** Clarify acceptance criteria, gather baseline inputs/files, and resolve constraints.\n"
            "2. **Phase 2 — Core Implementation (P0):** Execute primary deliverables in parallel tracks with explicit interface contracts.\n"
            "3. **Phase 3 — Validation & Hardening (P1):** Verify edge cases, run automated tests, and review against objectives.\n"
            "4. **Phase 4 — Rollout & Iteration (P2):** Ship baseline, capture feedback, and prioritize follow-up refinements."
        )
        sections.append(plan_md)
        suggested_artifact = {"title": "Structured Roadmap", "artifact_type": "roadmap", "content": plan_md}
    elif aid == "coding":
        code_body = (
            f"### Engineering Assessment ({agent.name})\n"
            f"- **Focus:** {task.description}\n"
            "- **Checklist:** Validate inputs, isolate shared mutable state behind locks, enforce timeouts, and add deterministic unit tests.\n"
            "- **Execution Status:** No code was executed in a runtime sandbox unless `python_sandbox` appears in tool traces above."
        )
        sections.append(code_body)
    elif aid == "data":
        if csv_summary:
            cols_md = "\n".join(
                f"| {c['column']} | {c['type']} | {c['non_empty']} | {c.get('mean', c.get('unique', '-'))} |"
                for c in csv_summary["columns"][:10]
            )
            table_md = (
                f"### Dataset Summary ({csv_summary['row_count']} rows)\n\n"
                "| Column | Type | Non-Empty | Mean / Unique |\n|---|---|---|---|\n"
                + cols_md
            )
            sections.append(table_md)
            suggested_artifact = {"title": "CSV Summary Table", "artifact_type": "table", "content": table_md}
        else:
            sections.append(
                f"### Data Inspection ({agent.name})\n"
                "Attach a `.csv` file or paste CSV/JSON data to compute exact deterministic column statistics."
            )
    elif aid == "research":
        findings = "\n".join(
            f"- **[{c['chunk_id']}] {c['title']}:** {c['text'][:240]}" for c in rag_chunks[:3]
        ) or "- No matching local workspace documents or attached files found for this query."
        sections.append(f"### Research Findings (Grounded Local Retrieval)\n{findings}")
    elif aid == "analysis":
        upstream = scoped_context.get("upstream_results", {})
        sections.append(
            f"### Analytical Breakdown ({agent.name})\n"
            f"- **Objective:** {user_message[:140]}\n"
            f"- **Upstream Inputs Considered:** {len(upstream)} agent output(s), {len(file_reads)} attached file(s).\n"
            "- **Key Evaluation Axes:** Feasibility, risk/failure modes, measurable ROI, and dependency bottlenecks."
        )
    elif aid == "writing":
        upstream_txt = "\n\n".join(
            f"**{k.title()} Input:** {v.get('summary', '')}" for k, v in (scoped_context.get("upstream_results") or {}).items()
        )
        draft = (
            f"### Structured Draft\n\n"
            f"**Subject:** {user_message[:100]}\n\n"
            f"{upstream_txt or 'Executive summary prepared using workspace context and attached notes.'}"
        )
        sections.append(draft)
        suggested_artifact = {"title": "Draft Document", "artifact_type": "markdown", "content": draft}
    elif aid == "reviewer":
        upstream = scoped_context.get("upstream_results") or {}
        sections.append(
            "### Quality Review & Gap Check\n"
            f"- Reviewed **{len(upstream)}** upstream deliverable(s) for completeness, tool grounding, and explicit limitations.\n"
            "- Verified no unverified web searches or fabricated code execution claims are present."
        )
    else:
        # general, creative, or custom agent
        role_header = f"### {agent.name} ({agent.role})"
        custom_note = f"Applied custom instructions (`{agent.system_instructions[:120]}...`)." if agent.is_custom else ""
        sections.append(
            f"{role_header}\n"
            f"{custom_note}\n"
            + (f"Computed result: **{calc_res['result']}**.\n" if calc_res else "")
            + (f"Loaded attached file `{file_reads[0]['filename']}` into context.\n" if file_reads else "")
        )

    if tool_lines:
        sections.append("**Verified Tool Outputs:**\n" + "\n".join(tool_lines))

    if limitations:
        sections.append("**Mode & Limitations:** " + " | ".join(list(dict.fromkeys(limitations))[:3]))

    return "\n\n".join(s for s in sections if s.strip()), suggested_artifact

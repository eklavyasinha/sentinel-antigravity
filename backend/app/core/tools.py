from __future__ import annotations

import ast
import csv
import io
import json
import math
import os
import subprocess
import sys
import threading
import time
import uuid
from collections import Counter
from typing import Any, Optional

from app.core.models import Artifact, ArtifactType, ToolCallRecord, ToolDefinition, WorkspaceState
from app.rag.retriever import get_retriever

_SAFE_MATH_FUNCS = {
    "abs": abs,
    "round": round,
    "min": min,
    "max": max,
    "sum": sum,
    "len": len,
    "sqrt": math.sqrt,
    "sin": math.sin,
    "cos": math.cos,
    "tan": math.tan,
    "log": math.log,
    "log10": math.log10,
    "exp": math.exp,
    "pow": pow,
    "pi": math.pi,
    "e": math.e,
}


def _eval_math_node(node: ast.AST) -> float | int:
    if isinstance(node, ast.Expression):
        return _eval_math_node(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.Name) and node.id in _SAFE_MATH_FUNCS and isinstance(_SAFE_MATH_FUNCS[node.id], (int, float)):
        return _SAFE_MATH_FUNCS[node.id]  # type: ignore[return-value]
    if isinstance(node, ast.UnaryOp):
        val = _eval_math_node(node.operand)
        if isinstance(node.op, ast.USub):
            return -val
        if isinstance(node.op, ast.UAdd):
            return +val
        raise ValueError("Unsupported unary operator")
    if isinstance(node, ast.BinOp):
        left = _eval_math_node(node.left)
        right = _eval_math_node(node.right)
        if isinstance(node.op, ast.Add):
            return left + right
        if isinstance(node.op, ast.Sub):
            return left - right
        if isinstance(node.op, ast.Mult):
            return left * right
        if isinstance(node.op, ast.Div):
            return left / right
        if isinstance(node.op, ast.FloorDiv):
            return left // right
        if isinstance(node.op, ast.Mod):
            return left % right
        if isinstance(node.op, ast.Pow):
            if abs(right) > 1000:
                raise ValueError("Exponent too large")
            return left ** right
        raise ValueError("Unsupported binary operator")
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
        fn = _SAFE_MATH_FUNCS.get(node.func.id)
        if callable(fn):
            args = [_eval_math_node(a) for a in node.args]
            return fn(*args)  # type: ignore[misc]
    raise ValueError("Unsupported or unsafe math expression")


def get_tool_catalog() -> list[ToolDefinition]:
    web_key_present = bool((os.getenv("TAVILY_API_KEY") or os.getenv("SERPER_API_KEY") or "").strip())
    return [
        ToolDefinition(
            name="calculator",
            description="Safely evaluate mathematical expressions (arithmetic, percentages, sqrt, trig, log).",
            category="math",
            parameters_schema={"expression": "str"},
            available=True,
        ),
        ToolDefinition(
            name="text_stats",
            description="Compute word count, character count, line count, reading time, and top terms.",
            category="knowledge",
            parameters_schema={"text": "str"},
            available=True,
        ),
        ToolDefinition(
            name="json_formatter",
            description="Validate, pretty-print, and inspect top-level keys/types of a JSON string.",
            category="data",
            parameters_schema={"json_text": "str"},
            available=True,
        ),
        ToolDefinition(
            name="csv_analyzer",
            description="Parse CSV text or an attached CSV file for row/column counts, types, and numeric summary stats.",
            category="data",
            parameters_schema={"csv_text": "optional str", "file_id": "optional str"},
            available=True,
        ),
        ToolDefinition(
            name="knowledge_search",
            description="Search Sentinel workspace knowledge guides and attached files via BM25 lexical retrieval.",
            category="knowledge",
            parameters_schema={"query": "str", "top_k": "int (default 4)"},
            available=True,
        ),
        ToolDefinition(
            name="read_attached_file",
            description="Read extracted content from an uploaded workspace file by file_id or filename.",
            category="files",
            parameters_schema={"file_id": "str", "max_chars": "int (default 6000)"},
            available=True,
        ),
        ToolDefinition(
            name="create_artifact",
            description="Save a structured deliverable (report, code, table, roadmap, markdown, json) into the workspace.",
            category="artifacts",
            parameters_schema={"title": "str", "artifact_type": "str", "content": "str", "language": "optional str"},
            available=True,
        ),
        ToolDefinition(
            name="python_sandbox",
            description="Execute a short pure-Python computation snippet in an isolated subprocess (disabled unless enabled in Settings).",
            category="code",
            parameters_schema={"code": "str"},
            requires_approval=True,
            available=True,
        ),
        ToolDefinition(
            name="web_search",
            description="Live external web search (requires external search API key such as TAVILY_API_KEY).",
            category="web",
            parameters_schema={"query": "str"},
            available=web_key_present,
            unavailable_reason=None if web_key_present else "No external web search API key configured (TAVILY_API_KEY / SERPER_API_KEY).",
        ),
    ]


TOOL_MAP: dict[str, ToolDefinition] = {t.name: t for t in get_tool_catalog()}


class ToolExecutor:
    """Permission-checked, validated, thread-safe tool execution layer."""

    def __init__(
        self,
        state: WorkspaceState,
        run_id: str,
        lock: threading.RLock,
        conversation_id: Optional[str] = None,
    ) -> None:
        self.state = state
        self.run_id = run_id
        self._lock = lock
        self.conversation_id = conversation_id or state.active_conversation_id or "default"

    def execute(
        self,
        agent_id: str,
        tool_name: str,
        arguments: Optional[dict[str, Any]] = None,
    ) -> tuple[dict[str, Any], ToolCallRecord]:
        args = dict(arguments or {})
        t0 = time.perf_counter()

        # 1. Permission check against AgentConfig.allowed_tools
        with self._lock:
            agent = self.state.agents.get(agent_id)
            allowed = list(agent.allowed_tools) if agent else []
            allow_sandbox = bool(self.state.settings.allow_python_sandbox)

        if agent is None:
            return self._record_error(agent_id, tool_name, args, t0, f"Unknown agent '{agent_id}'.")

        if tool_name not in allowed:
            return self._record_error(
                agent_id,
                tool_name,
                args,
                t0,
                f"Permission denied: agent '{agent_id}' is not authorized to call tool '{tool_name}'.",
            )

        tool_def = {t.name: t for t in get_tool_catalog()}.get(tool_name)
        if tool_def is None:
            return self._record_error(agent_id, tool_name, args, t0, f"Unknown tool '{tool_name}'.")
        if not tool_def.available:
            return self._record_error(
                agent_id,
                tool_name,
                args,
                t0,
                tool_def.unavailable_reason or f"Tool '{tool_name}' is currently unavailable.",
            )

        try:
            if tool_name == "calculator":
                expr = str(args.get("expression", "")).strip()
                if not expr:
                    raise ValueError("Missing 'expression'")
                tree = ast.parse(expr, mode="eval")
                value = _eval_math_node(tree)
                res_data = {"expression": expr, "result": value}
                summary = f"Calculated `{expr}` = {value}"

            elif tool_name == "text_stats":
                text = str(args.get("text", ""))
                words = [w.lower().strip(".,!?;:\"'()[]{}") for w in text.split() if w.strip()]
                top = Counter(w for w in words if len(w) > 3).most_common(5)
                res_data = {
                    "characters": len(text),
                    "words": len(words),
                    "lines": len(text.splitlines()) if text else 0,
                    "reading_minutes": round(len(words) / 200.0, 2),
                    "top_terms": [{"term": k, "count": v} for k, v in top],
                }
                summary = f"Text stats: {res_data['words']} words, {res_data['lines']} lines"

            elif tool_name == "json_formatter":
                raw = str(args.get("json_text", "")).strip()
                parsed = json.loads(raw)
                pretty = json.dumps(parsed, indent=2, ensure_ascii=False)
                keys = list(parsed.keys()) if isinstance(parsed, dict) else []
                res_data = {
                    "valid": True,
                    "root_type": type(parsed).__name__,
                    "keys": keys[:30],
                    "formatted": pretty[:6000],
                }
                summary = f"Validated JSON ({res_data['root_type']})"

            elif tool_name == "csv_analyzer":
                csv_text = str(args.get("csv_text") or "")
                file_id = args.get("file_id")
                if not csv_text and file_id:
                    with self._lock:
                        uf = self.state.files.get(str(file_id))
                        if uf:
                            csv_text = uf.extracted_text
                if not csv_text.strip():
                    raise ValueError("Provide csv_text or a valid attached CSV file_id")
                reader = csv.DictReader(io.StringIO(csv_text.strip()))
                rows = list(reader)
                cols = reader.fieldnames or []
                col_stats: list[dict[str, Any]] = []
                for col in cols[:20]:
                    vals = [r.get(col, "") for r in rows]
                    non_empty = [v for v in vals if v is not None and str(v).strip() != ""]
                    nums: list[float] = []
                    for v in non_empty:
                        try:
                            nums.append(float(str(v).replace(",", "")))
                        except ValueError:
                            pass
                    entry: dict[str, Any] = {
                        "column": col,
                        "non_empty": len(non_empty),
                        "missing": len(rows) - len(non_empty),
                    }
                    if nums and len(nums) >= len(non_empty) * 0.8:
                        entry["type"] = "numeric"
                        entry["min"] = min(nums)
                        entry["max"] = max(nums)
                        entry["mean"] = round(sum(nums) / len(nums), 3)
                    else:
                        entry["type"] = "text"
                        entry["unique"] = len(set(non_empty))
                    col_stats.append(entry)
                res_data = {
                    "row_count": len(rows),
                    "column_count": len(cols),
                    "columns": col_stats,
                    "sample_rows": rows[:3],
                }
                summary = f"Analyzed CSV: {len(rows)} row(s), {len(cols)} column(s)"

            elif tool_name == "knowledge_search":
                query = str(args.get("query", "")).strip()
                top_k = max(1, min(8, int(args.get("top_k", 4))))
                with self._lock:
                    attached = list(self.state.files.values())
                chunks = get_retriever().query(
                    query, top_k=top_k, consumed_by_agent=agent_id, attached_files=attached
                )
                res_data = {"query": query, "chunks": [c.model_dump() for c in chunks]}
                summary = f"Retrieved {len(chunks)} BM25 chunk(s) for '{query[:40]}'"

            elif tool_name == "read_attached_file":
                target = str(args.get("file_id", "")).strip()
                max_chars = max(500, min(20000, int(args.get("max_chars", 6000))))
                with self._lock:
                    uf = self.state.files.get(target) or next(
                        (f for f in self.state.files.values() if f.filename == target), None
                    )
                if uf is None:
                    raise ValueError(f"Attached file '{target}' not found in workspace session.")
                res_data = {
                    "file_id": uf.file_id,
                    "filename": uf.filename,
                    "size_bytes": uf.size_bytes,
                    "content": uf.extracted_text[:max_chars],
                    "truncated": len(uf.extracted_text) > max_chars,
                }
                summary = f"Read file '{uf.filename}' ({len(uf.extracted_text)} chars)"

            elif tool_name == "create_artifact":
                title = str(args.get("title", "Workspace Deliverable")).strip() or "Workspace Deliverable"
                atype_raw = str(args.get("artifact_type", "markdown")).lower()
                atype: ArtifactType = (
                    atype_raw if atype_raw in ("markdown", "code", "table", "roadmap", "json", "report") else "markdown"  # type: ignore[assignment]
                )
                content = str(args.get("content", ""))
                language = args.get("language")
                if not content.strip():
                    raise ValueError("Artifact content cannot be empty")
                art = Artifact(
                    conversation_id=self.conversation_id,
                    run_id=self.run_id,
                    title=title,
                    artifact_type=atype,
                    content=content,
                    language=str(language) if language else None,
                    created_by_agent=agent_id,
                )
                with self._lock:
                    self.state.artifacts[art.artifact_id] = art
                res_data = {"artifact_id": art.artifact_id, "title": art.title, "artifact_type": art.artifact_type}
                summary = f"Saved artifact '{art.title}' ({art.artifact_type})"

            elif tool_name == "python_sandbox":
                if not allow_sandbox:
                    raise PermissionError(
                        "Python sandbox execution is disabled in Workspace Settings (enable 'Allow Python Sandbox' to authorize)."
                    )
                code = str(args.get("code", ""))
                if not code.strip():
                    raise ValueError("Code cannot be empty")
                blocked_tokens = ("import os", "import sys", "import subprocess", "open(", "__import__", "eval(", "exec(")
                if any(tok in code for tok in blocked_tokens):
                    raise PermissionError("Blocked unsafe built-in or system module inside restricted python_sandbox.")
                proc = subprocess.run(
                    [sys.executable, "-I", "-c", code],
                    capture_output=True,
                    text=True,
                    timeout=5,
                )
                res_data = {
                    "returncode": proc.returncode,
                    "stdout": proc.stdout[:3000],
                    "stderr": proc.stderr[:1500],
                }
                summary = f"Executed Python sandbox (exit {proc.returncode})"

            else:
                raise ValueError(f"Tool '{tool_name}' handler not implemented")

            duration_ms = round((time.perf_counter() - t0) * 1000, 2)
            rec = ToolCallRecord(
                tool_call_id=f"TOOL-{uuid.uuid4().hex[:8]}",
                run_id=self.run_id,
                agent_id=agent_id,
                tool_name=tool_name,
                arguments=args,
                success=True,
                result_summary=summary,
                result_data=res_data,
                duration_ms=duration_ms,
            )
            with self._lock:
                self.state.tool_calls.append(rec)
            return res_data, rec

        except Exception as exc:
            return self._record_error(agent_id, tool_name, args, t0, str(exc))

    def _record_error(
        self,
        agent_id: str,
        tool_name: str,
        args: dict[str, Any],
        t0: float,
        err_msg: str,
    ) -> tuple[dict[str, Any], ToolCallRecord]:
        duration_ms = round((time.perf_counter() - t0) * 1000, 2)
        rec = ToolCallRecord(
            tool_call_id=f"TOOL-{uuid.uuid4().hex[:8]}",
            run_id=self.run_id,
            agent_id=agent_id,
            tool_name=tool_name,
            arguments=args,
            success=False,
            result_summary=f"Tool error: {err_msg}",
            error=err_msg,
            duration_ms=duration_ms,
        )
        with self._lock:
            self.state.tool_calls.append(rec)
        return {"error": err_msg}, rec

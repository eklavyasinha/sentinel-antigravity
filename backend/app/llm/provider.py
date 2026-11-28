from __future__ import annotations

import hashlib
import json
import logging
import os
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Type, TypeVar

from dotenv import load_dotenv
from pydantic import BaseModel

from app.core.models import ExecutionMode, ModelInfo, ReplayMetadata

T = TypeVar("T", bound=BaseModel)

logger = logging.getLogger("sentinel.llm")

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent.parent
REPLAY_CACHE_PATH = Path(__file__).resolve().parent.parent / "data" / "replay_cache.json"

# Ensure optional .env values are loaded without overriding existing env vars even on direct module import
load_dotenv(PROJECT_ROOT / ".env", override=False)
load_dotenv(override=False)


# Verified model identifiers from installed google-genai 3.6.1 SDK
SUPPORTED_GEMINI_MODELS: list[ModelInfo] = [
    ModelInfo(
        id="gemini-4-hydrogen",
        label="Gemini 4 Hydrogen",
        provider="google-genai",
        available=True,
        description="Frontier intelligence with fast, dependable execution across coding and agentic workflows.",
    ),
    ModelInfo(
        id="gemini-4-neon",
        label="Gemini 4 Neon",
        provider="google-genai",
        available=True,
        description="Fast end-to-end task completion across software engineering and analytical tasks.",
    ),
    ModelInfo(
        id="gemini-4-argon",
        label="Gemini 4 Argon",
        provider="google-genai",
        available=True,
        description="Deep precision for complex engineering and knowledge work.",
    ),
    ModelInfo(
        id="gemini-4-carbon",
        label="Gemini 4 Carbon",
        provider="google-genai",
        available=True,
        description="Highest-capacity reasoning model for sustained multi-step synthesis.",
    ),
    ModelInfo(
        id="gemini-3.8-flash",
        label="Gemini 3.8 Flash",
        provider="google-genai",
        available=True,
        description="High-speed Flash model tuned for autonomous agents and tool execution.",
    ),
    ModelInfo(
        id="gemini-3.5-flash-lite",
        label="Gemini 3.5 Flash-Lite",
        provider="google-genai",
        available=True,
        description="Ultra-fast, cost-effective model for routine tasks and quick summaries.",
    ),
    ModelInfo(
        id="gemini-2.5-flash",
        label="Gemini 2.5 Flash",
        provider="google-genai",
        available=True,
        description="Hybrid reasoning model with 1M context window.",
    ),
    ModelInfo(
        id="gemini-2.5-pro",
        label="Gemini 2.5 Pro",
        provider="google-genai",
        available=True,
        description="Multipurpose reasoning model for coding and analysis.",
    ),
]

SUPPORTED_MODEL_IDS = {m.id for m in SUPPORTED_GEMINI_MODELS}


class LLMCallResult(BaseModel):
    success: bool
    mode_used: ExecutionMode
    model_name: Optional[str] = None
    data: Optional[dict[str, Any]] = None
    text: Optional[str] = None
    error: Optional[str] = None
    cached: bool = False
    live_called: bool = False
    replay_metadata: Optional[ReplayMetadata] = None


class LLMProvider:
    """
    Modular LLM interface using the official google-genai SDK when GEMINI_API_KEY is configured,
    with SHA-256 response caching, thread-safe call budgets, verified millisecond HTTP timeouts,
    per-agent model selection, honest REPLAY support, and deterministic RULES fallback.
    """

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
        self.model_name = (os.getenv("SENTINEL_LLM_MODEL") or "gemini-4-hydrogen").strip()
        self.timeout_seconds = float(os.getenv("SENTINEL_LLM_TIMEOUT_SECONDS", "45"))
        self._memory_cache: dict[str, dict[str, Any]] = {}
        self._replay_store: dict[str, dict[str, Any]] = self._load_replay_store()
        self._client_cache: Optional[tuple[str, int, Any]] = None

    def reload_from_env(self) -> None:
        """Refresh configuration from environment variables (thread-safe)."""
        with self._lock:
            self.api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
            self.model_name = (os.getenv("SENTINEL_LLM_MODEL") or "gemini-4-hydrogen").strip()
            self.timeout_seconds = float(os.getenv("SENTINEL_LLM_TIMEOUT_SECONDS", "45"))
            self._client_cache = None

    def _get_client(self, genai_module: Any, timeout_ms: int) -> Any:
        """Reuse a single google-genai Client with explicit millisecond timeout and no hidden SDK retry loops."""
        with self._lock:
            if (
                self._client_cache is not None
                and self._client_cache[0] == self.api_key
                and self._client_cache[1] == timeout_ms
            ):
                return self._client_cache[2]
            client = genai_module.Client(
                api_key=self.api_key,
                http_options={
                    "timeout": timeout_ms,
                    "retry_options": {"attempts": 1},
                },
            )
            self._client_cache = (self.api_key, timeout_ms, client)
            return client

    @property
    def timeout_ms(self) -> int:
        """google-genai types.HttpOptions.timeout expects integer milliseconds."""
        return max(1000, int(round(self.timeout_seconds * 1000)))

    def list_models(self) -> list[ModelInfo]:
        live = self.is_live_configured
        return [
            m.model_copy(update={"available": live})
            for m in SUPPORTED_GEMINI_MODELS
        ]

    def validate_model_id(self, model_id: str) -> None:
        if model_id not in SUPPORTED_MODEL_IDS:
            raise ValueError(
                f"Unsupported model '{model_id}'. Supported Gemini models: {', '.join(sorted(SUPPORTED_MODEL_IDS))}."
            )

    def _load_replay_store(self) -> dict[str, dict[str, Any]]:
        if not REPLAY_CACHE_PATH.exists():
            return {}
        try:
            raw = json.loads(REPLAY_CACHE_PATH.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                return {
                    k: v
                    for k, v in raw.items()
                    if isinstance(v, dict)
                    and v.get("recorded_live") is True
                    and v.get("model")
                    and v.get("recorded_at")
                }
        except Exception:
            pass
        return {}

    def _save_replay_entry(self, key: str, model: str, payload: dict[str, Any]) -> dict[str, Any]:
        entry = {
            "recorded_live": True,
            "model": model,
            "recorded_at": datetime.now(timezone.utc).isoformat(),
            "payload": payload,
        }
        with self._lock:
            self._replay_store[key] = entry
            snapshot = dict(self._replay_store)
        try:
            REPLAY_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
            REPLAY_CACHE_PATH.write_text(json.dumps(snapshot, indent=2), encoding="utf-8")
        except Exception as exc:
            logger.warning("Failed to persist replay cache entry %s: %s", key, exc)
        return entry

    @property
    def is_live_configured(self) -> bool:
        return bool(self.api_key)

    def get_health_status(self) -> dict[str, Any]:
        with self._lock:
            replay_count = len(self._replay_store)
            live = self.is_live_configured
            model = self.model_name if live else None
        if live:
            mode: ExecutionMode = "HYBRID"
        elif replay_count > 0:
            mode = "REPLAY"
        else:
            mode = "RULES"
        return {
            "configured": live,
            "provider": "google-genai" if live else "none",
            "model": model,
            "default_execution_mode": mode,
            "replay_entries_available": replay_count,
            "timeout_seconds": self.timeout_seconds,
            "supported_models": [m.model_dump() for m in self.list_models()],
        }

    @staticmethod
    def hash_request(task_name: str, model: str, context: dict[str, Any]) -> str:
        normalized = json.dumps(
            {"task": task_name, "model": model, "context": context},
            sort_keys=True,
            default=str,
        )
        return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:24]

    def generate_structured(
        self,
        task_name: str,
        prompt: str,
        context: dict[str, Any],
        schema_cls: Type[T],
        model_override: Optional[str] = None,
        budget_tracker: Optional[dict[str, int]] = None,
    ) -> LLMCallResult:
        with self._lock:
            live_configured = self.is_live_configured
            model_name = (model_override or self.model_name).strip()
            timeout_seconds = self.timeout_seconds
            timeout_ms = self.timeout_ms

        if model_name not in SUPPORTED_MODEL_IDS:
            return LLMCallResult(
                success=False,
                mode_used="RULES",
                model_name=model_name,
                live_called=False,
                error=f"Unsupported model '{model_name}'; only verified Gemini models are supported.",
            )

        req_hash = self.hash_request(task_name, model_name, context)

        with self._lock:
            cached_entry = self._memory_cache.get(req_hash)
            if cached_entry is not None:
                try:
                    validated = schema_cls.model_validate(cached_entry["payload"]).model_dump()
                    c_model = str(cached_entry.get("model") or model_name)
                    c_at = str(cached_entry.get("recorded_at") or "")
                    if live_configured:
                        return LLMCallResult(
                            success=True,
                            mode_used="HYBRID",
                            model_name=c_model,
                            data=validated,
                            cached=True,
                            live_called=False,
                        )
                    return LLMCallResult(
                        success=True,
                        mode_used="REPLAY",
                        model_name=c_model,
                        data=validated,
                        cached=True,
                        live_called=False,
                        replay_metadata=ReplayMetadata(
                            used_replay=True,
                            model_name=c_model,
                            recorded_at=c_at or None,
                            label=f"Replayed from recorded real LLM run ({c_model}, {c_at})",
                        ),
                    )
                except Exception:
                    pass

            if not live_configured:
                replay_entry = self._replay_store.get(req_hash)
                if replay_entry:
                    try:
                        validated = schema_cls.model_validate(replay_entry["payload"]).model_dump()
                        model = str(replay_entry["model"])
                        rec_at = str(replay_entry["recorded_at"])
                        self._memory_cache[req_hash] = replay_entry
                        return LLMCallResult(
                            success=True,
                            mode_used="REPLAY",
                            model_name=model,
                            data=validated,
                            cached=True,
                            live_called=False,
                            replay_metadata=ReplayMetadata(
                                used_replay=True,
                                model_name=model,
                                recorded_at=rec_at,
                                label=f"Replayed from recorded real LLM run ({model}, {rec_at})",
                            ),
                        )
                    except Exception as exc:
                        logger.warning("Replay cache validation failed for %s: %s", task_name, exc)
                return LLMCallResult(
                    success=False,
                    mode_used="RULES",
                    model_name=model_name,
                    live_called=False,
                    error="No GEMINI_API_KEY configured; executing deterministic RULES mode.",
                )

            if budget_tracker is not None:
                used = budget_tracker.get("used", 0)
                limit = budget_tracker.get("limit", 10)
                if used >= limit:
                    return LLMCallResult(
                        success=False,
                        mode_used="RULES",
                        model_name=model_name,
                        live_called=False,
                        error=f"LLM call budget reached ({used}/{limit}); using deterministic RULES.",
                    )
                budget_tracker["used"] = used + 1

        try:
            from google import genai
        except Exception as exc:
            return LLMCallResult(
                success=False,
                mode_used="RULES",
                model_name=model_name,
                live_called=False,
                error=f"google-genai SDK unavailable: {exc}",
            )

        last_err = ""
        try:
            client = self._get_client(genai, timeout_ms)
            interaction = client.interactions.create(
                model=model_name,
                input=f"{prompt}\n\nCONTEXT JSON:\n{json.dumps(context, default=str)}",
                timeout=timeout_seconds,
                response_format={
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": schema_cls.model_json_schema(),
                },
            )
            raw_text = getattr(interaction, "output_text", None) or ""
            if not raw_text.strip():
                raise ValueError("Empty output_text returned from Gemini API.")
            parsed = schema_cls.model_validate_json(raw_text).model_dump()
            entry = self._save_replay_entry(req_hash, model_name, parsed)
            with self._lock:
                self._memory_cache[req_hash] = entry
            return LLMCallResult(
                success=True,
                mode_used="HYBRID",
                model_name=model_name,
                data=parsed,
                cached=False,
                live_called=True,
            )
        except Exception as exc:
            last_err = str(exc)
            logger.warning("Gemini API call failed for '%s' (model=%s): %s", task_name, model_name, exc)

        return LLMCallResult(
            success=False,
            mode_used="RULES",
            model_name=model_name,
            live_called=True,
            error=f"Live LLM call failed ({last_err}); fell back to RULES.",
        )

    def generate_text(
        self,
        task_name: str,
        system_instructions: str,
        prompt: str,
        context: dict[str, Any],
        model_override: Optional[str] = None,
        budget_tracker: Optional[dict[str, int]] = None,
    ) -> LLMCallResult:
        """Free-form text/markdown generation for specialist and general agent responses."""
        class _TextPayload(BaseModel):
            response: str
            suggested_artifact_title: Optional[str] = None
            suggested_artifact_type: Optional[str] = None
            suggested_artifact_content: Optional[str] = None

        res = self.generate_structured(
            task_name=task_name,
            prompt=(
                f"SYSTEM INSTRUCTIONS:\n{system_instructions}\n\n"
                f"USER / TASK PROMPT:\n{prompt}\n\n"
                "Return JSON with `response` (clear Markdown answer) and optional "
                "`suggested_artifact_title`, `suggested_artifact_type` (markdown|code|table|roadmap|json|report), "
                "`suggested_artifact_content` if producing a standalone deliverable."
            ),
            context=context,
            schema_cls=_TextPayload,
            model_override=model_override,
            budget_tracker=budget_tracker,
        )
        if res.success and res.data:
            res.text = res.data.get("response", "")
        return res


_PROVIDER = LLMProvider()


def get_llm_provider() -> LLMProvider:
    return _PROVIDER

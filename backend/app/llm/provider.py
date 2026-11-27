from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional, Type, TypeVar

from pydantic import BaseModel

from app.core.models import ExecutionMode, ReplayMetadata

T = TypeVar("T", bound=BaseModel)

REPLAY_CACHE_PATH = Path(__file__).resolve().parent.parent / "data" / "replay_cache.json"


class LLMCallResult(BaseModel):
    success: bool
    mode_used: ExecutionMode
    model_name: Optional[str] = None
    data: Optional[dict[str, Any]] = None
    error: Optional[str] = None
    cached: bool = False
    replay_metadata: Optional[ReplayMetadata] = None


class LLMProvider:
    """
    Modular LLM interface using the official google-genai SDK when GEMINI_API_KEY is configured,
    with SHA-256 response caching, strict call budgets, timeouts, honest REPLAY support
    (only from genuine recorded LLM runs), and deterministic RULES fallback.
    """

    def __init__(self) -> None:
        self.api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
        self.model_name = (os.getenv("SENTINEL_LLM_MODEL") or "gemini-4-hydrogen").strip()
        self.timeout_seconds = float(os.getenv("SENTINEL_LLM_TIMEOUT_SECONDS", "15"))
        self._memory_cache: dict[str, dict[str, Any]] = {}
        self._replay_store: dict[str, dict[str, Any]] = self._load_replay_store()

    def _load_replay_store(self) -> dict[str, dict[str, Any]]:
        if not REPLAY_CACHE_PATH.exists():
            return {}
        try:
            raw = json.loads(REPLAY_CACHE_PATH.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                # Only trust entries explicitly marked recorded_live=True with model & timestamp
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

    def _save_replay_entry(self, key: str, model: str, payload: dict[str, Any]) -> None:
        self._replay_store[key] = {
            "recorded_live": True,
            "model": model,
            "recorded_at": datetime.now(timezone.utc).isoformat(),
            "payload": payload,
        }
        try:
            REPLAY_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
            REPLAY_CACHE_PATH.write_text(
                json.dumps(self._replay_store, indent=2),
                encoding="utf-8",
            )
        except Exception:
            pass

    @property
    def is_live_configured(self) -> bool:
        return bool(self.api_key)

    def get_health_status(self) -> dict[str, Any]:
        if self.is_live_configured:
            mode: ExecutionMode = "HYBRID"
        elif self._replay_store:
            mode = "REPLAY"
        else:
            mode = "RULES"
        return {
            "configured": self.is_live_configured,
            "provider": "google-genai" if self.is_live_configured else "none",
            "model": self.model_name if self.is_live_configured else None,
            "default_execution_mode": mode,
            "replay_entries_available": len(self._replay_store),
        }

    @staticmethod
    def hash_request(task_name: str, context: dict[str, Any]) -> str:
        normalized = json.dumps(
            {"task": task_name, "context": context},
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
        budget_tracker: Optional[dict[str, int]] = None,
    ) -> LLMCallResult:
        req_hash = self.hash_request(task_name, context)

        # 1. Check in-process cache
        if req_hash in self._memory_cache:
            return LLMCallResult(
                success=True,
                mode_used="HYBRID" if self.is_live_configured else "REPLAY",
                model_name=self.model_name if self.is_live_configured else None,
                data=self._memory_cache[req_hash],
                cached=True,
            )

        # 2. If no live key configured, check genuine recorded REPLAY cache, else honest RULES fallback
        if not self.is_live_configured:
            replay_entry = self._replay_store.get(req_hash)
            if replay_entry:
                try:
                    validated = schema_cls.model_validate(replay_entry["payload"]).model_dump()
                    model = str(replay_entry["model"])
                    rec_at = str(replay_entry["recorded_at"])
                    return LLMCallResult(
                        success=True,
                        mode_used="REPLAY",
                        model_name=model,
                        data=validated,
                        cached=True,
                        replay_metadata=ReplayMetadata(
                            used_replay=True,
                            model_name=model,
                            recorded_at=rec_at,
                            label=f"Replayed from a recorded real LLM run ({model}, {rec_at})",
                        ),
                    )
                except Exception:
                    pass
            return LLMCallResult(
                success=False,
                mode_used="RULES",
                error="No GEMINI_API_KEY configured; executing deterministic RULES fallback.",
            )

        # 3. Enforce per-workflow call budget
        if budget_tracker is not None:
            used = budget_tracker.get("used", 0)
            limit = budget_tracker.get("limit", 8)
            if used >= limit:
                return LLMCallResult(
                    success=False,
                    mode_used="RULES",
                    error=f"LLM call budget reached ({used}/{limit}); using deterministic RULES.",
                )
            budget_tracker["used"] = used + 1

        # 4. Call google-genai SDK with timeout and at most 1 retry
        try:
            from google import genai
        except Exception as exc:
            return LLMCallResult(
                success=False,
                mode_used="RULES",
                error=f"google-genai SDK unavailable: {exc}",
            )

        last_err = ""
        for attempt in range(2):
            try:
                client = genai.Client(
                    api_key=self.api_key,
                    http_options={"timeout": self.timeout_seconds},
                )
                interaction = client.interactions.create(
                    model=self.model_name,
                    input=f"{prompt}\n\nCONTEXT JSON:\n{json.dumps(context, default=str)}",
                    response_format={
                        "type": "text",
                        "mime_type": "application/json",
                        "schema": schema_cls.model_json_schema(),
                    },
                )
                raw_text = getattr(interaction, "output_text", None) or ""
                parsed = schema_cls.model_validate_json(raw_text).model_dump()
                self._memory_cache[req_hash] = parsed
                self._save_replay_entry(req_hash, self.model_name, parsed)
                return LLMCallResult(
                    success=True,
                    mode_used="HYBRID",
                    model_name=self.model_name,
                    data=parsed,
                    cached=False,
                )
            except Exception as exc:
                last_err = str(exc)
                continue

        return LLMCallResult(
            success=False,
            mode_used="RULES",
            model_name=self.model_name,
            error=f"Live LLM call failed after retry ({last_err}); fell back to RULES.",
        )


_PROVIDER = LLMProvider()


def get_llm_provider() -> LLMProvider:
    return _PROVIDER

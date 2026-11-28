from __future__ import annotations

import os
import sqlite3
import threading
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv

from app.core.models import WorkspaceState

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent.parent
load_dotenv(PROJECT_ROOT / ".env", override=False)
load_dotenv(override=False)


class StateStore(ABC):
    @abstractmethod
    def get(self, session_id: str) -> Optional[WorkspaceState]:
        raise NotImplementedError

    @abstractmethod
    def save(self, state: WorkspaceState) -> None:
        raise NotImplementedError

    @abstractmethod
    def delete(self, session_id: str) -> None:
        raise NotImplementedError

    @abstractmethod
    def list_sessions(self) -> list[str]:
        raise NotImplementedError

    @abstractmethod
    def session_lock(self, session_id: str) -> threading.RLock:
        raise NotImplementedError


class MemoryStateStore(StateStore):
    def __init__(self) -> None:
        self._data: dict[str, str] = {}
        self._locks: dict[str, threading.RLock] = {}
        self._meta_lock = threading.Lock()

    def session_lock(self, session_id: str) -> threading.RLock:
        with self._meta_lock:
            if session_id not in self._locks:
                self._locks[session_id] = threading.RLock()
            return self._locks[session_id]

    def get(self, session_id: str) -> Optional[WorkspaceState]:
        raw = self._data.get(session_id)
        if raw is None:
            return None
        return WorkspaceState.model_validate_json(raw)

    def save(self, state: WorkspaceState) -> None:
        self._data[state.session_id] = state.model_dump_json()

    def delete(self, session_id: str) -> None:
        self._data.pop(session_id, None)

    def list_sessions(self) -> list[str]:
        return sorted(self._data.keys())


class SQLiteStateStore(StateStore):
    """SQLite-backed workspace persistence keyed by session_id."""

    def __init__(self, db_path: str = "./data/sentinel.db") -> None:
        self.db_path = db_path
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._locks: dict[str, threading.RLock] = {}
        self._meta_lock = threading.Lock()
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.execute("PRAGMA journal_mode=WAL;")
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS workspaces (
                    session_id TEXT PRIMARY KEY,
                    state_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                """
            )
            conn.commit()

    def session_lock(self, session_id: str) -> threading.RLock:
        with self._meta_lock:
            if session_id not in self._locks:
                self._locks[session_id] = threading.RLock()
            return self._locks[session_id]

    def get(self, session_id: str) -> Optional[WorkspaceState]:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT state_json FROM workspaces WHERE session_id = ?",
                (session_id,),
            ).fetchone()
        if row is None:
            return None
        return WorkspaceState.model_validate_json(row[0])

    def save(self, state: WorkspaceState) -> None:
        payload = state.model_dump_json()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO workspaces (session_id, state_json, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(session_id) DO UPDATE SET
                    state_json = excluded.state_json,
                    updated_at = excluded.updated_at;
                """,
                (state.session_id, payload, state.last_updated),
            )
            conn.commit()

    def delete(self, session_id: str) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM workspaces WHERE session_id = ?", (session_id,))
            conn.commit()

    def list_sessions(self) -> list[str]:
        with self._connect() as conn:
            rows = conn.execute("SELECT session_id FROM workspaces ORDER BY session_id").fetchall()
        return [r[0] for r in rows]


def build_state_store() -> StateStore:
    backend = os.getenv("SENTINEL_STORAGE_BACKEND", "sqlite").lower().strip()
    if backend == "memory":
        return MemoryStateStore()
    db_path = os.getenv("SENTINEL_SQLITE_PATH", "./data/sentinel.db")
    try:
        return SQLiteStateStore(db_path=db_path)
    except Exception:
        return MemoryStateStore()

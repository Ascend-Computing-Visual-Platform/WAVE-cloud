"""LangGraph SQLite checkpointer (persistent connection)."""

from __future__ import annotations

import sqlite3
from functools import lru_cache
from pathlib import Path

from langgraph.checkpoint.sqlite import SqliteSaver

from app.config import get_settings
from app.storage_local import ensure_data_dirs


@lru_cache
def get_checkpointer() -> SqliteSaver:
    ensure_data_dirs()
    settings = get_settings()
    path = Path(settings.copilot_checkpoint_path())
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), check_same_thread=False)
    return SqliteSaver(conn)

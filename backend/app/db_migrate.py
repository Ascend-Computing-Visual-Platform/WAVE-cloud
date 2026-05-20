"""Lightweight SQLite schema alignment for dev volumes (create_all does not ALTER)."""

from __future__ import annotations

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

from app.database import Base
from app.db_models import Project, SavedWorkflow, Workspace, WorkspaceMember
from app.logging import get_logger

logger = get_logger("app.db_migrate")

_WORKSPACE_TABLES_DROP_ORDER = (
    "projects",
    "saved_workflows",
    "workspace_members",
    "workspaces",
)


def _workspace_columns(engine: Engine) -> set[str]:
    insp = inspect(engine)
    if not insp.has_table("workspaces"):
        return set()
    return {c["name"] for c in insp.get_columns("workspaces")}


def _needs_workspace_rebuild(cols: set[str]) -> bool:
    if not cols:
        return False
    expected = {"id", "name", "slug", "plan", "owner_id", "created_at"}
    if expected.issubset(cols):
        return False
    # Legacy schema from older branches used display_name + int id, no name/plan.
    if "display_name" in cols or "name" not in cols or "plan" not in cols:
        return True
    return False


def ensure_workspace_schema(engine: Engine) -> None:
    """Recreate workspace-related tables when an old Docker volume schema is detected."""
    cols = _workspace_columns(engine)
    if not _needs_workspace_rebuild(cols):
        return

    logger.warning(
        "legacy_workspace_schema_detected",
        columns=sorted(cols),
        action="drop_and_recreate_workspace_tables",
    )

    with engine.begin() as conn:
        conn.execute(text("PRAGMA foreign_keys=OFF"))
        for table in _WORKSPACE_TABLES_DROP_ORDER:
            conn.execute(text(f"DROP TABLE IF EXISTS {table}"))
        conn.execute(text("PRAGMA foreign_keys=ON"))

    Base.metadata.create_all(
        bind=engine,
        tables=[
            Workspace.__table__,
            WorkspaceMember.__table__,
            Project.__table__,
            SavedWorkflow.__table__,
        ],
    )
    logger.info("workspace_schema_recreated")

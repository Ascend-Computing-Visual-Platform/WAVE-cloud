"""Lightweight SQLite schema alignment for dev volumes (create_all does not ALTER)."""

from __future__ import annotations

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

from app.database import Base
from app.db_models import (
    Project,
    SavedWorkflow,
    Workspace,
    WorkspaceMember,
)
from app.logging import get_logger

logger = get_logger("app.db_migrate")

_WORKSPACE_TABLES_DROP_ORDER = (
    "projects",
    "saved_workflows",
    "workspace_members",
    "workspaces",
)


def _table_columns(engine: Engine, table: str) -> set[str]:
    insp = inspect(engine)
    if not insp.has_table(table):
        return set()
    return {c["name"] for c in insp.get_columns(table)}


def _workspace_columns(engine: Engine) -> set[str]:
    return _table_columns(engine, "workspaces")


def _needs_workspace_rebuild(cols: set[str]) -> bool:
    if not cols:
        return False
    # New schema: has display_name, slug, owner_id, visibility, etc.
    new_expected = {"id", "display_name", "slug", "owner_id"}
    if new_expected.issubset(cols):
        return False
    # Old schema with name/plan columns (pre-migration)
    if "name" in cols and "plan" in cols:
        return True
    # Any other unknown schema
    return True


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


# Columns added to training_jobs after the initial schema
_TRAINING_JOB_MISSING_COLUMNS = {
    "config_json": "TEXT",
    "metrics_snapshot_json": "TEXT",
}

# Columns added to saved_workflows after the initial schema
_SAVED_WORKFLOW_MISSING_COLUMNS = {
    "url_slug": "VARCHAR(256)",
}


def ensure_training_jobs_schema(engine: Engine) -> None:
    """Add missing columns to training_jobs table (SQLite ALTER TABLE ADD COLUMN)."""
    cols = _table_columns(engine, "training_jobs")
    if not cols:
        return

    missing = {
        col: dtype
        for col, dtype in _TRAINING_JOB_MISSING_COLUMNS.items()
        if col not in cols
    }
    if not missing:
        return

    with engine.begin() as conn:
        for col, dtype in missing.items():
            logger.warning(
                "adding_column",
                table="training_jobs",
                column=col,
                action="ALTER TABLE ADD COLUMN",
            )
            conn.execute(text(f"ALTER TABLE training_jobs ADD COLUMN {col} {dtype}"))

    logger.info("training_jobs_schema_updated", added_columns=list(missing.keys()))


def ensure_saved_workflows_schema(engine: Engine) -> None:
    """Add missing columns to saved_workflows table (SQLite ALTER TABLE ADD COLUMN)."""
    cols = _table_columns(engine, "saved_workflows")
    if not cols:
        return

    missing = {
        col: dtype
        for col, dtype in _SAVED_WORKFLOW_MISSING_COLUMNS.items()
        if col not in cols
    }
    if not missing:
        return

    with engine.begin() as conn:
        for col, dtype in missing.items():
            logger.warning(
                "adding_column",
                table="saved_workflows",
                column=col,
                action="ALTER TABLE ADD COLUMN",
            )
            conn.execute(text(f"ALTER TABLE saved_workflows ADD COLUMN {col} {dtype}"))
        # Populate url_slug for existing rows that have NULL
        conn.execute(
            text(
                "UPDATE saved_workflows SET url_slug = hex(randomblob(8)) WHERE url_slug IS NULL"
            )
        )

    logger.info("saved_workflows_schema_updated", added_columns=list(missing.keys()))

"""Lightweight startup schema alignment (create_all does not ALTER existing tables)."""

from __future__ import annotations

from sqlalchemy import DateTime, inspect, text
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.types import TypeEngine

from app.database import Base
from app.db_models import (
    CommunityReply,
    CommunityThread,
    MarketplaceAsset,
    MarketplaceSave,
    Project,
    ResourceFile,
    SavedWorkflow,
    SystemLog,
    Workspace,
    WorkspaceMember,
    WorkspaceTierConfig,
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


def _add_column(
    conn: Connection,
    table: str,
    column: str,
    definition: str | TypeEngine,
    constraints: str = "",
) -> None:
    """Compile portable types; tolerate PostgreSQL workers racing to add columns.

    String definitions and constraints are internal constants, never user input.
    """
    if isinstance(definition, TypeEngine):
        definition = definition.compile(dialect=conn.dialect)
    quote = conn.dialect.identifier_preparer.quote
    if_missing = "IF NOT EXISTS " if conn.dialect.name == "postgresql" else ""
    conn.execute(
        text(
            f"ALTER TABLE {quote(table)} ADD COLUMN {if_missing}{quote(column)} "
            f"{definition} {constraints}"
        )
    )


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

    if engine.dialect.name != "sqlite":
        raise RuntimeError(
            "Legacy workspace schema requires an explicit database migration; "
            "automatic workspace rebuild is supported only for SQLite dev volumes."
        )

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
    "remote_job_id": "VARCHAR(256)",
    "accelerator": "VARCHAR(128)",
    "wave_project_id": "INTEGER",
    "wave_version_id": "VARCHAR(64)",
    "team_id": "INTEGER",
    "experiment_id": "VARCHAR(128)",
    "release_id": "VARCHAR(128)",
    "stats_storage_key": "VARCHAR(1024)",
    "started_at": DateTime(timezone=True),
    "finished_at": DateTime(timezone=True),
    "queue_duration_ms": "INTEGER",
    "training_duration_ms": "INTEGER",
    "total_duration_ms": "INTEGER",
    "stats_upload_error": "TEXT",
}

# Columns added to saved_workflows after the initial schema
_SAVED_WORKFLOW_MISSING_COLUMNS = {
    "folder_id": "INTEGER",
    "url_slug": "VARCHAR(256)",
    "deleted_at": DateTime(timezone=True),
    "workspace_id": "INTEGER",
}


def ensure_training_jobs_schema(engine: Engine) -> None:
    """Add missing columns to training_jobs using the target database's types."""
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
            _add_column(conn, "training_jobs", col, dtype)

    logger.info("training_jobs_schema_updated", added_columns=list(missing.keys()))


def ensure_datasets_schema(engine: Engine) -> None:
    """Add post-initial-schema linkage columns to datasets."""
    cols = _table_columns(engine, "datasets")
    if not cols or "team_id" in cols:
        return
    with engine.begin() as conn:
        logger.warning(
            "adding_column",
            table="datasets",
            column="team_id",
            action="ALTER TABLE ADD COLUMN",
        )
        _add_column(conn, "datasets", "team_id", "INTEGER")
    logger.info("datasets_schema_updated", added_columns=["team_id"])


_ANNOTATION_TASK_MISSING_COLUMNS = {
    "assigned_to": "INTEGER",
    "assigned_by": "INTEGER",
    "assigned_at": DateTime(timezone=True),
    "reviewer_id": "INTEGER",
    "review_status": "VARCHAR(32)",
    "review_notes": "TEXT",
    "reviewed_at": DateTime(timezone=True),
}


def ensure_annotation_tasks_schema(engine: Engine) -> None:
    """Add assignment and review columns to legacy annotation task tables."""
    cols = _table_columns(engine, "annotation_tasks")
    if not cols:
        return
    missing = {
        column: data_type
        for column, data_type in _ANNOTATION_TASK_MISSING_COLUMNS.items()
        if column not in cols
    }
    if not missing:
        return
    with engine.begin() as conn:
        for column, data_type in missing.items():
            logger.warning(
                "adding_column",
                table="annotation_tasks",
                column=column,
                action="ALTER TABLE ADD COLUMN",
            )
            _add_column(conn, "annotation_tasks", column, data_type)
    logger.info(
        "annotation_tasks_schema_updated",
        added_columns=list(missing),
    )


def ensure_saved_workflows_schema(engine: Engine) -> None:
    """Add missing columns to saved_workflows and backfill public slugs."""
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
            _add_column(conn, "saved_workflows", col, dtype)
        # Populate url_slug for existing rows that have NULL.
        if engine.dialect.name == "postgresql":
            slug_expression = "md5(random()::text || clock_timestamp()::text)"
        else:
            slug_expression = "hex(randomblob(8))"
        conn.execute(
            text(
                "UPDATE saved_workflows "
                f"SET url_slug = {slug_expression} WHERE url_slug IS NULL"
            )
        )

    logger.info("saved_workflows_schema_updated", added_columns=list(missing.keys()))


def ensure_project_collaborators_schema(engine: Engine) -> None:
    """Align project_collaborators with db_models (Alembic uses added_at, not created_at)."""
    cols = _table_columns(engine, "project_collaborators")
    if not cols:
        return

    with engine.begin() as conn:
        if "created_at" in cols and "added_at" not in cols:
            logger.warning(
                "renaming_column",
                table="project_collaborators",
                from_column="created_at",
                to_column="added_at",
            )
            conn.execute(
                text(
                    "ALTER TABLE project_collaborators "
                    "RENAME COLUMN created_at TO added_at"
                )
            )
        elif "added_at" not in cols:
            logger.warning(
                "adding_column",
                table="project_collaborators",
                column="added_at",
            )
            _add_column(
                conn,
                "project_collaborators",
                "added_at",
                DateTime(timezone=True),
                "DEFAULT (CURRENT_TIMESTAMP) NOT NULL",
            )


_PROJECT_PREVIEW_MISSING_COLUMNS = {
    "label_config_xml": "TEXT",
    "preview_default_image_key": "VARCHAR(512)",
}


def ensure_project_preview_schema(engine: Engine) -> None:
    """Add preview-related columns to projects table."""
    cols = _table_columns(engine, "projects")
    if not cols:
        return

    missing = {
        col: dtype
        for col, dtype in _PROJECT_PREVIEW_MISSING_COLUMNS.items()
        if col not in cols
    }
    if not missing:
        return

    with engine.begin() as conn:
        for col, dtype in missing.items():
            logger.warning(
                "adding_column",
                table="projects",
                column=col,
                action="ALTER TABLE ADD COLUMN",
            )
            _add_column(conn, "projects", col, dtype)

    logger.info("project_preview_schema_updated", added_columns=list(missing.keys()))


_PROJECT_TRASH_MISSING_COLUMNS = {
    "original_folder_path": "TEXT",
}

_PROJECT_FOLDER_TRASH_MISSING_COLUMNS = {
    "deleted_at": DateTime(timezone=True),
    "deleted_by": "INTEGER",
}


def ensure_project_trash_schema(engine: Engine) -> None:
    """Add trash/restore columns for projects and project_folders."""
    project_cols = _table_columns(engine, "projects")
    if project_cols:
        missing = {
            col: dtype
            for col, dtype in _PROJECT_TRASH_MISSING_COLUMNS.items()
            if col not in project_cols
        }
        if missing:
            with engine.begin() as conn:
                for col, dtype in missing.items():
                    logger.warning(
                        "adding_column",
                        table="projects",
                        column=col,
                        action="ALTER TABLE ADD COLUMN",
                    )
                    _add_column(conn, "projects", col, dtype)
            logger.info(
                "project_trash_schema_updated", added_columns=list(missing.keys())
            )

    folder_cols = _table_columns(engine, "project_folders")
    if folder_cols:
        missing = {
            col: dtype
            for col, dtype in _PROJECT_FOLDER_TRASH_MISSING_COLUMNS.items()
            if col not in folder_cols
        }
        if missing:
            with engine.begin() as conn:
                for col, dtype in missing.items():
                    logger.warning(
                        "adding_column",
                        table="project_folders",
                        column=col,
                        action="ALTER TABLE ADD COLUMN",
                    )
                    _add_column(conn, "project_folders", col, dtype)
            logger.info(
                "project_folder_trash_schema_updated",
                added_columns=list(missing.keys()),
            )


def ensure_tier_schema(engine: Engine) -> None:
    """Add plan_tier to workspaces and create workspace_tier_config if needed."""
    ws_cols = _table_columns(engine, "workspaces")
    if ws_cols and "plan_tier" not in ws_cols:
        with engine.begin() as conn:
            _add_column(
                conn,
                "workspaces",
                "plan_tier",
                "VARCHAR(32) DEFAULT 'standard' NOT NULL",
            )
        logger.info("workspaces_plan_tier_added")

    if not inspect(engine).has_table("workspace_tier_config"):
        Base.metadata.create_all(bind=engine, tables=[WorkspaceTierConfig.__table__])
        logger.info("workspace_tier_config_table_created")

    if not _table_columns(engine, "workspaces"):
        return

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO workspace_tier_config (
                    workspace_id,
                    copilot_llm_provider,
                    audit_log_enabled,
                    audit_log_retention_days,
                    audit_log_immutable,
                    obs_sts_enabled,
                    obs_sts_token_ttl_seconds,
                    byok_kms_key_id,
                    dedicated_queue_enabled
                )
                SELECT
                    w.id,
                    CASE WHEN COALESCE(w.plan_tier, 'standard') = 'business'
                         THEN 'local' ELSE 'external' END,
                    CASE WHEN COALESCE(w.plan_tier, 'standard') = 'business'
                         THEN TRUE ELSE FALSE END,
                    90,
                    TRUE,
                    CASE WHEN COALESCE(w.plan_tier, 'standard') = 'business'
                         THEN TRUE ELSE FALSE END,
                    900,
                    NULL,
                    FALSE
                FROM workspaces w
                WHERE NOT EXISTS (
                    SELECT 1 FROM workspace_tier_config c
                    WHERE c.workspace_id = w.id
                )
                """
            )
        )
    logger.info("workspace_tier_config_backfill_done")


def ensure_system_logs_schema(engine: Engine) -> None:
    """Create system_logs table when upgrading an existing Docker volume."""
    if inspect(engine).has_table("system_logs"):
        return
    Base.metadata.create_all(bind=engine, tables=[SystemLog.__table__])
    logger.info("system_logs_table_created")


def ensure_marketplace_schema(engine: Engine) -> None:
    """Create marketplace and community tables for existing dev volumes."""
    tables = [
        MarketplaceAsset.__table__,
        MarketplaceSave.__table__,
        CommunityThread.__table__,
        CommunityReply.__table__,
    ]
    insp = inspect(engine)
    missing = [table for table in tables if not insp.has_table(table.name)]
    if not missing:
        return
    Base.metadata.create_all(bind=engine, tables=missing)
    logger.info("marketplace_schema_updated", tables=[table.name for table in missing])


def ensure_resource_files_schema(engine: Engine) -> None:
    """Create unified resource file ledger for existing dev volumes."""
    if inspect(engine).has_table("resource_files"):
        return
    Base.metadata.create_all(bind=engine, tables=[ResourceFile.__table__])
    logger.info("resource_files_table_created")


def ensure_project_versions_schema(engine: Engine) -> None:
    """Create project_versions table when upgrading an existing Docker volume."""
    if inspect(engine).has_table("project_versions"):
        return
    from app.db_models import ProjectVersion

    Base.metadata.create_all(bind=engine, tables=[ProjectVersion.__table__])
    logger.info("project_versions_table_created")


# Columns added to dataset_images after the initial schema
_DATASET_IMAGE_MISSING_COLUMNS = {
    "tags_json": "TEXT",
    "meta_json": "TEXT",
    "split": "VARCHAR(32)",
    "is_empty": "BOOLEAN DEFAULT FALSE",
}


def ensure_dataset_images_schema(engine: Engine) -> None:
    """Add tags/metadata/split/is_empty columns to dataset_images table."""
    cols = _table_columns(engine, "dataset_images")
    if not cols:
        return

    missing = {
        col: dtype
        for col, dtype in _DATASET_IMAGE_MISSING_COLUMNS.items()
        if col not in cols
    }
    if not missing:
        return

    with engine.begin() as conn:
        for col, dtype in missing.items():
            logger.warning(
                "adding_column",
                table="dataset_images",
                column=col,
                action="ALTER TABLE ADD COLUMN",
            )
            _add_column(conn, "dataset_images", col, dtype)

    logger.info("dataset_images_schema_updated", added_columns=list(missing.keys()))


def ensure_user_preferences_schema(engine: Engine) -> None:
    """Create user_preferences table when upgrading an existing Docker volume."""
    if inspect(engine).has_table("user_preferences"):
        return
    from app.db_models import UserPreference

    Base.metadata.create_all(bind=engine, tables=[UserPreference.__table__])


def ensure_deploy_api_keys_schema(engine: Engine) -> None:
    """Create deploy_api_keys table when upgrading."""
    if inspect(engine).has_table("deploy_api_keys"):
        return
    from app.db_models import DeployApiKey

    Base.metadata.create_all(bind=engine, tables=[DeployApiKey.__table__])
    logger.info("deploy_api_keys_table_created")


def ensure_user_lockout_schema(engine: Engine) -> None:
    """Add failed_login_attempts and locked_until to users table."""
    cols = _table_columns(engine, "users")
    if not cols:
        return

    missing = {}
    if "failed_login_attempts" not in cols:
        missing["failed_login_attempts"] = "INTEGER DEFAULT 0"
    if "locked_until" not in cols:
        missing["locked_until"] = DateTime(timezone=True)

    if not missing:
        return

    with engine.begin() as conn:
        for col, dtype in missing.items():
            logger.warning(
                "adding_column",
                table="users",
                column=col,
                action="ALTER TABLE ADD COLUMN",
            )
            _add_column(conn, "users", col, dtype)

    logger.info("user_lockout_schema_updated", added_columns=list(missing.keys()))


def ensure_billing_schema(engine: Engine) -> None:
    """Create subscriptions, prepaid_packs, invoices tables when upgrading."""
    tables = {
        "subscriptions": "Subscription",
        "prepaid_packs": "PrepaidPack",
        "invoices": "Invoice",
    }
    for table_name, model_name in tables.items():
        if inspect(engine).has_table(table_name):
            continue
        from app import db_models

        model = getattr(db_models, model_name, None)
        if model is None:
            continue
        Base.metadata.create_all(bind=engine, tables=[model.__table__])
        logger.info("billing_table_created", table=table_name)


_VELA_SESSION_MISSING_COLUMNS = {
    "workspace_id": "INTEGER",
    "project_id": "INTEGER",
    "llm_provider": "VARCHAR(64)",
    "llm_model": "VARCHAR(128)",
    "selected_skill": "VARCHAR(128)",
    "degraded_mode": "BOOLEAN DEFAULT 0 NOT NULL",
}

_VELA_PROPOSAL_MISSING_COLUMNS = {
    "owner_id": "INTEGER",
    "workspace_id": "INTEGER",
    "project_id": "INTEGER",
    "risk_tier": "INTEGER DEFAULT 2 NOT NULL",
    "request_source": "VARCHAR(32) DEFAULT 'builtin' NOT NULL",
    "idempotency_key": "VARCHAR(128)",
    "execution_result_json": "TEXT",
    "error_message": "TEXT",
    "resolved_by": "INTEGER",
    "resolved_at": "DATETIME",
    "executed_at": "DATETIME",
}


def ensure_vela_schema(engine: Engine) -> None:
    """Keep existing SQLite dev volumes usable before Alembic is run.

    Production databases must use the Alembic migration. This helper only adds
    columns/indexes that ``create_all`` cannot add to an existing local SQLite
    file; it intentionally does not perform the legacy data migration.
    """

    if engine.dialect.name != "sqlite":
        return
    changes: dict[str, list[str]] = {}
    for table, definitions in (
        ("copilot_sessions", _VELA_SESSION_MISSING_COLUMNS),
        ("copilot_pending_actions", _VELA_PROPOSAL_MISSING_COLUMNS),
    ):
        columns = _table_columns(engine, table)
        if not columns:
            continue
        missing = {
            column: data_type
            for column, data_type in definitions.items()
            if column not in columns
        }
        if not missing:
            continue
        with engine.begin() as connection:
            for column, data_type in missing.items():
                connection.execute(
                    text(f"ALTER TABLE {table} ADD COLUMN {column} {data_type}")
                )
        changes[table] = list(missing)

    model_columns = _table_columns(engine, "model_files")
    if model_columns and "wave_project_id" not in model_columns:
        with engine.begin() as connection:
            connection.execute(
                text("ALTER TABLE model_files ADD COLUMN wave_project_id INTEGER")
            )
        changes["model_files"] = ["wave_project_id"]

    for table, definitions in (
        (
            "agent_sessions",
            {"title": "VARCHAR(256)", "messages_json": "TEXT"},
        ),
        (
            "agent_action_proposals",
            {"command_id": "VARCHAR(64)"},
        ),
    ):
        columns = _table_columns(engine, table)
        if not columns:
            continue
        missing = {
            column: data_type
            for column, data_type in definitions.items()
            if column not in columns
        }
        if not missing:
            continue
        with engine.begin() as connection:
            for column, data_type in missing.items():
                connection.execute(
                    text(f"ALTER TABLE {table} ADD COLUMN {column} {data_type}")
                )
        changes[table] = list(missing)

    with engine.begin() as connection:
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_copilot_sessions_workspace_id "
                "ON copilot_sessions (workspace_id)"
            )
        )
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_copilot_sessions_project_id "
                "ON copilot_sessions (project_id)"
            )
        )
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS "
                "ix_copilot_pending_actions_owner_id "
                "ON copilot_pending_actions (owner_id)"
            )
        )
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS "
                "ix_copilot_pending_actions_workspace_id "
                "ON copilot_pending_actions (workspace_id)"
            )
        )
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS "
                "ix_copilot_pending_actions_project_id "
                "ON copilot_pending_actions (project_id)"
            )
        )
        connection.execute(
            text(
                "CREATE UNIQUE INDEX IF NOT EXISTS "
                "ix_copilot_pending_actions_idempotency_key "
                "ON copilot_pending_actions (idempotency_key)"
            )
        )
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_model_files_wave_project_id "
                "ON model_files (wave_project_id)"
            )
        )
    if changes:
        logger.info("vela_dev_schema_updated", changes=changes)

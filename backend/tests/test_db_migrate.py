from __future__ import annotations

from sqlalchemy import create_engine, text

from app.database import engine
from app.db_migrate import (
    ensure_annotation_tasks_schema,
    ensure_datasets_schema,
    ensure_project_trash_schema,
    ensure_saved_workflows_schema,
    ensure_training_jobs_schema,
    ensure_workspace_schema,
    _table_columns,
    _workspace_columns,
)


def test_ensure_annotation_tasks_schema_adds_collaboration_columns() -> None:
    isolated_engine = create_engine("sqlite://")
    with isolated_engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE annotation_tasks (
                    id VARCHAR(64) PRIMARY KEY,
                    dataset_id VARCHAR(64) NOT NULL,
                    image_id VARCHAR(64) NOT NULL,
                    status VARCHAR(32) NOT NULL
                )
                """
            )
        )

    ensure_annotation_tasks_schema(isolated_engine)

    columns = _table_columns(isolated_engine, "annotation_tasks")
    assert {
        "assigned_to",
        "assigned_by",
        "assigned_at",
        "reviewer_id",
        "review_status",
        "review_notes",
        "reviewed_at",
    }.issubset(columns)


def test_ensure_datasets_schema_adds_team_link() -> None:
    isolated_engine = create_engine("sqlite://")
    with isolated_engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE datasets (
                    id VARCHAR(64) PRIMARY KEY,
                    owner_id INTEGER NOT NULL,
                    name VARCHAR(256) NOT NULL
                )
                """
            )
        )

    ensure_datasets_schema(isolated_engine)

    assert "team_id" in _table_columns(isolated_engine, "datasets")


def test_ensure_training_jobs_schema_adds_project_and_team_links() -> None:
    isolated_engine = create_engine("sqlite://")
    with isolated_engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE training_jobs (
                    id VARCHAR(64) PRIMARY KEY,
                    owner_id INTEGER NOT NULL,
                    name VARCHAR(256) NOT NULL,
                    status VARCHAR(32) NOT NULL,
                    mode VARCHAR(16) NOT NULL
                )
                """
            )
        )

    ensure_training_jobs_schema(isolated_engine)

    columns = _table_columns(isolated_engine, "training_jobs")
    assert {"wave_project_id", "wave_version_id", "team_id"}.issubset(columns)


def test_rebuilds_legacy_workspace_table() -> None:
    """Legacy schema (name/plan) should be detected and rebuilt to new schema (display_name)."""
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS projects"))
        conn.execute(text("DROP TABLE IF EXISTS workspace_members"))
        conn.execute(text("DROP TABLE IF EXISTS workspaces"))
        conn.execute(
            text(
                """
                CREATE TABLE workspaces (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name VARCHAR(256),
                    slug VARCHAR(128) UNIQUE,
                    plan VARCHAR(64),
                    owner_id INTEGER
                )
                """
            )
        )

    cols = _workspace_columns(engine)
    assert "name" in cols
    assert "plan" in cols
    assert "display_name" not in cols

    ensure_workspace_schema(engine)

    cols = _workspace_columns(engine)
    assert "display_name" in cols
    assert "name" not in cols
    assert "plan" not in cols


def test_ensure_project_trash_schema_adds_missing_columns() -> None:
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS projects"))
        conn.execute(
            text(
                """
                CREATE TABLE projects (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    workspace_id INTEGER NOT NULL,
                    slug VARCHAR(128) NOT NULL,
                    name VARCHAR(256) NOT NULL
                )
                """
            )
        )
        conn.execute(text("DROP TABLE IF EXISTS project_folders"))
        conn.execute(
            text(
                """
                CREATE TABLE project_folders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    workspace_id INTEGER NOT NULL,
                    name VARCHAR(256) NOT NULL
                )
                """
            )
        )

    assert "original_folder_path" not in _table_columns(engine, "projects")
    assert "deleted_at" not in _table_columns(engine, "project_folders")

    ensure_project_trash_schema(engine)

    assert "original_folder_path" in _table_columns(engine, "projects")
    assert "deleted_at" in _table_columns(engine, "project_folders")
    assert "deleted_by" in _table_columns(engine, "project_folders")


def test_ensure_saved_workflows_schema_adds_folder_id() -> None:
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS saved_workflows"))
        conn.execute(
            text(
                """
                CREATE TABLE saved_workflows (
                    id VARCHAR(64) PRIMARY KEY,
                    owner_id INTEGER NOT NULL,
                    project_id INTEGER,
                    url_slug VARCHAR(256),
                    name VARCHAR(256),
                    definition_json TEXT NOT NULL,
                    updated_at DATETIME,
                    created_at DATETIME,
                    deleted_at DATETIME
                )
                """
            )
        )

    assert "folder_id" not in _table_columns(engine, "saved_workflows")

    ensure_saved_workflows_schema(engine)

    assert "folder_id" in _table_columns(engine, "saved_workflows")

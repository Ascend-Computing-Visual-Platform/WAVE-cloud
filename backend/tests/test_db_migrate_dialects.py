"""Exercise startup alignment against populated legacy tables, not just Alembic."""

from __future__ import annotations

import asyncio
import os
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from threading import Barrier
from uuid import uuid4

import pytest
from sqlalchemy import DateTime, create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.schema import CreateSchema, DropSchema

from app import db_migrate


@pytest.fixture(params=["sqlite", "postgresql"])
def schema_engine(request):
    if request.param == "sqlite":
        engine = create_engine("sqlite://")
        try:
            yield engine
        finally:
            engine.dispose()
        return

    url = os.getenv("WAVE_TEST_SCHEMA_POSTGRES_URL")
    if not url:
        pytest.skip("WAVE_TEST_SCHEMA_POSTGRES_URL is not configured")
    admin = create_engine(url)
    schema = f"startup_test_{uuid4().hex}"
    with admin.begin() as conn:
        conn.execute(CreateSchema(schema))
    engine = create_engine(url, connect_args={"options": f"-csearch_path={schema}"})
    try:
        yield engine
    finally:
        engine.dispose()
        with admin.begin() as conn:
            conn.execute(DropSchema(schema, cascade=True))
        admin.dispose()


@pytest.mark.parametrize(
    "table,align,timestamps",
    [
        (
            "training_jobs",
            db_migrate.ensure_training_jobs_schema,
            ["started_at", "finished_at"],
        ),
        ("saved_workflows", db_migrate.ensure_saved_workflows_schema, ["deleted_at"]),
        (
            "annotation_tasks",
            db_migrate.ensure_annotation_tasks_schema,
            ["assigned_at", "reviewed_at"],
        ),
        ("project_folders", db_migrate.ensure_project_trash_schema, ["deleted_at"]),
        ("users", db_migrate.ensure_user_lockout_schema, ["locked_until"]),
        ("dataset_images", db_migrate.ensure_dataset_images_schema, []),
    ],
)
def test_legacy_rows_survive_alignment_and_restart(
    schema_engine, table, align, timestamps
):
    with schema_engine.begin() as conn:
        conn.execute(text(f"CREATE TABLE {table} (id INTEGER PRIMARY KEY)"))
        conn.execute(text(f"INSERT INTO {table} (id) VALUES (1)"))

    align(schema_engine)
    columns = {
        column["name"]: column for column in inspect(schema_engine).get_columns(table)
    }
    instant = datetime(2026, 11, 19, 12, 30, tzinfo=timezone.utc)
    with schema_engine.begin() as conn:
        for column in timestamps:
            assert isinstance(columns[column]["type"], DateTime)
            if schema_engine.dialect.name == "postgresql":
                assert columns[column]["type"].timezone
            assert (
                conn.scalar(text(f"SELECT {column} FROM {table} WHERE id = 1")) is None
            )
            conn.execute(
                text(f"UPDATE {table} SET {column} = :instant WHERE id = 1"),
                {"instant": instant},
            )

    align(schema_engine)
    with schema_engine.begin() as conn:
        assert conn.scalar(text(f"SELECT COUNT(*) FROM {table}")) == 1
        for column in timestamps:
            value = conn.scalar(text(f"SELECT {column} FROM {table} WHERE id = 1"))
            assert value is not None
            if schema_engine.dialect.name == "postgresql":
                assert value == instant
        if table == "saved_workflows":
            assert conn.scalar(
                text("SELECT url_slug FROM saved_workflows WHERE id = 1")
            )
        if table == "users":
            assert conn.scalar(text("SELECT failed_login_attempts FROM users")) == 0
        if table == "dataset_images":
            value = conn.scalar(
                text("SELECT is_empty FROM dataset_images WHERE id = 1")
            )
            assert value is not None and not value
            conn.execute(text("INSERT INTO dataset_images (id) VALUES (2)"))
            value = conn.scalar(
                text("SELECT is_empty FROM dataset_images WHERE id = 2")
            )
            assert value is not None and not value


@pytest.mark.parametrize("legacy_timestamp", [True, False])
def test_project_collaborator_timestamp_alignment(schema_engine, legacy_timestamp):
    time_type = DateTime(timezone=True).compile(dialect=schema_engine.dialect)
    with schema_engine.begin() as conn:
        conn.execute(
            text("CREATE TABLE project_collaborators (id INTEGER PRIMARY KEY)")
        )
        if legacy_timestamp:
            conn.execute(
                text(
                    f"ALTER TABLE project_collaborators ADD COLUMN created_at {time_type}"
                )
            )
            conn.execute(
                text("INSERT INTO project_collaborators VALUES (1, CURRENT_TIMESTAMP)")
            )
        elif schema_engine.dialect.name == "postgresql":
            # PostgreSQL can add a nonconstant default to an already populated table.
            conn.execute(text("INSERT INTO project_collaborators (id) VALUES (1)"))
    db_migrate.ensure_project_collaborators_schema(schema_engine)
    db_migrate.ensure_project_collaborators_schema(schema_engine)
    columns = {
        column["name"]
        for column in inspect(schema_engine).get_columns("project_collaborators")
    }
    assert "added_at" in columns
    assert "created_at" not in columns
    with schema_engine.connect() as conn:
        if legacy_timestamp or schema_engine.dialect.name == "postgresql":
            assert (
                conn.scalar(
                    text("SELECT added_at FROM project_collaborators WHERE id = 1")
                )
                is not None
            )


@pytest.mark.parametrize("schema_engine", ["postgresql"], indirect=True)
def test_concurrent_workers_can_add_the_same_columns(schema_engine, monkeypatch):
    with schema_engine.begin() as conn:
        conn.execute(text("CREATE TABLE training_jobs (id INTEGER PRIMARY KEY)"))
    both_inspected = Barrier(2)
    original = db_migrate._table_columns

    def inspect_before_either_worker_alters(engine, table):
        columns = original(engine, table)
        both_inspected.wait(timeout=10)
        return columns

    monkeypatch.setattr(
        db_migrate, "_table_columns", inspect_before_either_worker_alters
    )
    with ThreadPoolExecutor(max_workers=2) as workers:
        futures = [
            workers.submit(db_migrate.ensure_training_jobs_schema, schema_engine)
            for _ in range(2)
        ]
        for future in futures:
            future.result(timeout=20)
    assert {"started_at", "finished_at"}.issubset(
        original(schema_engine, "training_jobs")
    )


@pytest.mark.parametrize("schema_engine", ["postgresql"], indirect=True)
def test_legacy_workspace_requires_migration_without_dropping_data(schema_engine):
    with schema_engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE workspaces (id INTEGER PRIMARY KEY, name TEXT, plan TEXT)"
            )
        )
        conn.execute(
            text("INSERT INTO workspaces VALUES (1, 'preserve me', 'standard')")
        )
    with pytest.raises(RuntimeError, match="explicit database migration"):
        db_migrate.ensure_workspace_schema(schema_engine)
    with schema_engine.connect() as conn:
        assert (
            conn.scalar(text("SELECT name FROM workspaces WHERE id = 1"))
            == "preserve me"
        )


def test_application_lifespan_upgrades_old_schema_and_restarts(
    schema_engine, monkeypatch
):
    from app import main

    main._create_base_tables(schema_engine)
    removed = {
        "training_jobs": ["started_at", "finished_at"],
        "saved_workflows": ["deleted_at"],
        "annotation_tasks": ["assigned_at", "reviewed_at"],
        "project_folders": ["deleted_at"],
        "project_collaborators": ["added_at"],
        "users": ["locked_until"],
        "dataset_images": ["is_empty"],
    }
    with schema_engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO users (id, username, failed_login_attempts) VALUES (1, 'legacy', 0)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO training_jobs (id, owner_id, name, status, mode) "
                "VALUES ('legacy', 1, 'preserve me', 'succeeded', 'local')"
            )
        )
        for table, columns in removed.items():
            for column in columns:
                conn.execute(text(f"ALTER TABLE {table} DROP COLUMN {column}"))

    monkeypatch.setattr(main, "engine", schema_engine)
    monkeypatch.setattr(main, "SessionLocal", sessionmaker(bind=schema_engine))
    for name, value in {
        "VELA_ENABLED": "false",
        "LOG_DB_ENABLED": "false",
        "WAVE_JOB_SYNC_EMBEDDED": "false",
        "WAVE_TRAINING_AGENT_ENABLED": "false",
        "SHARED_TEST_USERNAME": "",
        "SHARED_TEST_PASSWORD": "",
    }.items():
        monkeypatch.setenv(name, value)
    main.get_settings.cache_clear()

    async def start_twice():
        for _ in range(2):
            async with main.lifespan(main.app):
                assert main.health().status_code == 200
                with schema_engine.connect() as conn:
                    row = conn.execute(
                        text(
                            "SELECT name, started_at, finished_at FROM training_jobs WHERE id = 'legacy'"
                        )
                    ).one()
                    assert row == ("preserve me", None, None)

    asyncio.run(start_twice())
    for table, columns in removed.items():
        assert set(columns).issubset(db_migrate._table_columns(schema_engine, table))

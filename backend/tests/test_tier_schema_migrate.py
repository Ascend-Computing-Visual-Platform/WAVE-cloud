from __future__ import annotations

from sqlalchemy import inspect, text

from app.database import engine
from app.db_migrate import ensure_tier_schema


def test_ensure_tier_schema_adds_plan_tier_and_backfills_config() -> None:
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS workspace_tier_config"))
        conn.execute(text("DROP TABLE IF EXISTS workspace_members"))
        conn.execute(text("DROP TABLE IF EXISTS workspaces"))
        conn.execute(
            text(
                """
                CREATE TABLE workspaces (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    slug VARCHAR(128) UNIQUE,
                    display_name VARCHAR(256),
                    owner_id INTEGER,
                    visibility VARCHAR(32) DEFAULT 'private'
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO workspaces (slug, display_name, owner_id, visibility)
                VALUES ('legacy-ws', 'Legacy', 1, 'private')
                """
            )
        )

    ensure_tier_schema(engine)

    insp = inspect(engine)
    ws_cols = {c["name"] for c in insp.get_columns("workspaces")}
    assert "plan_tier" in ws_cols
    assert insp.has_table("workspace_tier_config")

    with engine.connect() as conn:
        row = conn.execute(
            text(
                """
                SELECT
                    c.copilot_llm_provider,
                    c.audit_log_enabled,
                    c.audit_log_immutable,
                    c.obs_sts_enabled,
                    c.dedicated_queue_enabled
                FROM workspace_tier_config c
                JOIN workspaces w ON w.id = c.workspace_id
                WHERE w.slug = 'legacy-ws'
                """
            )
        ).one()
        assert row == ("external", False, True, False, False)

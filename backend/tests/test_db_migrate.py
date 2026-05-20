from __future__ import annotations

from sqlalchemy import text

from app.database import engine
from app.db_migrate import ensure_workspace_schema, _workspace_columns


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

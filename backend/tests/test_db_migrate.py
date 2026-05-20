from __future__ import annotations

from sqlalchemy import text

from app.database import engine
from app.db_migrate import ensure_workspace_schema, _workspace_columns


def test_rebuilds_legacy_workspace_table() -> None:
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS projects"))
        conn.execute(text("DROP TABLE IF EXISTS workspace_members"))
        conn.execute(text("DROP TABLE IF EXISTS workspaces"))
        conn.execute(
            text(
                """
                CREATE TABLE workspaces (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    slug VARCHAR(128) UNIQUE,
                    display_name VARCHAR(256),
                    owner_id INTEGER
                )
                """
            )
        )

    assert "display_name" in _workspace_columns(engine)
    ensure_workspace_schema(engine)
    cols = _workspace_columns(engine)
    assert "name" in cols
    assert "plan" in cols
    assert "display_name" not in cols

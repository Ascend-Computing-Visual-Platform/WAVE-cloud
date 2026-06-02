"""slug_utils：规范化与冲突时随机后缀。"""

from __future__ import annotations

import re

from sqlalchemy.orm import Session

from app.db_models import Project, User, Workspace
from app.slug_utils import normalize_slug, unique_project_slug, unique_slug_in_workspace


def test_normalize_slug() -> None:
    assert normalize_slug("My Project") == "my-project"
    assert normalize_slug("  Hello   World  ") == "hello-world"


def test_unique_slug_uses_random_suffix(db: Session) -> None:
    user = User(
        username="slugutiluser",
        password_hash="hash",
        display_name="Slug",
    )
    db.add(user)
    db.flush()
    ws = Workspace(
        slug="slug-ws",
        display_name="S",
        owner_id=user.id,
        visibility="private",
    )
    db.add(ws)
    db.flush()
    base = "my-project"
    db.add(
        Project(
            workspace_id=ws.id,
            slug=base,
            name="A",
            created_by=user.id,
        )
    )
    db.commit()
    second = unique_slug_in_workspace(db, Project, ws.id, base)
    assert second != base
    assert re.fullmatch(r"my-project-[a-z0-9]{12}", second)


def test_unique_project_slug_always_has_suffix(db: Session) -> None:
    user = User(
        username="projsluguser",
        password_hash="hash",
        display_name="P",
    )
    db.add(user)
    db.flush()
    ws = Workspace(
        slug="proj-slug-ws",
        display_name="P",
        owner_id=user.id,
        visibility="private",
    )
    db.add(ws)
    db.flush()
    first = unique_project_slug(db, Project, ws.id, "My First Project")
    assert re.fullmatch(r"my-first-project-[a-z0-9]{12}", first)
    second = unique_project_slug(db, Project, ws.id, "My First Project")
    assert second != first
    assert re.fullmatch(r"my-first-project-[a-z0-9]{12}", second)

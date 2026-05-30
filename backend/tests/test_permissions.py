"""Workspace / Team / Project 权限测试。"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.auth_utils import create_access_token

from app.db_models import (
    CustomRole,
    FolderPermission,
    Project,
    ProjectCollaborator,
    ProjectFolder,
    Team,
    TeamMember,
    TeamProjectPermission,
    User,
    Workspace,
    WorkspaceInvite,
    WorkspaceMember,
)
from app.services.permission_resolver import (
    perm_at_least,
    resolve_project_permission,
)


def _register(client: TestClient, username: str, password: str = "secret12") -> dict:
    client.post(
        "/api/auth/register",
        json={"username": username, "password": password, "display_name": username},
    )
    res = client.post(
        "/api/auth/login",
        data={"username": username, "password": password},
    )
    return res.json()["data"]


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _create_workspace(
    db: Session, owner: User, slug: str = "acme", visibility: str = "private"
) -> Workspace:
    ws = Workspace(
        slug=slug,
        display_name="Acme",
        visibility=visibility,
        owner_id=owner.id,
    )
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=owner.id, role="owner"))
    db.commit()
    db.refresh(ws)
    return ws


def _add_member(
    db: Session, ws: Workspace, user: User, role: str, custom_role_id: int | None = None
) -> None:
    db.add(
        WorkspaceMember(
            workspace_id=ws.id,
            user_id=user.id,
            role=role,
            custom_role_id=custom_role_id,
        )
    )
    db.commit()


def _create_project(
    db: Session,
    ws: Workspace,
    creator: User,
    slug: str = "proj",
    visibility: str = "private",
    folder_id: int | None = None,
) -> Project:
    p = Project(
        workspace_id=ws.id,
        folder_id=folder_id,
        name=slug,
        slug=slug,
        visibility=visibility,
        created_by=creator.id,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return p


@pytest.fixture
def users(db: Session) -> dict[str, User]:
    owner = User(username="owner1", password_hash="x", email="owner1@test.com")
    member = User(username="member1", password_hash="x", email="member1@test.com")
    viewer = User(username="viewer1", password_hash="x", email="viewer1@test.com")
    other = User(username="other1", password_hash="x", email="other1@test.com")
    db.add_all([owner, member, viewer, other])
    db.commit()
    for u in (owner, member, viewer, other):
        db.refresh(u)
    return {"owner": owner, "member": member, "viewer": viewer, "other": other}


def test_workspace_owner_has_admin_on_all_projects(db: Session, users: dict):
    ws = _create_workspace(db, users["owner"])
    p = _create_project(db, ws, users["owner"], visibility="private")
    assert resolve_project_permission(db, users["owner"].id, p.id) == "admin"


def test_viewer_cannot_write_private_project(db: Session, users: dict):
    ws = _create_workspace(db, users["owner"])
    _add_member(db, ws, users["viewer"], "viewer")
    p = _create_project(db, ws, users["owner"], visibility="private")
    perm = resolve_project_permission(db, users["viewer"].id, p.id)
    assert not perm_at_least(perm, "write")


def test_team_permission_overrides_default_member_permission(db: Session, users: dict):
    ws = _create_workspace(db, users["owner"])
    _add_member(db, ws, users["member"], "member")
    p = _create_project(db, ws, users["owner"], visibility="public")
    team = Team(
        workspace_id=ws.id,
        name="T",
        slug="t",
        visibility="visible",
        created_by=users["owner"].id,
    )
    db.add(team)
    db.flush()
    db.add(
        TeamMember(
            team_id=team.id,
            user_id=users["member"].id,
            role="member",
            added_by=users["owner"].id,
        )
    )
    db.add(TeamProjectPermission(team_id=team.id, project_id=p.id, permission="write"))
    db.commit()
    perm = resolve_project_permission(db, users["member"].id, p.id)
    assert perm_at_least(perm, "write")


def test_collaborator_permission_takes_priority_over_team(db: Session, users: dict):
    ws = _create_workspace(db, users["owner"])
    _add_member(db, ws, users["member"], "member")
    p = _create_project(db, ws, users["owner"], visibility="private")
    team = Team(
        workspace_id=ws.id,
        name="T2",
        slug="t2",
        visibility="visible",
        created_by=users["owner"].id,
    )
    db.add(team)
    db.flush()
    db.add(
        TeamMember(
            team_id=team.id,
            user_id=users["member"].id,
            role="member",
            added_by=users["owner"].id,
        )
    )
    db.add(TeamProjectPermission(team_id=team.id, project_id=p.id, permission="read"))
    db.add(
        ProjectCollaborator(
            project_id=p.id,
            user_id=users["member"].id,
            permission="admin",
            added_by=users["owner"].id,
        )
    )
    db.commit()
    assert resolve_project_permission(db, users["member"].id, p.id) == "admin"


def test_secret_team_invisible_to_non_members(
    client: TestClient, db: Session, users: dict
):
    owner_tok = create_access_token(str(users["owner"].id))
    ws = _create_workspace(db, users["owner"])
    team = Team(
        workspace_id=ws.id,
        name="Secret",
        slug="secret",
        visibility="secret",
        created_by=users["owner"].id,
    )
    db.add(team)
    db.commit()

    _add_member(db, ws, users["other"], "member")
    other_tok = create_access_token(str(users["other"].id))

    r = client.get(
        f"/api/workspaces/{ws.slug}/teams",
        headers=_headers(other_tok),
    )
    assert r.status_code == 200
    slugs = [t["slug"] for t in r.json()["data"]]
    assert "secret" not in slugs

    r2 = client.get(
        f"/api/workspaces/{ws.slug}/teams",
        headers=_headers(owner_tok),
    )
    slugs2 = [t["slug"] for t in r2.json()["data"]]
    assert "secret" in slugs2


def test_folder_permission_restricts_access(db: Session, users: dict):
    ws = _create_workspace(db, users["owner"])
    _add_member(db, ws, users["member"], "member")
    folder = ProjectFolder(
        workspace_id=ws.id,
        slug="test-folder-f",
        name="F",
        position=0.0,
        created_by=users["owner"].id,
    )
    db.add(folder)
    db.flush()
    p = _create_project(
        db,
        ws,
        users["owner"],
        slug="in-folder",
        visibility="public",
        folder_id=folder.id,
    )
    db.add(
        FolderPermission(
            folder_id=folder.id,
            subject_type="user",
            subject_id=users["member"].id,
            permission="none",
        )
    )
    db.commit()
    perm = resolve_project_permission(db, users["member"].id, p.id)
    assert perm == "none"


def test_invite_token_expires_and_is_rejected(
    client: TestClient, db: Session, users: dict
):
    ws = _create_workspace(db, users["owner"])
    inv = WorkspaceInvite(
        workspace_id=ws.id,
        token="expired-token",
        role="member",
        created_by=users["owner"].id,
        expires_at=datetime.now(UTC) - timedelta(hours=1),
    )
    db.add(inv)
    db.commit()
    joiner = User(username="joiner1", password_hash="x", email="joiner1@test.com")
    db.add(joiner)
    db.commit()
    db.refresh(joiner)
    tok = create_access_token(str(joiner.id))
    r = client.post("/api/workspaces/join/expired-token", headers=_headers(tok))
    assert r.status_code == 400


def test_invite_token_cannot_be_reused(client: TestClient, db: Session, users: dict):
    ws = _create_workspace(db, users["owner"])
    inv = WorkspaceInvite(
        workspace_id=ws.id,
        token="once-token",
        role="member",
        created_by=users["owner"].id,
        used_at=datetime.now(UTC),
        used_by=users["owner"].id,
    )
    db.add(inv)
    db.commit()
    joiner = User(username="joiner2", password_hash="x", email="joiner2@test.com")
    db.add(joiner)
    db.commit()
    db.refresh(joiner)
    tok = create_access_token(str(joiner.id))
    r = client.post("/api/workspaces/join/once-token", headers=_headers(tok))
    assert r.status_code == 400


def test_custom_role_permission_dict_applied_correctly(db: Session, users: dict):
    ws = _create_workspace(db, users["owner"])
    role = CustomRole(
        workspace_id=ws.id,
        name="ViewOnly",
        permissions={
            "workspace": {},
            "project": {"view": True, "upload_data": False, "annotate": False},
            "team": {},
        },
        created_by=users["owner"].id,
    )
    db.add(role)
    db.flush()
    _add_member(db, ws, users["member"], "member", custom_role_id=role.id)
    p = _create_project(db, ws, users["owner"], visibility="public")
    perm = resolve_project_permission(db, users["member"].id, p.id)
    assert perm == "read"
    assert not perm_at_least(perm, "write")

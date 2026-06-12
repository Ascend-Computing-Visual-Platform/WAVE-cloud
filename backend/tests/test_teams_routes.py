"""Teams 子资源 API 测试。"""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db_models import Project, User, Workspace, WorkspaceMember


def _register(client: TestClient, username: str) -> str:
    client.post(
        "/api/auth/register",
        json={"username": username, "password": "secret12", "display_name": username},
    )
    res = client.post(
        "/api/auth/login",
        data={"username": username, "password": "secret12"},
    )
    return res.json()["data"]["access_token"]


def _headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _workspace_with_project(db: Session, owner: User) -> tuple[Workspace, Project]:
    ws = Workspace(slug="acme", display_name="Acme", owner_id=owner.id)
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=owner.id, role="owner"))
    proj = Project(
        workspace_id=ws.id,
        slug="proj-a",
        name="Project A",
        created_by=owner.id,
    )
    db.add(proj)
    db.commit()
    db.refresh(ws)
    db.refresh(proj)
    return ws, proj


def test_team_crud_and_project_permission(client: TestClient, db: Session) -> None:
    token = _register(client, "team_owner")
    h = _headers(token)
    owner = db.query(User).filter(User.username == "team_owner").one()
    ws, proj = _workspace_with_project(db, owner)

    create = client.post(
        f"/api/workspaces/{ws.slug}/teams",
        json={"name": "Engineering"},
        headers=h,
    )
    assert create.status_code == 200
    team_slug = create.json()["data"]["slug"]

    get = client.get(f"/api/workspaces/{ws.slug}/teams/{team_slug}", headers=h)
    assert get.status_code == 200
    assert get.json()["data"]["name"] == "Engineering"

    members = client.get(
        f"/api/workspaces/{ws.slug}/teams/{team_slug}/members",
        headers=h,
    )
    assert members.status_code == 200
    assert len(members.json()["data"]) >= 1

    set_perm = client.put(
        f"/api/workspaces/{ws.slug}/teams/{team_slug}/projects/{proj.slug}",
        json={"permission": "write"},
        headers=h,
    )
    assert set_perm.status_code == 200

    perms = client.get(
        f"/api/workspaces/{ws.slug}/teams/{team_slug}/projects",
        headers=h,
    )
    assert perms.status_code == 200
    data = perms.json()["data"]
    assert len(data) == 1
    assert data[0]["project_slug"] == proj.slug
    assert data[0]["permission"] == "write"

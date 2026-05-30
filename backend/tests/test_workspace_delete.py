"""DELETE /workspaces/{slug} — permanent workspace removal."""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db_models import User, Workspace, WorkspaceMember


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


def _workspace(db: Session, owner: User, slug: str, name: str) -> Workspace:
    ws = Workspace(slug=slug, display_name=name, owner_id=owner.id)
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=owner.id, role="owner"))
    db.commit()
    db.refresh(ws)
    return ws


def test_delete_workspace_requires_name_confirmation(
    client: TestClient, db: Session
) -> None:
    token = _register(client, "ws_del_user")
    h = _headers(token)
    owner = db.query(User).filter(User.username == "ws_del_user").one()
    extra = _workspace(db, owner, "extra-ws", "Extra Workspace")

    res = client.request(
        "DELETE",
        f"/api/workspaces/{extra.slug}",
        json={"confirm_name": "Wrong Name"},
        headers=h,
    )
    assert res.status_code == 400

    res2 = client.request(
        "DELETE",
        f"/api/workspaces/{extra.slug}",
        json={"confirm_name": "Extra Workspace"},
        headers=h,
    )
    assert res2.status_code == 200
    assert res2.json()["data"]["deleted"] is True

    listed = client.get("/api/workspaces/", headers=h)
    slugs = [w["slug"] for w in listed.json()["data"]]
    assert extra.slug not in slugs


def test_cannot_delete_last_workspace(client: TestClient, db: Session) -> None:
    token = _register(client, "ws_last_user")
    h = _headers(token)
    owner = db.query(User).filter(User.username == "ws_last_user").one()
    ws = db.query(Workspace).filter(Workspace.owner_id == owner.id).first()
    assert ws is not None

    res = client.request(
        "DELETE",
        f"/api/workspaces/{ws.slug}",
        json={"confirm_name": ws.display_name},
        headers=h,
    )
    assert res.status_code == 400
    assert "唯一" in res.json()["detail"]

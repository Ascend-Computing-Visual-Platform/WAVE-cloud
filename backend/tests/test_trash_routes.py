"""Workspace trash（工作流软删除）API 测试。"""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db_models import SavedWorkflow, User, Workspace, WorkspaceMember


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


def _workspace(db: Session, owner: User, slug: str = "acme") -> Workspace:
    ws = Workspace(slug=slug, display_name="Acme", owner_id=owner.id)
    db.add(ws)
    db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=owner.id, role="owner"))
    db.commit()
    db.refresh(ws)
    return ws


def test_workflow_soft_delete_and_trash_restore(client: TestClient, db: Session) -> None:
    token = _register(client, "trash_user")
    h = _headers(token)
    owner = db.query(User).filter(User.username == "trash_user").one()
    ws = _workspace(db, owner)

    create = client.post("/api/workflows/", json={"name": "To Trash"}, headers=h)
    assert create.status_code == 200
    slug = create.json()["data"]["url_slug"]

    delete = client.delete(f"/api/workflows/{slug}", headers=h)
    assert delete.status_code == 200

    listed = client.get("/api/workflows/", headers=h)
    assert listed.status_code == 200
    assert all(w["url_slug"] != slug for w in listed.json()["data"])

    trash = client.get(f"/api/workspaces/{ws.slug}/trash", headers=h)
    assert trash.status_code == 200
    items = trash.json()["data"]["items"]
    assert len(items) == 1
    assert items[0]["type"] == "workflow"
    wf_id = items[0]["id"]

    restore = client.post(
        f"/api/workspaces/{ws.slug}/trash/workflow/{wf_id}/restore",
        headers=h,
    )
    assert restore.status_code == 200

    trash2 = client.get(f"/api/workspaces/{ws.slug}/trash", headers=h)
    assert trash2.json()["data"]["count"] == 0

    listed2 = client.get("/api/workflows/", headers=h)
    assert any(w["url_slug"] == slug for w in listed2.json()["data"])

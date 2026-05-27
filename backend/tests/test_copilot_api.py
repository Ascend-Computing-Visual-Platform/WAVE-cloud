from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db_models import CopilotSession, Dataset, User


@pytest.fixture(autouse=True)
def _copilot_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("COPILOT_ENABLED", "true")
    monkeypatch.setenv("COPILOT_REQUIRE_APPROVAL", "true")
    from app.config import get_settings

    get_settings.cache_clear()


def test_create_and_get_session(client: TestClient, auth_headers: dict) -> None:
    res = client.post(
        "/api/copilot/sessions",
        headers=auth_headers,
        json={"goal": "训练一个小模型"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    sid = body["data"]["id"]
    get_res = client.get(f"/api/copilot/sessions/{sid}", headers=auth_headers)
    assert get_res.json()["data"]["goal_text"] == "训练一个小模型"


def test_message_flow_with_approval(
    client: TestClient, auth_headers: dict, db: Session
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    ds = Dataset(owner_id=user.id, name="test-ds")
    db.add(ds)
    db.commit()

    create = client.post(
        "/api/copilot/sessions",
        headers=auth_headers,
        json={"goal": "用最新数据集训 10 epoch 然后迁移云端"},
    )
    sid = create.json()["data"]["id"]

    msg = client.post(
        f"/api/copilot/sessions/{sid}/messages",
        headers=auth_headers,
        json={"content": "用最新数据集训 10 epoch 然后迁移云端"},
    )
    assert msg.status_code == 200
    data = msg.json()["data"]
    assert data["status"] in ("waiting_approval", "completed")

    sess = db.get(CopilotSession, sid)
    assert sess is not None

    if data["status"] == "waiting_approval":
        pending = data.get("pending_action")
        assert pending is not None
        approve = client.post(
            f"/api/copilot/sessions/{sid}/approve",
            headers=auth_headers,
            json={"action_id": pending["id"], "approved": True},
        )
        assert approve.status_code == 200
        assert approve.json()["data"]["session"]["job_id"] is not None


def test_copilot_disabled(
    client: TestClient, auth_headers: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("COPILOT_ENABLED", "false")
    from app.config import get_settings

    get_settings.cache_clear()
    res = client.get("/api/copilot/sessions", headers=auth_headers)
    assert res.status_code == 503


def test_stream_endpoint(client: TestClient, auth_headers: dict, db: Session) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    db.add(Dataset(owner_id=user.id, name="ds-stream"))
    db.commit()

    create = client.post("/api/copilot/sessions", headers=auth_headers, json={})
    sid = create.json()["data"]["id"]
    with client.stream(
        "POST",
        f"/api/copilot/sessions/{sid}/messages/stream",
        headers=auth_headers,
        json={"content": "训练 5 epoch"},
    ) as res:
        assert res.status_code == 200
        chunks = list(res.iter_text())
        text = "".join(chunks)
        assert "event:" in text or "data:" in text

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db_models import (
    AnnotationTask,
    CopilotSession,
    Dataset,
    DatasetImage,
    Project,
    ProjectVersion,
    User,
    Workspace,
    WorkspaceMember,
)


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
    prompt = "使用当前版本在 ModelArts 上训练 YOLO11n，一轮即可。"
    user = db.query(User).filter(User.username == "testuser").one()
    workspace = Workspace(
        slug="copilot-test",
        display_name="Copilot Test",
        owner_id=user.id,
    )
    db.add(workspace)
    db.flush()
    db.add(
        WorkspaceMember(
            workspace_id=workspace.id,
            user_id=user.id,
            role="owner",
        )
    )
    project = Project(
        workspace_id=workspace.id,
        slug="vision",
        name="Vision",
        visibility="private",
        created_by=user.id,
    )
    db.add(project)
    db.flush()
    dataset = Dataset(
        owner_id=user.id,
        name="test-ds",
        wave_project_id=project.id,
    )
    db.add(dataset)
    db.flush()
    train_image = DatasetImage(
        dataset_id=dataset.id,
        filename="train.jpg",
        storage_key="train.jpg",
        split="train",
    )
    valid_image = DatasetImage(
        dataset_id=dataset.id,
        filename="valid.jpg",
        storage_key="valid.jpg",
        split="valid",
    )
    db.add_all([train_image, valid_image])
    db.flush()
    version = ProjectVersion(
        project_id=project.id,
        version_num=1,
        name="v1",
        status="ready",
        image_count=2,
        class_count=1,
        train_count=1,
        valid_count=1,
        test_count=0,
        image_ids_json=json.dumps([train_image.id, valid_image.id]),
        created_by=user.id,
    )
    annotation = json.dumps(
        {
            "width": 100,
            "height": 100,
            "result": [
                {
                    "original_width": 100,
                    "original_height": 100,
                    "value": {
                        "rectanglelabels": ["target"],
                        "x": 10,
                        "y": 10,
                        "width": 20,
                        "height": 20,
                    },
                }
            ],
        }
    )
    db.add_all(
        [
            version,
            AnnotationTask(
                dataset_id=dataset.id,
                image_id=train_image.id,
                status="completed",
                annotation_json=annotation,
            ),
            AnnotationTask(
                dataset_id=dataset.id,
                image_id=valid_image.id,
                status="completed",
                annotation_json=annotation,
            ),
        ]
    )
    db.commit()

    create = client.post(
        "/api/copilot/sessions",
        headers=auth_headers,
        json={
            "goal": prompt,
            "workspace": workspace.slug,
            "project": project.slug,
        },
    )
    sid = create.json()["data"]["id"]

    msg = client.post(
        f"/api/copilot/sessions/{sid}/messages",
        headers=auth_headers,
        json={"content": prompt},
    )
    assert msg.status_code == 200
    data = msg.json()["data"]
    assert data["status"] == "waiting_approval"

    sess = db.get(CopilotSession, sid)
    assert sess is not None

    detail = client.get(f"/api/copilot/sessions/{sid}", headers=auth_headers)
    pending = detail.json()["data"]["pending_action"]
    assert pending is not None
    approve = client.post(
        f"/api/copilot/sessions/{sid}/approve",
        headers=auth_headers,
        json={"action_id": pending["id"], "approved": True},
    )
    assert approve.status_code == 200
    assert approve.json()["data"]["session"]["job_id"] is not None


def test_wave_agent_disabled_applies_to_copilot_compat_alias(
    client: TestClient, auth_headers: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("VELA_ENABLED", "false")
    from app.config import get_settings

    get_settings.cache_clear()
    try:
        assert (
            client.get("/api/copilot/sessions", headers=auth_headers).status_code == 503
        )
        assert client.get("/api/v1/agent/status").status_code == 503
        assert (
            client.get(
                "/api/v1/agent/tokens?workspace=missing",
                headers=auth_headers,
            ).status_code
            == 503
        )
        mcp = client.post(
            "/api/v1/mcp",
            headers={
                "Accept": "application/json, text/event-stream",
                "Content-Type": "application/json",
                "MCP-Protocol-Version": "2025-06-18",
            },
            json={
                "jsonrpc": "2.0",
                "id": 1,
                "method": "initialize",
                "params": {
                    "protocolVersion": "2025-06-18",
                    "capabilities": {},
                    "clientInfo": {"name": "pytest", "version": "1"},
                },
            },
        )
        assert mcp.status_code == 503
        assert mcp.json()["error"] == "wave_agent_disabled"
    finally:
        monkeypatch.setenv("VELA_ENABLED", "true")
        get_settings.cache_clear()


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


def test_greeting_does_not_trigger_training_approval(
    client: TestClient, auth_headers: dict
) -> None:
    create = client.post(
        "/api/copilot/sessions",
        headers=auth_headers,
        json={"goal": "你好"},
    )
    sid = create.json()["data"]["id"]

    msg = client.post(
        f"/api/copilot/sessions/{sid}/messages",
        headers=auth_headers,
        json={"content": "你好"},
    )
    assert msg.status_code == 200
    data = msg.json()["data"]
    assert data["status"] == "completed"
    assert data.get("pending_action") is None

    detail = client.get(f"/api/copilot/sessions/{sid}", headers=auth_headers)
    messages = detail.json()["data"]["messages"]
    assistant_msgs = [m for m in messages if m["role"] == "assistant"]
    assert assistant_msgs
    content = assistant_msgs[-1]["content"]
    assert "create_and_start_job" not in str(content)
    assert "没有找到唯一匹配" not in str(content)
    assert content["mode"] == "chat"
    assert content["skill"] is None
    assert content["tools"] == []
    assert "WAVE Agent" in content["text"]


def test_llm_status_endpoint(client: TestClient, auth_headers: dict) -> None:
    res = client.get("/api/copilot/llm/status", headers=auth_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert "providers" in body["data"]
    assert body["data"]["connectivity"] == "not_tested"
    assert "reachable" not in body["data"]


def test_llm_test_endpoint_without_config(
    client: TestClient, auth_headers: dict, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("OPENAI_API_KEY", "")
    monkeypatch.setenv("OPENAI_BASE_URL", "")
    monkeypatch.setenv("COPILOT_LLM_PROVIDER", "")
    from app.config import get_settings

    get_settings.cache_clear()

    res = client.post(
        "/api/copilot/llm/test",
        headers=auth_headers,
        json={},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is False
    assert body["data"]["ok"] is False


def test_agent_and_copilot_compatibility_matrix(
    client: TestClient,
    auth_headers: dict,
) -> None:
    for prefix in (
        "/api/agent",
        "/api/v1/agent",
        "/api/copilot",
        "/api/v1/copilot",
    ):
        status = client.get(f"{prefix}/status")
        assert status.status_code == 200, (prefix, status.text)
        legacy_chat = client.post(
            f"{prefix}/chat",
            headers=auth_headers,
            json={"content": "hello"},
        )
        assert legacy_chat.status_code == 410, (prefix, legacy_chat.text)

    # PAT lifecycle is part of the canonical Agent API only.
    assert client.get("/api/agent/tokens", headers=auth_headers).status_code == 422
    assert client.get("/api/v1/agent/tokens", headers=auth_headers).status_code == 422
    assert client.get("/api/copilot/tokens", headers=auth_headers).status_code == 404
    assert client.get("/api/v1/copilot/tokens", headers=auth_headers).status_code == 404

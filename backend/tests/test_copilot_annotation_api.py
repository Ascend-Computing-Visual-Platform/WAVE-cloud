from __future__ import annotations

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.copilot.annotation.contracts import AnnotationActionDraft, AnnotationPlan, AnnotationScope
from app.db_models import CopilotPendingAction, CopilotSession, Dataset, Project, User, Workspace, WorkspaceMember


def _project_scope(db: Session, user: User) -> tuple[Workspace, Project, Dataset]:
    workspace = Workspace(slug="approval-workspace", display_name="Approval", owner_id=user.id)
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner"))
    project = Project(
        workspace_id=workspace.id,
        slug="approval-project",
        name="Approval project",
        project_type="object_detection",
        created_by=user.id,
        label_config_xml="<View/>",
    )
    db.add(project)
    db.flush()
    dataset = Dataset(owner_id=user.id, name="Approval data", wave_project_id=project.id)
    db.add(dataset)
    db.commit()
    return workspace, project, dataset


def test_approval_uses_edited_arguments_and_records_audit(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _project_scope(db, user)

    monkeypatch.setattr(
        "app.copilot.annotation.nodes.plan_annotation_actions",
        lambda _capsule: AnnotationPlan(
            intent="annotation_setup",
            reply="更新模板",
            mission_update={},
            proposed_actions=[
                AnnotationActionDraft(
                    action_type="update_annotation_template",
                    arguments={"project_id": project.id, "template": "<View><Old/></View>"},
                    before={},
                    after={},
                    scope=AnnotationScope(
                        workspace_id=workspace.id,
                        project_id=project.id,
                        project_slug=project.slug,
                        dataset_id=dataset.id,
                    ),
                    requires_approval=True,
                )
            ],
            navigation=None,
        ),
    )
    session = client.post("/api/copilot/sessions", headers=auth_headers, json={}).json()["data"]
    proposed = client.post(
        f"/api/copilot/sessions/{session['id']}/messages",
        headers=auth_headers,
        json={
            "content": "更新标注模板",
            "context": {
                "workspace_slug": workspace.slug,
                "project_slug": project.slug,
                "dataset_id": dataset.id,
            },
        },
    ).json()["data"]

    approved = client.post(
        f"/api/copilot/sessions/{session['id']}/approve",
        headers=auth_headers,
        json={
            "action_id": proposed["pending_action"]["id"],
            "approved": True,
            "edited_arguments": {"project_id": project.id, "template": "<View><Edited/></View>"},
        },
    )

    assert approved.status_code == 200, approved.text
    db.refresh(project)
    assert project.label_config_xml == "<View><Edited/></View>"
    recorded = db.get(CopilotPendingAction, proposed["pending_action"]["id"])
    assert recorded.approved_by_user_id == user.id
    assert recorded.decided_at is not None
    assert "Edited" in recorded.arguments_json
    pending = approved.json()["data"]["session"]["pending_action"]
    assert pending is None
    actions = approved.json()["data"]["session"]
    assert actions["annotation_state"]["verification"]["verified"] is True


def test_stream_emits_exactly_one_done_event(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    session = client.post("/api/copilot/sessions", headers=auth_headers, json={}).json()["data"]

    response = client.post(
        f"/api/copilot/sessions/{session['id']}/messages/stream",
        headers=auth_headers,
        json={"content": "你好"},
    )

    assert response.status_code == 200
    assert response.text.count("event: done") == 1


def test_second_user_cannot_approve_owned_session_action(
    client: TestClient, auth_headers: dict[str, str], db: Session
) -> None:
    owner = db.query(User).filter(User.username == "testuser").one()
    session = CopilotSession(owner_id=owner.id, status="waiting_approval")
    db.add(session)
    db.flush()
    pending = CopilotPendingAction(
        session_id=session.id,
        tool_name="annotation:update_annotation_template",
        arguments_json="{}",
        risk="medium",
        summary="approval",
    )
    db.add(pending)
    db.commit()
    client.post("/api/auth/register", json={"username": "other", "password": "secret12"})
    login = client.post("/api/auth/login", data={"username": "other", "password": "secret12"})
    other_headers = {"Authorization": f"Bearer {login.json()['data']['access_token']}"}

    response = client.post(
        f"/api/copilot/sessions/{session.id}/approve",
        headers=other_headers,
        json={"action_id": pending.id, "approved": True},
    )

    assert response.status_code == 404


def test_clarification_response_resumes_without_dispatching_a_tool(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, _dataset = _project_scope(db, user)
    monkeypatch.setattr(
        "app.copilot.annotation.nodes.plan_annotation_actions",
        lambda _capsule: AnnotationPlan(
            intent="annotation_setup",
            reply="已补全项目范围。",
            mission_update={},
            proposed_actions=[],
            navigation=None,
        ),
    )
    session = client.post("/api/copilot/sessions", headers=auth_headers, json={}).json()["data"]
    interrupted = client.post(
        f"/api/copilot/sessions/{session['id']}/messages",
        headers=auth_headers,
        json={"content": "我要做安全帽检测"},
    ).json()["data"]

    pending = interrupted["pending_action"]
    assert pending is not None
    assert pending["review_kind"] == "clarification"
    assert pending["question"]
    assert pending["scope"] is not None
    assert pending["scope"]["project_slug"] is None

    resumed = client.post(
        f"/api/copilot/sessions/{session['id']}/approve",
        headers=auth_headers,
        json={"action_id": pending["id"], "response": project.slug},
    )

    assert resumed.status_code == 200, resumed.text
    data = resumed.json()["data"]
    assert data["status"] == "completed"
    assert not any(event["type"] == "tool" for event in data["events"])
    persisted = data["session"]
    assert any(
        message["role"] == "user" and message["content"]["text"] == project.slug
        for message in persisted["messages"]
    )
    assert sum(
        message["role"] == "user" and message["content"].get("text") == project.slug
        for message in persisted["messages"]
    ) == 1
    recorded = db.get(CopilotPendingAction, pending["id"])
    assert recorded.decision == "approved"
    assert recorded.approved_by_user_id == user.id
    assert recorded.decided_at is not None
    assert persisted["annotation_state"]["scope"]["workspace_slug"] == workspace.slug


def test_annotation_rejection_stays_active_and_persists_coach_output(
    client: TestClient, auth_headers: dict[str, str], db: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _project_scope(db, user)
    monkeypatch.setattr(
        "app.copilot.annotation.nodes.plan_annotation_actions",
        lambda _capsule: AnnotationPlan(
            intent="annotation_setup",
            reply="可以先检查模板。",
            mission_update={},
            proposed_actions=[
                AnnotationActionDraft(
                    action_type="update_annotation_template",
                    arguments={
                        "project_id": project.id,
                        "template": "<View><Old/></View>",
                    },
                    before={},
                    after={},
                    requires_approval=True,
                    scope=AnnotationScope(
                        workspace_id=workspace.id,
                        project_id=project.id,
                        project_slug=project.slug,
                        dataset_id=dataset.id,
                    ),
                )
            ],
            navigation=None,
        ),
    )
    session = client.post("/api/copilot/sessions", headers=auth_headers, json={}).json()["data"]
    proposed = client.post(
        f"/api/copilot/sessions/{session['id']}/messages", headers=auth_headers,
        json={"content": "更新标注模板", "context": {"workspace_slug": workspace.slug,
              "project_slug": project.slug, "dataset_id": dataset.id}},
    ).json()["data"]
    assert proposed.get("pending_action"), proposed
    response = client.post(
        f"/api/copilot/sessions/{session['id']}/approve", headers=auth_headers,
        json={"action_id": proposed["pending_action"]["id"], "approved": False},
    )

    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert data["status"] == "active"
    assert data["session"]["status"] == "active"
    assert any(message["role"] == "assistant" for message in data["session"]["messages"])


def test_apply_http_conflict_emits_failed_result_then_re_reads_in_strict_order(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _project_scope(db, user)
    proposed_template = "<View><Changed/></View>"
    monkeypatch.setattr(
        "app.copilot.annotation.nodes.plan_annotation_actions",
        lambda _capsule: AnnotationPlan(
            intent="annotation_setup",
            reply="更新模板",
            mission_update={},
            proposed_actions=[
                AnnotationActionDraft(
                    action_type="update_annotation_template",
                    arguments={"project_id": project.id, "template": proposed_template},
                    before={},
                    after={},
                    scope=AnnotationScope(
                        workspace_id=workspace.id,
                        project_id=project.id,
                        project_slug=project.slug,
                        dataset_id=dataset.id,
                    ),
                    requires_approval=True,
                )
            ],
            navigation=None,
        ),
    )

    def conflict(*_args: object, **_kwargs: object) -> object:
        raise HTTPException(status_code=409, detail="模板已被其他用户更新")

    monkeypatch.setattr("app.copilot.annotation.nodes.apply_annotation_action", conflict)
    session = client.post("/api/copilot/sessions", headers=auth_headers, json={}).json()["data"]
    proposed = client.post(
        f"/api/copilot/sessions/{session['id']}/messages",
        headers=auth_headers,
        json={
            "content": "更新标注模板",
            "context": {
                "workspace_slug": workspace.slug,
                "project_slug": project.slug,
                "dataset_id": dataset.id,
            },
        },
    ).json()["data"]

    response = client.post(
        f"/api/copilot/sessions/{session['id']}/approve",
        headers=auth_headers,
        json={"action_id": proposed["pending_action"]["id"], "approved": True},
    )

    assert response.status_code == 200, response.text
    events = response.json()["data"]["events"]
    action_index = next(index for index, event in enumerate(events) if event["type"] == "action_result")
    verification_index = next(index for index, event in enumerate(events) if event["type"] == "verification")
    assert verification_index == action_index + 1
    assert events[action_index]["result"]["changed"] is False
    assert events[action_index]["result"]["detail"]["error"] == "模板已被其他用户更新"
    verification = events[verification_index]["verification"]
    assert verification["verified"] is False
    assert verification["expected"]
    assert verification["actual"]
    assert response.json()["data"]["session"]["annotation_state"]["verification"]["verified"] is False

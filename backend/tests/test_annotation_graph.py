from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.copilot.annotation.contracts import (
    AnnotationActionDraft,
    AnnotationContextHint,
    AnnotationPlan,
    AnnotationScope,
)
from app.copilot.annotation.graph import MAX_ANNOTATION_STEPS, build_annotation_subgraph
from app.copilot.context import CopilotRunContext, set_run_context
from app.db_models import Dataset, DatasetImage, Project, User, Workspace, WorkspaceMember


def test_annotation_subgraph_is_bounded_to_eight_steps() -> None:
    assert MAX_ANNOTATION_STEPS == 8
    assert build_annotation_subgraph() is not None


def _annotation_project(db: Session, user: User) -> tuple[Workspace, Project, Dataset]:
    workspace = Workspace(
        slug="graph-workspace", display_name="Graph workspace", owner_id=user.id
    )
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner"))
    project = Project(
        workspace_id=workspace.id,
        slug="graph-helmets",
        name="Graph helmets",
        project_type="object_detection",
        created_by=user.id,
        label_config_xml=(
            '<View><Image name="image" value="$image"/>'
            '<RectangleLabels name="label" toName="image">'
            '<Label value="helmet"/></RectangleLabels></View>'
        ),
    )
    db.add(project)
    db.flush()
    dataset = Dataset(
        owner_id=user.id,
        name="Graph data",
        wave_project_id=project.id,
        label_config_json=json.dumps({"labels": ["helmet"]}),
    )
    db.add(dataset)
    db.flush()
    image = DatasetImage(
        dataset_id=dataset.id,
        filename="helmet.jpg",
        storage_key="datasets/graph/helmet.jpg",
    )
    db.add(image)
    db.flush()
    project.workflow_json = json.dumps(
        {"batches": [{"id": "graph-batch", "imageIds": [image.id], "status": "annotating"}]}
    )
    db.commit()
    return workspace, project, dataset


def test_missing_annotation_scope_returns_typed_clarification_pending_action(
    client: TestClient, auth_headers: dict[str, str], db: Session
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, _project, _dataset = _annotation_project(db, user)
    created = client.post("/api/copilot/sessions", headers=auth_headers, json={})
    session_id = created.json()["data"]["id"]

    response = client.post(
        f"/api/copilot/sessions/{session_id}/messages",
        headers=auth_headers,
        json={"content": "我要做安全帽检测", "context": {"workspace_slug": workspace.slug}},
    )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["pending_action"]["review_kind"] == "clarification"
    scope = data["pending_action"]["scope"]
    assert scope["workspace_id"] == workspace.id
    assert scope["workspace_slug"] == workspace.slug
    assert scope["project_slug"] is None
    assert any(event["type"] == "clarification_required" for event in data["events"])


def test_clarification_answer_resumes_annotation_context_in_same_thread(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, _dataset = _annotation_project(db, user)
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
    created = client.post("/api/copilot/sessions", headers=auth_headers, json={})
    session_id = created.json()["data"]["id"]

    interrupted = client.post(
        f"/api/copilot/sessions/{session_id}/messages",
        headers=auth_headers,
        json={"content": "我要做安全帽检测"},
    )
    assert interrupted.status_code == 200
    assert any(
        event["type"] == "clarification_required"
        for event in interrupted.json()["data"]["events"]
    )

    answered = client.post(
        f"/api/copilot/sessions/{session_id}/messages",
        headers=auth_headers,
        json={"content": project.slug},
    )

    assert answered.status_code == 200
    assert not any(
        event["type"] == "approval_required"
        for event in answered.json()["data"]["events"]
    )
    assert not any(
        event["type"] == "tool" for event in answered.json()["data"]["events"]
    )
    persisted = client.get(
        f"/api/copilot/sessions/{session_id}", headers=auth_headers
    ).json()["data"]
    assert persisted["annotation_state"]["mission"]["scope"]["project_slug"] == project.slug
    assert persisted["annotation_state"]["scope"]["workspace_slug"] == workspace.slug
    assert sum(
        message["role"] == "user" and message["content"].get("text") == project.slug
        for message in persisted["messages"]
    ) == 1


def test_step_limit_routes_to_coach_with_recoverable_failure(
    db: Session, auth_headers: dict[str, str]
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _annotation_project(db, user)
    set_run_context(CopilotRunContext(db=db, user=user, session_id="step-limit"))

    result = build_annotation_subgraph().invoke(
        {
            "goal": "检查标注任务",
            "annotation_hint": AnnotationContextHint(
                workspace_slug=workspace.slug,
                project_slug=project.slug,
                dataset_id=dataset.id,
            ),
            "annotation_step_count": MAX_ANNOTATION_STEPS - 1,
            "events": [],
        }
    )

    assert result["status"] == "failed"
    assert result["error"] == "标注助手已达到本轮步骤上限，请补充更具体的范围后继续。"
    assert result["annotation_step_count"] == MAX_ANNOTATION_STEPS + 1


def test_read_only_annotation_guidance_completes_without_approval(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _annotation_project(db, user)

    monkeypatch.setattr(
        "app.copilot.annotation.nodes.plan_annotation_actions",
        lambda _capsule: AnnotationPlan(
            intent="annotation_setup",
            reply="请在标注页选择矩形工具后开始标注。",
            mission_update={},
            proposed_actions=[],
            navigation=None,
        ),
    )
    created = client.post("/api/copilot/sessions", headers=auth_headers, json={})
    response = client.post(
        f"/api/copilot/sessions/{created.json()['data']['id']}/messages",
        headers=auth_headers,
        json={
            "content": "怎么标注安全帽？",
            "context": {
                "workspace_slug": workspace.slug,
                "project_slug": project.slug,
                "dataset_id": dataset.id,
            },
        },
    )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["status"] == "completed"
    assert not any(event["type"] == "approval_required" for event in data["events"])


def test_completed_annotation_root_turn_persists_current_events_once(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _annotation_project(db, user)
    monkeypatch.setattr(
        "app.copilot.annotation.nodes.plan_annotation_actions",
        lambda _capsule: AnnotationPlan(
            intent="annotation_setup",
            reply="请检查当前标注范围。",
            mission_update={},
            proposed_actions=[],
            navigation=None,
        ),
    )
    session = client.post(
        "/api/copilot/sessions", headers=auth_headers, json={}
    ).json()["data"]
    prior_turn = client.post(
        f"/api/copilot/sessions/{session['id']}/messages",
        headers=auth_headers,
        json={"content": "你好"},
    )
    assert prior_turn.status_code == 200
    request = {
        "content": "检查标注范围",
        "context": {
            "workspace_slug": workspace.slug,
            "project_slug": project.slug,
            "dataset_id": dataset.id,
        },
    }

    response = client.post(
        f"/api/copilot/sessions/{session['id']}/messages",
        headers=auth_headers,
        json=request,
    )

    assert response.status_code == 200
    data = response.json()["data"]
    events = data["events"]
    assert data["status"] == "completed"
    assert sum(event["type"] == "context" for event in events) == 1
    assert sum(
        event["type"] == "mission" and "readiness" in event for event in events
    ) == 1
    assert sum(
        event["type"] == "mission"
        and "readiness" not in event
        for event in events
    ) == 1
    assert sum(event["type"] == "done" for event in events) == 1
    persisted = client.get(
        f"/api/copilot/sessions/{session['id']}", headers=auth_headers
    ).json()["data"]
    assistant_events = persisted["messages"][-1]["content"]["events"]
    assert assistant_events == [event for event in events if event["type"] != "done"]


@pytest.mark.parametrize(
    ("follow_up", "expected_counts"),
    [
        ("你好", {"plan": 1, "message": 1}),
        ("列出我的工作流", {"plan": 2, "tool": 1}),
    ],
)
def test_non_annotation_follow_up_after_annotation_keeps_current_events_once(
    follow_up: str,
    expected_counts: dict[str, int],
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _annotation_project(db, user)
    monkeypatch.setattr(
        "app.copilot.annotation.nodes.plan_annotation_actions",
        lambda _capsule: AnnotationPlan(
            intent="annotation_setup",
            reply="请检查当前标注范围。",
            mission_update={},
            proposed_actions=[],
            navigation=None,
        ),
    )
    session = client.post("/api/copilot/sessions", headers=auth_headers, json={}).json()["data"]
    annotation = client.post(
        f"/api/copilot/sessions/{session['id']}/messages",
        headers=auth_headers,
        json={
            "content": "检查标注范围",
            "context": {
                "workspace_slug": workspace.slug,
                "project_slug": project.slug,
                "dataset_id": dataset.id,
            },
        },
    )
    assert annotation.status_code == 200
    assert annotation.json()["data"]["status"] == "completed"

    response = client.post(
        f"/api/copilot/sessions/{session['id']}/messages",
        headers=auth_headers,
        json={"content": follow_up},
    )

    assert response.status_code == 200
    events = response.json()["data"]["events"]
    for event_type, count in expected_counts.items():
        assert sum(event["type"] == event_type for event in events) == count
    assert not any(
        event["type"] in {"context", "mission", "verification"}
        for event in events
    )
    persisted = client.get(
        f"/api/copilot/sessions/{session['id']}", headers=auth_headers
    ).json()["data"]
    assert persisted["messages"][-1]["content"]["events"] == [
        event for event in events if event["type"] != "done"
    ]


def test_enabled_write_proposal_applies_and_verifies_after_resume(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _annotation_project(db, user)

    def _write_plan(_capsule) -> AnnotationPlan:
        return AnnotationPlan(
            intent="annotation_setup",
            reply="建议更新模板。",
            mission_update={},
            proposed_actions=[
                AnnotationActionDraft(
                    action_type="update_annotation_template",
                    arguments={"project_id": project.id, "template": "<View/>"},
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
        )

    monkeypatch.setattr("app.copilot.annotation.nodes.plan_annotation_actions", _write_plan)
    created = client.post("/api/copilot/sessions", headers=auth_headers, json={})
    session_id = created.json()["data"]["id"]
    response = client.post(
        f"/api/copilot/sessions/{session_id}/messages",
        headers=auth_headers,
        json={
            "content": "更新标注模板",
            "context": {
                "workspace_slug": workspace.slug,
                "project_slug": project.slug,
                "dataset_id": dataset.id,
                "batch_id": "graph-batch",
            },
        },
    )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["status"] == "waiting_approval"
    assert sum(event["type"] == "approval_required" for event in data["events"]) == 1
    assert not any(event["type"] == "interrupt" for event in data["events"])
    assert data["pending_action"]["review_kind"] == "approval"

    approved = client.post(
        f"/api/copilot/sessions/{session_id}/approve",
        headers=auth_headers,
        json={"action_id": data["pending_action"]["id"], "approved": True},
    )

    assert approved.status_code == 200
    resumed = approved.json()["data"]
    assert resumed["status"] == "completed"
    assert not any(event["type"] == "action_proposed" for event in resumed["events"]), resumed["events"]
    assert not any(event["type"] == "approval_required" for event in resumed["events"])
    assert any(event["type"] == "verification" for event in resumed["events"]), resumed
    assert resumed["session"]["annotation_state"]["mission"] is not None
    assert resumed["session"]["annotation_state"]["mission"]["scope"]["dataset_id"] == dataset.id
    assert resumed["session"]["annotation_state"]["verification"]["verified"] is True
    db.refresh(project)
    assert project.label_config_xml == "<View/>"


def test_message_context_rejects_unknown_fields(client: TestClient, auth_headers: dict[str, str]) -> None:
    created = client.post("/api/copilot/sessions", headers=auth_headers, json={})
    response = client.post(
        f"/api/copilot/sessions/{created.json()['data']['id']}/messages",
        headers=auth_headers,
        json={"content": "标注", "context": {"unexpected": True}},
    )

    assert response.status_code == 422

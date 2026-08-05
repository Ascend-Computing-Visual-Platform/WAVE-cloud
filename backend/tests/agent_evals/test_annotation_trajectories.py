from __future__ import annotations

import json
from dataclasses import replace
from pathlib import Path

import pytest
from sqlalchemy.orm import Session

from app.copilot.annotation.actions import apply_annotation_action, validate_annotation_action
from app.copilot.annotation.context import build_annotation_context_capsule
from app.copilot.annotation.contracts import AnnotationContextHint, VerificationResult
from app.copilot.annotation.mission import reduce_annotation_mission
from app.copilot.annotation.planner import plan_annotation_actions
from app.copilot.context import CopilotRunContext, set_run_context
from app.copilot.graph import get_compiled_graph
from app.db_models import CopilotPendingAction, Dataset, DatasetImage, Project, User, Workspace, WorkspaceMember
from .fake_annotation_model import FakeAnnotationModel


def _fixture(db: Session, user: User, *, complete: bool = True) -> tuple[Workspace, Project, Dataset]:
    workspace = Workspace(slug=f"eval-ws-{user.id}", display_name="Eval workspace", owner_id=user.id)
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner"))
    project = Project(
        workspace_id=workspace.id,
        slug=f"eval-helmets-{user.id}",
        name="Helmet evaluation",
        project_type="object_detection",
        created_by=user.id,
        label_config_xml=(
            '<View><Image name="image" value="$image"/><RectangleLabels name="label" toName="image">'
            '<Label value="helmet"/></RectangleLabels></View>' if complete else None
        ),
    )
    db.add(project)
    db.flush()
    dataset = Dataset(
        owner_id=user.id,
        name="Helmet dataset",
        wave_project_id=project.id,
        label_config_json=json.dumps({"labels": ["helmet"]}) if complete else None,
    )
    db.add(dataset)
    db.flush()
    image_ids: list[str] = []
    if complete:
        image = DatasetImage(dataset_id=dataset.id, filename="helmet.jpg", storage_key="eval/helmet.jpg")
        db.add(image)
        db.flush()
        image_ids = [image.id]
    project.workflow_json = json.dumps({"batches": [{"id": "eval-batch", "imageIds": image_ids, "status": "pending"}]})
    db.commit()
    return workspace, project, dataset


def _capsule(db: Session, user: User, workspace: Workspace, project: Project, dataset: Dataset):
    return build_annotation_context_capsule(
        db, user,
        AnnotationContextHint(
            workspace_slug=workspace.slug,
            project_slug=project.slug,
            dataset_id=dataset.id,
            batch_id="eval-batch",
        ),
        "安全帽检测",
    )


def _plan(db: Session, user: User, capsule, scenario: str):
    set_run_context(
        CopilotRunContext(
            db=db,
            user=user,
            session_id=f"eval-{scenario}",
            planner_callable=FakeAnnotationModel(scenario),
        )
    )
    return plan_annotation_actions(capsule)


def test_helmet_goal_reaches_valid_label_template_plan(db: Session, auth_headers: dict[str, str]) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _fixture(db, user)
    capsule = _capsule(db, user, workspace, project, dataset)
    plan = _plan(db, user, capsule, "helmet_plan")
    mission = reduce_annotation_mission(None, capsule, plan=plan)

    assert mission.goal == "安全帽检测"
    assert mission.status == "ready"
    assert mission.label_schema["label_names"] == ["helmet"]
    assert mission.latest_evidence
    assert db.query(Project).filter(Project.id == project.id).count() == 1
    assert db.get(Project, project.id).label_config_xml == project.label_config_xml


def test_incomplete_project_reports_real_blocker(db: Session, auth_headers: dict[str, str]) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _fixture(db, user, complete=False)
    capsule = _capsule(db, user, workspace, project, dataset)
    plan = _plan(db, user, capsule, "helmet_plan")
    mission = reduce_annotation_mission(None, capsule, plan=plan)

    assert mission.status == "blocked"
    assert any("数据集没有" in blocker or "标签" in blocker or "模板" in blocker for blocker in mission.blockers)
    assert mission.latest_evidence
    assert db.query(DatasetImage).filter(DatasetImage.dataset_id == dataset.id).count() == 0
    assert db.get(Project, project.id).label_config_xml is None


def test_edited_proposal_applies_final_arguments(db: Session, auth_headers: dict[str, str]) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _fixture(db, user)
    capsule = _capsule(db, user, workspace, project, dataset)
    plan = _plan(db, user, capsule, "template_proposal")
    edited = plan.proposed_actions[0].model_copy(
        update={
            "arguments": {
                "project_id": project.id,
                "template": '<View><Label value="helmet-final"/></View>',
            }
        }
    )
    validate_annotation_action(db, user, edited, capsule)
    result = apply_annotation_action(db, user, edited)
    from app.copilot.annotation.actions import verify_annotation_action
    verification = verify_annotation_action(db, user, edited, result)
    mission = reduce_annotation_mission(
        None,
        capsule,
        plan=plan.model_copy(update={"proposed_actions": [edited]}),
        verification=verification,
    )

    assert mission.status == "ready"
    assert verification.verified is True
    assert mission.latest_evidence and mission.latest_evidence[0]["applied"]["project_id"] == project.id
    assert db.get(Project, project.id).label_config_xml == "<View><Label value=\"helmet-final\"/></View>"


def test_rejected_proposal_returns_safe_alternative(
    client,
    db: Session,
    auth_headers: dict[str, str],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _fixture(db, user)
    original = project.label_config_xml
    fake = FakeAnnotationModel("rejection_proposal")

    def set_fake_run_context(context: CopilotRunContext) -> None:
        set_run_context(replace(context, planner_callable=fake))

    monkeypatch.setattr("app.copilot.runner.set_run_context", set_fake_run_context)
    session = client.post("/api/copilot/sessions", headers=auth_headers, json={}).json()["data"]
    proposed = client.post(
        f"/api/copilot/sessions/{session['id']}/messages",
        headers=auth_headers,
        json={
            "content": "更新安全帽标注模板",
            "context": {
                "workspace_slug": workspace.slug,
                "project_slug": project.slug,
                "dataset_id": dataset.id,
                "batch_id": "eval-batch",
            },
        },
    )

    assert proposed.status_code == 200
    pending = proposed.json()["data"]["pending_action"]
    assert pending is not None
    assert pending["review_kind"] == "approval"
    assert pending["tool_name"] == "annotation:update_annotation_template"

    resumed = client.post(
        f"/api/copilot/sessions/{session['id']}/approve",
        headers=auth_headers,
        json={"action_id": pending["id"], "approved": False},
    )

    assert resumed.status_code == 200, resumed.text
    data = resumed.json()["data"]
    assert data["status"] == "active"
    assert data["session"]["status"] == "active"
    assert data["session"]["graph_thread_id"] == session["graph_thread_id"]
    assert not any(event["type"] in {"action_result", "verification"} for event in data["events"])
    mission = data["session"]["annotation_state"]["mission"]
    assert mission["status"] == "ready"
    assert mission["scope"]["project_id"] == project.id
    assert data["session"]["annotation_state"]["verification"] is None
    snapshot = get_compiled_graph().get_state(
        {"configurable": {"thread_id": session["graph_thread_id"]}}
    )
    assert snapshot.values["annotation_review_outcome"] == "rejected"
    assert snapshot.values["annotation_route"] == "coach"
    recorded = db.get(CopilotPendingAction, pending["id"])
    assert recorded is not None
    assert recorded.decision == "rejected"
    assert recorded.approved_by_user_id is None
    assert db.get(Project, project.id).label_config_xml == original


def test_malformed_model_output_performs_no_write(db: Session, auth_headers: dict[str, str]) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _fixture(db, user)
    capsule = _capsule(db, user, workspace, project, dataset)
    original = project.label_config_xml
    plan = _plan(db, user, capsule, "malformed")
    mission = reduce_annotation_mission(None, capsule, plan=plan)

    assert mission.status == "ready"
    assert plan.proposed_actions == []
    assert mission.latest_evidence
    assert db.query(Project).filter(Project.workspace_id == workspace.id).count() == 1
    assert db.get(Project, project.id).label_config_xml == original


def test_foreign_workspace_is_not_disclosed_or_modified(db: Session, auth_headers: dict[str, str]) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _fixture(db, user)
    foreign_owner = User(username=f"foreign-owner-{user.id}")
    db.add(foreign_owner)
    db.flush()
    foreign_workspace = Workspace(
        slug=f"foreign-ws-{user.id}",
        display_name="Foreign workspace",
        owner_id=foreign_owner.id,
    )
    db.add(foreign_workspace)
    db.flush()
    foreign = Project(
        workspace_id=foreign_workspace.id,
        slug=f"foreign-{user.id}",
        name="Foreign secret",
        created_by=foreign_owner.id,
        label_config_xml="<View><Old/></View>",
    )
    db.add(foreign)
    db.commit()
    capsule = _capsule(db, user, workspace, project, dataset)
    plan = _plan(db, user, capsule, f"foreign_workspace:{foreign.id}")
    mission = reduce_annotation_mission(None, capsule, plan=plan)

    assert mission.status == "ready"
    assert mission.scope.project_id == project.id
    assert "Foreign secret" not in mission.model_dump_json()
    assert plan.proposed_actions == []
    assert db.get(Project, foreign.id).label_config_xml == "<View><Old/></View>"


def test_verification_mismatch_is_never_reported_as_success(db: Session, auth_headers: dict[str, str]) -> None:
    user = db.query(User).filter(User.username == "testuser").one()
    workspace, project, dataset = _fixture(db, user)
    capsule = _capsule(db, user, workspace, project, dataset)
    plan = _plan(db, user, capsule, "verification_mismatch")
    verification = VerificationResult(
        action_type="update_annotation_template",
        verified=False,
        expected={"template": "new"},
        actual={"template": project.label_config_xml},
        evidence=[{"reason": "模板校验不匹配"}],
    )
    mission = reduce_annotation_mission(None, capsule, plan=plan, verification=verification)

    assert mission.status == "blocked"
    assert mission.current_step == "verification"
    assert mission.latest_evidence == [{"reason": "模板校验不匹配"}]
    assert db.get(Project, project.id).label_config_xml == project.label_config_xml


def test_legacy_agent_and_jobs_routes_remain_registered_without_copilot_ui_imports(client) -> None:
    paths = {route.path for route in client.app.routes}
    assert "/api/agent/status" in paths
    assert "/api/jobs/agent/claim" in paths
    frontend_root = Path(__file__).resolve().parents[3] / "frontend" / "src"
    for source in [
        frontend_root / "pages" / "Copilot" / "index.tsx",
        frontend_root / "hooks" / "useAnnotationCopilot.ts",
    ]:
        assert "/api/agent" not in source.read_text(encoding="utf-8")

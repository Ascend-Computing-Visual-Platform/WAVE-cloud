from __future__ import annotations

import json

import onnx
import pytest
from fastapi.testclient import TestClient
from onnx import TensorProto, helper
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db_models import (
    AgentAuditEvent,
    AgentTurnTrace,
    AnnotationTask,
    ComputeSession,
    CopilotPendingAction,
    Dataset,
    DatasetImage,
    DeploymentService,
    ModelFile,
    Project,
    ProjectVersion,
    SavedWorkflow,
    TrainingJob,
    User,
    Workspace,
    WorkspaceMember,
)
from app.storage_local import write_local_file


def _tiny_onnx_bytes() -> bytes:
    input_info = helper.make_tensor_value_info(
        "images", TensorProto.FLOAT, [1, 3, 8, 8]
    )
    output_info = helper.make_tensor_value_info(
        "output", TensorProto.FLOAT, [1, 3, 8, 8]
    )
    graph = helper.make_graph(
        [helper.make_node("Identity", ["images"], ["output"])],
        "wave-agent-e2e-model",
        [input_info],
        [output_info],
    )
    model = helper.make_model(
        graph,
        producer_name="wave-agent-tests",
        opset_imports=[helper.make_opsetid("", 13)],
    )
    model.ir_version = 10
    onnx.checker.check_model(model)
    return model.SerializeToString()


def _project_fixture(db: Session) -> dict:
    owner = db.execute(select(User).where(User.username == "testuser")).scalar_one()
    other = User(username="agent-other", password_hash="x")
    db.add(other)
    db.flush()
    workspace = Workspace(
        slug="agent-e2e",
        display_name="Agent E2E",
        owner_id=owner.id,
    )
    other_workspace = Workspace(
        slug="agent-other",
        display_name="Other",
        owner_id=other.id,
    )
    db.add_all([workspace, other_workspace])
    db.flush()
    db.add_all(
        [
            WorkspaceMember(
                workspace_id=workspace.id,
                user_id=owner.id,
                role="owner",
            ),
            WorkspaceMember(
                workspace_id=other_workspace.id,
                user_id=other.id,
                role="owner",
            ),
        ]
    )
    project = Project(
        workspace_id=workspace.id,
        slug="vision",
        name="Vision Project",
        visibility="private",
        created_by=owner.id,
    )
    hidden_project = Project(
        workspace_id=other_workspace.id,
        slug="hidden",
        name="Hidden Project",
        visibility="private",
        created_by=other.id,
    )
    db.add_all([project, hidden_project])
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
        created_by=owner.id,
    )
    dataset = Dataset(
        owner_id=owner.id,
        name="vision-dataset",
        wave_project_id=project.id,
    )
    db.add_all([version, dataset])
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
    version.image_ids_json = json.dumps([train_image.id, valid_image.id])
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
    model_bytes = _tiny_onnx_bytes()
    write_local_file("models/best.onnx", model_bytes, "application/octet-stream")
    model = ModelFile(
        owner_id=owner.id,
        wave_project_id=project.id,
        filename="best.onnx",
        storage_key="models/best.onnx",
        size_bytes=len(model_bytes),
    )
    db.add(model)
    db.commit()
    return {
        "owner": owner,
        "workspace": workspace,
        "project": project,
        "hidden_project": hidden_project,
        "version": version,
        "dataset": dataset,
        "model": model,
    }


def _new_session(
    client: TestClient,
    headers: dict[str, str],
    data: dict,
    *,
    provider: str = "deepseek",
    model: str = "deepseek-v4-flash",
) -> str:
    response = client.post(
        "/api/v1/agent/sessions",
        headers=headers,
        json={
            "workspace": data["workspace"].slug,
            "project": data["project"].slug,
            "provider": provider,
            "model": model,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["data"]["id"]


def test_builtin_overview_uses_live_scoped_data_and_shared_trace(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    data = _project_fixture(db)
    session_id = _new_session(client, auth_headers, data)
    response = client.post(
        f"/api/v1/agent/sessions/{session_id}/messages",
        headers=auth_headers,
        json={
            "content": (
                "分析当前项目的数据、训练任务和模型状态，" "告诉我下一步应该做什么。"
            )
        },
    )
    assert response.status_code == 200, response.text
    result = response.json()["data"]
    assert result["skill"] == "wave-project-overview"
    assert result["degraded_mode"] is True
    tool_event = next(
        event for event in result["events"] if event["type"] == "tool_result"
    )
    overview = tool_event["result"]
    assert overview["project"]["id"] == data["project"].id
    assert overview["datasets"][0]["id"] == data["dataset"].id
    assert data["hidden_project"].name not in response.text

    trace = db.execute(
        select(AgentTurnTrace).where(AgentTurnTrace.session_id == session_id)
    ).scalar_one()
    assert trace.source == "builtin"
    assert trace.skill_name == "wave-project-overview"
    assert json.loads(trace.tools_json) == ["project_overview"]

    forbidden = client.post(
        "/api/v1/agent/sessions",
        headers=auth_headers,
        json={
            "workspace": data["workspace"].slug,
            "project": data["hidden_project"].id,
        },
    )
    assert forbidden.status_code == 404
    assert "Hidden Project" not in forbidden.text


def test_builtin_workflow_skill_clarifies_then_persists_editable_dag(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    data = _project_fixture(db)
    session_id = _new_session(client, auth_headers, data)

    question_response = client.post(
        f"/api/v1/agent/sessions/{session_id}/messages",
        headers=auth_headers,
        json={"content": "构建停车区域车辆停留时长工作流"},
    )
    assert question_response.status_code == 200, question_response.text
    question_turn = question_response.json()["data"]
    assert question_turn["skill"] == "wave-build-workflow"
    assert question_turn["status"] == "needs_input"
    interaction = question_turn["response"]["interaction"]
    assert interaction["type"] == "choice"
    assert interaction["options"][0]["recommended"] is True

    build_response = client.post(
        f"/api/v1/agent/sessions/{session_id}/messages",
        headers=auth_headers,
        json={"content": "视频文件"},
    )
    assert build_response.status_code == 200, build_response.text
    build_turn = build_response.json()["data"]
    assert build_turn["skill"] == "wave-build-workflow"
    assert build_turn["status"] == "completed"
    assert build_turn["response"]["resources"][0]["kind"] == "workflow"
    assert "proposal_id" not in build_turn["response"]

    row = (
        db.execute(
            select(SavedWorkflow)
            .where(SavedWorkflow.owner_id == data["owner"].id)
            .order_by(SavedWorkflow.id.desc())
        )
        .scalars()
        .first()
    )
    assert row is not None
    spec = json.loads(row.definition_json)
    assert spec["metadata"]["draft"] is True
    assert spec["metadata"]["scenario"] == "dwell"
    assert len(spec["steps"]) >= 8
    assert len(spec["_positions"]["steps"]) == len(spec["steps"])
    assert (
        not db.execute(
            select(CopilotPendingAction).where(
                CopilotPendingAction.session_id == session_id,
                CopilotPendingAction.decision == "pending",
            )
        )
        .scalars()
        .first()
    )


def test_builtin_training_requires_approval_and_executes_exactly_once(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    data = _project_fixture(db)
    session_id = _new_session(client, auth_headers, data)
    before_jobs = db.scalar(select(func.count()).select_from(TrainingJob))
    before_compute = db.scalar(select(func.count()).select_from(ComputeSession))

    response = client.post(
        f"/api/v1/agent/sessions/{session_id}/messages",
        headers=auth_headers,
        json={"content": ("使用当前版本在 ModelArts 上训练 YOLO11n，一轮即可。")},
    )
    assert response.status_code == 200, response.text
    turn = response.json()["data"]
    assert turn["skill"] == "wave-train-yolo"
    assert turn["status"] == "waiting_approval"
    proposal_event = next(
        event for event in turn["events"] if event["type"] == "proposal"
    )
    proposal = proposal_event["result"]
    assert proposal["payload"]["parameters"]["epochs"] == 1
    assert proposal["payload"]["provider"] == "huawei_cloud"
    assert proposal["payload"]["creates_real_cost"] is False
    assert proposal["payload"]["defaults_applied"] == {
        "epochs": False,
        "batch": True,
        "imgsz": True,
        "optimizer": True,
        "provider": False,
    }
    assert db.scalar(select(func.count()).select_from(TrainingJob)) == before_jobs
    assert db.scalar(select(func.count()).select_from(ComputeSession)) == before_compute

    detail = client.get(
        f"/api/v1/agent/sessions/{session_id}",
        headers=auth_headers,
    ).json()["data"]
    pending = detail["pending_action"]
    assert pending["risk_tier"] == 2
    assert pending["approval_required"] is True

    approved = client.post(
        f"/api/v1/agent/sessions/{session_id}/approve",
        headers=auth_headers,
        json={"action_id": pending["id"], "approved": True},
    )
    assert approved.status_code == 200, approved.text
    execution = approved.json()["data"]["proposal"]["execution_result"]
    assert execution["execution_mode"] == "fake_provider"
    assert execution["creates_real_cost"] is False
    assert db.scalar(select(func.count()).select_from(TrainingJob)) == before_jobs + 1
    assert (
        db.scalar(select(func.count()).select_from(ComputeSession))
        == before_compute + 1
    )

    monitored = client.post(
        f"/api/v1/agent/sessions/{session_id}/messages",
        headers=auth_headers,
        json={"content": "$wave-monitor-training 显示当前任务状态和训练日志。"},
    )
    assert monitored.status_code == 200, monitored.text
    monitored_turn = monitored.json()["data"]
    assert monitored_turn["skill"] == "wave-monitor-training"
    started_tools = [
        event["tool"]
        for event in monitored_turn["events"]
        if event["type"] == "tool_started"
    ]
    assert started_tools == ["training_status", "training_logs"]
    log_result = next(
        event["result"]
        for event in monitored_turn["events"]
        if event["type"] == "tool_result" and event["tool"] == "training_logs"
    )
    assert log_result["returned_chars"] <= 4000

    repeated = client.post(
        f"/api/v1/agent/sessions/{session_id}/approve",
        headers=auth_headers,
        json={"action_id": pending["id"], "approved": True},
    )
    assert repeated.status_code == 200
    assert (
        repeated.json()["data"]["proposal"]["execution_result"]["job_id"]
        == execution["job_id"]
    )
    assert db.scalar(select(func.count()).select_from(TrainingJob)) == before_jobs + 1
    assert (
        db.scalar(select(func.count()).select_from(ComputeSession))
        == before_compute + 1
    )


def test_builtin_onnx_key_is_returned_once_and_never_persisted_plaintext(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    data = _project_fixture(db)
    session_id = _new_session(
        client,
        auth_headers,
        data,
        provider="pangu",
        model="pangu-nlp-n1-32k",
    )
    response = client.post(
        f"/api/v1/agent/sessions/{session_id}/messages",
        headers=auth_headers,
        json={"content": ("$wave-publish-onnx 把当前 ONNX 模型发布为推理服务。")},
    )
    assert response.status_code == 200, response.text
    assert response.json()["data"]["status"] == "waiting_approval"
    started_tools = [
        event["tool"]
        for event in response.json()["data"]["events"]
        if event["type"] == "tool_started"
    ]
    assert started_tools == ["models_get", "deployment_prepare"]
    detail = client.get(
        f"/api/v1/agent/sessions/{session_id}", headers=auth_headers
    ).json()["data"]
    proposal_id = detail["pending_action"]["id"]

    approved = client.post(
        f"/api/v1/agent/sessions/{session_id}/approve",
        headers=auth_headers,
        json={"action_id": proposal_id, "approved": True},
    )
    assert approved.status_code == 200, approved.text
    raw_key = approved.json()["data"]["one_time_api_key"]
    assert raw_key.startswith("wave_sk_")
    assert db.scalar(select(func.count()).select_from(DeploymentService)) == 1

    stored_proposal = db.get(CopilotPendingAction, proposal_id)
    assert raw_key not in (stored_proposal.execution_result_json or "")
    session_detail = client.get(
        f"/api/v1/agent/sessions/{session_id}", headers=auth_headers
    )
    assert raw_key not in session_detail.text
    audits = db.execute(select(AgentAuditEvent)).scalars().all()
    assert all(raw_key not in (audit.detail_json or "") for audit in audits)

    repeated = client.post(
        f"/api/v1/agent/sessions/{session_id}/approve",
        headers=auth_headers,
        json={"action_id": proposal_id, "approved": True},
    )
    assert repeated.status_code == 200
    assert repeated.json()["data"]["one_time_api_key"] is None
    assert db.scalar(select(func.count()).select_from(DeploymentService)) == 1


def test_llm_model_selection_is_validated_without_exposing_system_key(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch,
) -> None:
    data = _project_fixture(db)
    deepseek_id = _new_session(client, auth_headers, data)
    pangu_id = _new_session(
        client,
        auth_headers,
        data,
        provider="pangu",
        model="pangu-nlp-n2-reasoner-32k",
    )
    assert deepseek_id != pangu_id

    invalid = client.post(
        "/api/v1/agent/sessions",
        headers=auth_headers,
        json={
            "workspace": data["workspace"].slug,
            "project": data["project"].slug,
            "provider": "deepseek",
            "model": "pangu-nlp-n1-32k",
        },
    )
    assert invalid.status_code == 422

    secret = "must-never-reach-browser"
    monkeypatch.setenv("VELA_LLM_API_KEY", secret)
    from app.config import get_settings

    get_settings.cache_clear()
    status = client.get("/api/v1/agent/llm/status", headers=auth_headers)
    assert status.status_code == 200
    assert secret not in status.text
    assert "api_key" not in status.text.casefold()


@pytest.mark.parametrize(
    ("skill", "expected_text"),
    [
        ("wave-project-overview", "多个项目"),
        ("wave-dataset-audit", "多个数据集"),
        ("wave-train-yolo", "没有可训练的数据集版本"),
        ("wave-monitor-training", "没有训练任务"),
        ("wave-publish-onnx", "没有已归属、可发布的 ONNX 模型"),
    ],
)
def test_each_skill_asks_for_missing_or_ambiguous_context(
    skill: str,
    expected_text: str,
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
) -> None:
    data = _project_fixture(db)
    session_payload: dict[str, object] = {
        "workspace": data["workspace"].slug,
    }
    if skill == "wave-project-overview":
        sibling = Project(
            workspace_id=data["workspace"].id,
            slug="second",
            name="Second Project",
            visibility="private",
            created_by=data["owner"].id,
        )
        db.add(sibling)
    else:
        session_payload["project"] = data["project"].slug
    if skill == "wave-dataset-audit":
        db.add(
            Dataset(
                owner_id=data["owner"].id,
                name="another-dataset",
                wave_project_id=data["project"].id,
            )
        )
    elif skill == "wave-train-yolo":
        db.delete(data["version"])
    elif skill == "wave-publish-onnx":
        db.delete(data["model"])
    db.commit()

    created = client.post(
        "/api/v1/agent/sessions",
        headers=auth_headers,
        json=session_payload,
    )
    assert created.status_code == 200, created.text
    session_id = created.json()["data"]["id"]
    response = client.post(
        f"/api/v1/agent/sessions/{session_id}/messages",
        headers=auth_headers,
        json={"content": f"${skill} 请执行。"},
    )
    assert response.status_code == 200, response.text
    turn = response.json()["data"]
    assert turn["status"] == "needs_input"
    assert expected_text in turn["response"]["text"]

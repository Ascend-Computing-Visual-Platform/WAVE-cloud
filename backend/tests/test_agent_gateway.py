from __future__ import annotations

import json

import onnx
import pytest
from onnx import TensorProto, helper
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db_models import (
    AnnotationTask,
    AgentTurnTrace,
    ComputeSession,
    Dataset,
    DatasetImage,
    DeploymentApiKey,
    DeploymentService,
    ModelFile,
    Project,
    ProjectVersion,
    TrainingJob,
    User,
    Workspace,
    WorkspaceMember,
)
from app.services.agent_gateway import (
    AgentGatewayError,
    AgentPrincipal,
    AgentToolGateway,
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
        "wave-agent-test-model",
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


def _fixture(db: Session) -> dict:
    owner = User(username="vela-owner", password_hash="x")
    other = User(username="vela-other", password_hash="x")
    db.add_all([owner, other])
    db.flush()
    workspace = Workspace(slug="vela-ws", display_name="VELA", owner_id=owner.id)
    other_workspace = Workspace(
        slug="other-ws", display_name="Other", owner_id=other.id
    )
    db.add_all([workspace, other_workspace])
    db.flush()
    db.add_all(
        [
            WorkspaceMember(workspace_id=workspace.id, user_id=owner.id, role="owner"),
            WorkspaceMember(
                workspace_id=other_workspace.id, user_id=other.id, role="owner"
            ),
        ]
    )
    project = Project(
        workspace_id=workspace.id,
        slug="vision",
        name="Vision",
        visibility="private",
        created_by=owner.id,
    )
    other_project = Project(
        workspace_id=other_workspace.id,
        slug="secret",
        name="Secret",
        visibility="private",
        created_by=other.id,
    )
    db.add_all([project, other_project])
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
    dataset = Dataset(owner_id=owner.id, name="dataset", wave_project_id=project.id)
    db.add_all([version, dataset])
    db.flush()
    train_image = DatasetImage(
        dataset_id=dataset.id,
        filename="train.jpg",
        storage_key="train.jpg",
        split="train",
    )
    val_image = DatasetImage(
        dataset_id=dataset.id,
        filename="val.jpg",
        storage_key="val.jpg",
        split="val",
    )
    db.add_all([train_image, val_image])
    db.flush()
    version.image_ids_json = json.dumps([train_image.id, val_image.id])
    annotation = {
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
    db.add_all(
        [
            AnnotationTask(
                dataset_id=dataset.id,
                image_id=train_image.id,
                status="completed",
                annotation_json=json.dumps(annotation),
            ),
            AnnotationTask(
                dataset_id=dataset.id,
                image_id=val_image.id,
                status="completed",
                annotation_json=json.dumps(annotation),
            ),
        ]
    )
    model_bytes = _tiny_onnx_bytes()
    write_local_file("models/best.onnx", model_bytes, "application/octet-stream")
    model = ModelFile(
        owner_id=owner.id,
        filename="best.onnx",
        storage_key="models/best.onnx",
        size_bytes=len(model_bytes),
    )
    db.add(model)
    db.commit()
    return {
        "owner": owner,
        "other": other,
        "workspace": workspace,
        "project": project,
        "other_project": other_project,
        "version": version,
        "dataset": dataset,
        "model": model,
    }


def _principal(data: dict, **changes) -> AgentPrincipal:
    values = {
        "user_id": data["owner"].id,
        "workspace_id": data["workspace"].id,
        "source": "builtin",
        "project_id": data["project"].id,
        "skill_name": "wave-project-overview",
    }
    values.update(changes)
    return AgentPrincipal(**values)


def test_gateway_overview_and_audit_use_live_records(db: Session) -> None:
    data = _fixture(db)
    gateway = AgentToolGateway(db)
    overview = gateway.invoke(
        "project_overview", _principal(data), project_id=data["project"].id
    )
    assert overview["project"]["name"] == "Vision"
    assert overview["versions"][0]["train_count"] == 1
    assert overview["capabilities"]["generic_executor"] == "disabled"

    audit = gateway.invoke(
        "dataset_audit",
        _principal(data, skill_name="wave-dataset-audit"),
        dataset_id=data["dataset"].id,
    )
    assert audit["imageCount"] == 2
    assert audit["annotationCompletionRate"] == 100.0
    assert audit["notMeasured"]


def test_cross_user_project_is_non_disclosing_404(db: Session) -> None:
    data = _fixture(db)
    with pytest.raises(AgentGatewayError) as caught:
        AgentToolGateway(db).invoke(
            "projects_get",
            _principal(data),
            project_id=data["other_project"].id,
        )
    assert caught.value.status_code == 404
    assert "项目不存在" in str(caught.value)


def test_training_tier2_prepare_then_approve_exactly_once(db: Session) -> None:
    data = _fixture(db)
    gateway = AgentToolGateway(db)
    principal = _principal(data, skill_name="wave-train-yolo")
    before_jobs = db.scalar(select(func.count()).select_from(TrainingJob))
    before_compute = db.scalar(select(func.count()).select_from(ComputeSession))
    prepared = gateway.invoke(
        "training_prepare",
        principal,
        project_id=data["project"].id,
        version_id=data["version"].id,
        model="YOLO11n",
        epochs=1,
        batch=8,
        imgsz=640,
        optimizer="AdamW",
        provider="huawei_cloud",
        sku_id="huawei-modelarts-v100",
        max_hours=1,
        idempotency_key="train-once",
    )
    assert prepared["status"] == "pending"
    assert prepared["risk_tier"] == 2
    assert prepared["payload"]["creates_real_cost"] is False
    assert prepared["payload"]["annotation_readiness"]["status"] == "ready"
    assert db.scalar(select(func.count()).select_from(TrainingJob)) == before_jobs
    assert db.scalar(select(func.count()).select_from(ComputeSession)) == before_compute

    executed = gateway.resolve_proposal(
        principal, prepared["proposal_id"], decision="approved"
    )
    result = executed["execution_result"]
    assert result["execution_mode"] == "fake_provider"
    assert db.scalar(select(func.count()).select_from(TrainingJob)) == before_jobs + 1
    assert (
        db.scalar(select(func.count()).select_from(ComputeSession))
        == before_compute + 1
    )

    retried = gateway.resolve_proposal(
        principal, prepared["proposal_id"], decision="approved"
    )
    assert retried["execution_result"]["job_id"] == result["job_id"]
    assert db.scalar(select(func.count()).select_from(TrainingJob)) == before_jobs + 1
    assert (
        db.scalar(select(func.count()).select_from(ComputeSession))
        == before_compute + 1
    )


def test_training_rejects_incomplete_annotations_and_records_failure(
    db: Session,
) -> None:
    data = _fixture(db)
    task = (
        db.execute(
            select(AnnotationTask).where(
                AnnotationTask.dataset_id == data["dataset"].id
            )
        )
        .scalars()
        .first()
    )
    assert task is not None
    task.status = "in_progress"
    db.commit()
    principal = _principal(data, skill_name="wave-train-yolo")

    with pytest.raises(AgentGatewayError) as caught:
        AgentToolGateway(db).invoke(
            "training_prepare",
            principal,
            project_id=data["project"].id,
            version_id=data["version"].id,
            model="YOLO11n",
            epochs=1,
            batch=8,
            imgsz=640,
            optimizer="AdamW",
            provider="huawei_cloud",
            sku_id="huawei-modelarts-v100",
        )

    assert caught.value.code == "annotation_not_ready"
    trace = (
        db.execute(select(AgentTurnTrace).order_by(AgentTurnTrace.created_at.desc()))
        .scalars()
        .first()
    )
    assert trace is not None
    assert trace.status == "failed"
    assert trace.skill_name == "wave-train-yolo"
    assert json.loads(trace.tools_json) == ["training_prepare"]
    assert trace.error_code == "annotation_not_ready"


def test_mcp_cannot_resolve_its_own_proposal(db: Session) -> None:
    data = _fixture(db)
    gateway = AgentToolGateway(db)
    builtin = _principal(data, skill_name="wave-publish-onnx")
    prepared = gateway.invoke(
        "deployment_prepare",
        builtin,
        model_id=data["model"].id,
        name="detector",
    )
    mcp = _principal(
        data,
        source="mcp",
        scopes=frozenset(
            {"agent:read", "agent:write", "deployment:read", "deployment:create"}
        ),
    )
    with pytest.raises(AgentGatewayError, match="不能批准"):
        gateway.resolve_proposal(mcp, prepared["proposal_id"], decision="approved")


def test_onnx_approval_creates_one_service_and_hashed_key(db: Session) -> None:
    data = _fixture(db)
    gateway = AgentToolGateway(db)
    principal = _principal(data, skill_name="wave-publish-onnx")
    model_status = gateway.invoke("models_get", principal, model_id=data["model"].id)
    assert model_status["onnx_ready"] is True
    assert model_status["validation"]["runtime"] == "onnxruntime-cpu"
    prepared = gateway.invoke(
        "deployment_prepare",
        principal,
        model_id=data["model"].id,
        name="detector",
        idempotency_key="deploy-once",
    )
    executed = gateway.resolve_proposal(
        principal, prepared["proposal_id"], decision="approved"
    )
    raw_key = executed["execution_result"]["api_key"]
    assert raw_key.startswith("wave_sk_")
    assert db.scalar(select(func.count()).select_from(DeploymentService)) == 1
    stored = db.execute(select(DeploymentApiKey)).scalar_one()
    assert stored.key_hash != raw_key
    assert raw_key not in stored.key_hash

    again = gateway.resolve_proposal(
        principal, prepared["proposal_id"], decision="approved"
    )
    assert again["execution_result"]["id"] == executed["execution_result"]["id"]
    assert db.scalar(select(func.count()).select_from(DeploymentService)) == 1


def test_gateway_never_registers_generic_executor_tools() -> None:
    with pytest.raises(ValueError, match="已关闭"):
        from app.vela.policy import policy_for

        policy_for("execute_shell_readonly")


def test_training_logs_are_bounded_and_excluded_from_status(db: Session) -> None:
    data = _fixture(db)
    long_log = "begin-" + ("x" * 20_000) + "-end"
    job = TrainingJob(
        owner_id=data["owner"].id,
        name="bounded-log",
        status="failed",
        mode="cloud",
        wave_project_id=data["project"].id,
        wave_version_id=data["version"].id,
        metrics_snapshot_json=json.dumps(
            {"last_log": long_log, "log_count": 200, "mAP50": 0.12}
        ),
    )
    db.add(job)
    db.commit()
    principal = _principal(data, skill_name="wave-monitor-training")
    gateway = AgentToolGateway(db)

    status = gateway.invoke("training_status", principal, job_id=job.id)
    assert "last_log" not in json.dumps(status, ensure_ascii=False)
    assert status["metrics"]["mAP50"] == 0.12
    assert status["recommendations"]

    logs = gateway.invoke("training_logs", principal, job_id=job.id, max_chars=500)
    assert logs["returned_chars"] == 500
    assert logs["available_chars"] == len(long_log)
    assert logs["truncated"] is True
    assert logs["tail"].endswith("-end")


def test_tier3_tools_require_second_confirmation_server_side(db: Session) -> None:
    data = _fixture(db)
    gateway = AgentToolGateway(db)
    principal = _principal(data, skill_name="wave-publish-onnx")
    for tool_name in (
        "compute_release",
        "deployment_delete",
        "deployment_key_rotate",
    ):
        with pytest.raises(AgentGatewayError) as caught:
            gateway.invoke(tool_name, principal, target_id="exact-target")
        assert caught.value.code == "approval_required"
        assert caught.value.status_code == 409

from __future__ import annotations

import json
from concurrent.futures import ThreadPoolExecutor
from threading import Event

import onnx
import pytest
from onnx import TensorProto, helper
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db_models import (
    AnnotationTask,
    AgentTurnTrace,
    ComputeSession,
    CopilotPendingAction,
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
from app.database import SessionLocal
from app.services.agent_gateway import (
    AgentGatewayError,
    AgentPrincipal,
    AgentToolGateway,
)
from app.services.dataset_audit import compute_dataset_audit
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
        wave_project_id=project.id,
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
    assert audit["measuredChecks"]["valid_detection_boxes"] == {
        "train": 1,
        "valid": 1,
        "test": 0,
        "total": 2,
    }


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


def test_idempotency_hashes_full_parameters_and_is_scoped(db: Session) -> None:
    data = _fixture(db)
    gateway = AgentToolGateway(db)
    principal = _principal(data, skill_name="wave-train-yolo")
    arguments = {
        "project_id": data["project"].id,
        "version_id": data["version"].id,
        "model": "YOLO11n",
        "epochs": 1,
        "batch": 8,
        "imgsz": 640,
        "optimizer": "AdamW",
        "provider": "huawei_cloud",
        "sku_id": "huawei-modelarts-v100",
        "max_hours": 1,
        "idempotency_key": "shared-client-key",
    }
    first = gateway.invoke("training_prepare", principal, **arguments)
    same = gateway.invoke("training_prepare", principal, **arguments)
    changed = gateway.invoke(
        "training_prepare",
        principal,
        **{**arguments, "epochs": 2},
    )
    assert same["proposal_id"] == first["proposal_id"]
    assert changed["proposal_id"] != first["proposal_id"]
    proposals = list(db.execute(select(CopilotPendingAction)).scalars().all())
    assert len(proposals) == 2
    assert all(len(row.idempotency_key or "") == 64 for row in proposals)
    assert all(row.idempotency_key != "shared-client-key" for row in proposals)

    no_key_arguments = {
        key: value for key, value in arguments.items() if key != "idempotency_key"
    }
    without_key_first = gateway.invoke(
        "training_prepare",
        principal,
        **no_key_arguments,
    )
    without_key_second = gateway.invoke(
        "training_prepare",
        principal,
        **no_key_arguments,
    )
    assert without_key_first["proposal_id"] != without_key_second["proposal_id"]

    other_model = ModelFile(
        owner_id=data["other"].id,
        wave_project_id=data["other_project"].id,
        filename="other.onnx",
        storage_key=data["model"].storage_key,
        size_bytes=data["model"].size_bytes,
    )
    db.add(other_model)
    db.commit()
    other_principal = AgentPrincipal(
        user_id=data["other"].id,
        workspace_id=data["other_project"].workspace_id,
        project_id=data["other_project"].id,
        source="builtin",
        skill_name="wave-publish-onnx",
    )
    owner_deploy = gateway.invoke(
        "deployment_prepare",
        _principal(data, skill_name="wave-publish-onnx"),
        model_id=data["model"].id,
        name="owner-service",
        idempotency_key="same-across-users",
    )
    other_deploy = gateway.invoke(
        "deployment_prepare",
        other_principal,
        model_id=other_model.id,
        name="other-service",
        idempotency_key="same-across-users",
    )
    assert owner_deploy["proposal_id"] != other_deploy["proposal_id"]


def test_concurrent_approval_claim_executes_exactly_once(
    db: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    data = _fixture(db)
    principal = _principal(data, skill_name="wave-train-yolo")
    prepared = AgentToolGateway(db).invoke(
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
        idempotency_key="concurrent-approval",
    )
    ids = {
        "user_id": principal.user_id,
        "workspace_id": principal.workspace_id,
        "project_id": principal.project_id,
    }
    # Release the setup session's SQLite read transaction before worker
    # sessions contend for the proposal claim.
    db.rollback()
    execution_started = Event()
    release_execution = Event()
    original = AgentToolGateway._execute_training

    def slow_execute(self, worker_principal, proposal, payload):
        execution_started.set()
        assert release_execution.wait(timeout=10)
        return original(self, worker_principal, proposal, payload)

    monkeypatch.setattr(AgentToolGateway, "_execute_training", slow_execute)

    def approve():
        session = SessionLocal()
        try:
            worker_principal = AgentPrincipal(
                **ids,
                source="builtin",
                skill_name="wave-train-yolo",
            )
            return AgentToolGateway(session).resolve_proposal(
                worker_principal,
                prepared["proposal_id"],
                decision="approved",
            )
        except AgentGatewayError as exc:
            return exc
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        first_future = pool.submit(approve)
        started = execution_started.wait(timeout=10)
        if not started:
            early_result = first_future.result(timeout=1)
            pytest.fail(
                "first approval did not enter executor: "
                f"{getattr(early_result, 'code', type(early_result).__name__)} "
                f"{early_result}"
            )
        second_future = pool.submit(approve)
        second = second_future.result(timeout=10)
        release_execution.set()
        first = first_future.result(timeout=10)

    assert first["status"] == "executed"
    assert isinstance(second, AgentGatewayError)
    assert second.code == "proposal_in_progress"
    verify = SessionLocal()
    try:
        assert verify.scalar(select(func.count()).select_from(TrainingJob)) == 1
        assert verify.scalar(select(func.count()).select_from(ComputeSession)) == 1
    finally:
        verify.close()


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


def test_training_requires_valid_boxes_in_both_train_and_validation(
    db: Session,
) -> None:
    data = _fixture(db)
    train_task = db.execute(
        select(AnnotationTask)
        .join(DatasetImage, DatasetImage.id == AnnotationTask.image_id)
        .where(
            AnnotationTask.dataset_id == data["dataset"].id,
            DatasetImage.split == "train",
        )
    ).scalar_one()
    train_task.annotation_json = json.dumps({"width": 100, "height": 100, "result": []})
    db.commit()
    with pytest.raises(AgentGatewayError) as caught:
        AgentToolGateway(db).invoke(
            "training_prepare",
            _principal(data, skill_name="wave-train-yolo"),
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
    assert caught.value.code == "detection_boxes_missing"


def test_training_handles_malformed_annotation_without_crashing(db: Session) -> None:
    data = _fixture(db)
    task = db.execute(select(AnnotationTask)).scalars().first()
    assert task is not None
    task.annotation_json = json.dumps(
        {
            "width": 100,
            "height": 100,
            "result": [
                {
                    "value": {
                        "rectanglelabels": ["target"],
                        "x": "not-a-number",
                        "y": 10,
                        "width": 20,
                        "height": 20,
                    }
                }
            ],
        }
    )
    db.commit()
    with pytest.raises(AgentGatewayError) as caught:
        AgentToolGateway(db).invoke(
            "training_prepare",
            _principal(data, skill_name="wave-train-yolo"),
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
    assert caught.value.code == "annotation_invalid"


def test_dataset_audit_bounds_large_result_collections(db: Session) -> None:
    data = _fixture(db)
    annotation_template = {
        "width": 100,
        "height": 100,
        "result": [
            {
                "original_width": 100,
                "original_height": 100,
                "value": {
                    "rectanglelabels": ["placeholder"],
                    "x": 10,
                    "y": 10,
                    "width": 20,
                    "height": 20,
                },
            }
        ],
    }
    images = [
        DatasetImage(
            dataset_id=data["dataset"].id,
            filename=f"bulk-{index}.jpg",
            storage_key=f"bulk/{index}.jpg",
            split="train" if index % 2 == 0 else "valid",
        )
        for index in range(501)
    ]
    db.add_all(images)
    db.flush()
    tasks = []
    for index, image in enumerate(images):
        annotation = json.loads(json.dumps(annotation_template))
        annotation["result"][0]["value"]["rectanglelabels"] = [f"class-{index}"]
        tasks.append(
            AnnotationTask(
                dataset_id=data["dataset"].id,
                image_id=image.id,
                status="completed",
                annotation_json=json.dumps(annotation),
            )
        )
    db.add_all(tasks)
    db.commit()

    result = compute_dataset_audit(db, data["dataset"])

    assert len(result["scatterPoints"]) == 500
    assert len(result["classes"]) == 100
    assert "scatterPoints" in result["truncatedFields"]
    assert "classes" in result["truncatedFields"]
    assert all(
        len(image_ids) <= 50 for image_ids in result["heatmap"]["cellImageMap"].values()
    )


def test_project_overview_excludes_sibling_project_models_and_deployments(
    db: Session,
) -> None:
    data = _fixture(db)
    sibling = Project(
        workspace_id=data["workspace"].id,
        slug="sibling",
        name="Sibling",
        visibility="private",
        created_by=data["owner"].id,
    )
    db.add(sibling)
    db.flush()
    sibling_model = ModelFile(
        owner_id=data["owner"].id,
        wave_project_id=sibling.id,
        filename="sibling.onnx",
        storage_key=data["model"].storage_key,
        size_bytes=data["model"].size_bytes,
    )
    db.add(sibling_model)
    db.flush()
    sibling_service = DeploymentService(
        owner_id=data["owner"].id,
        model_id=sibling_model.id,
        name="Sibling service",
        status="running",
        endpoint_path=f"/api/deploy/inference/{sibling_model.id}",
    )
    current_service = DeploymentService(
        owner_id=data["owner"].id,
        model_id=data["model"].id,
        name="Current service",
        status="running",
        endpoint_path=f"/api/deploy/inference/{data['model'].id}",
    )
    db.add_all([sibling_service, current_service])
    db.commit()

    overview = AgentToolGateway(db).invoke(
        "project_overview",
        _principal(data),
        project_id=data["project"].id,
    )
    assert {item["id"] for item in overview["models"]} == {data["model"].id}
    assert {item["id"] for item in overview["deployments"]} == {current_service.id}
    principal = _principal(data)
    with pytest.raises(AgentGatewayError) as model_error:
        AgentToolGateway(db).invoke(
            "models_get",
            principal,
            model_id=sibling_model.id,
        )
    assert model_error.value.status_code == 404
    with pytest.raises(AgentGatewayError) as deployment_error:
        AgentToolGateway(db).invoke(
            "deployment_status",
            principal,
            service_id=sibling_service.id,
        )
    assert deployment_error.value.status_code == 404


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

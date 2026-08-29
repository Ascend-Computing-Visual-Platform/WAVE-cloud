from __future__ import annotations

import base64
from collections import deque
from dataclasses import dataclass
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shlex
import tempfile
from threading import Event, Thread
import time
from typing import Any
import zipfile

import httpx
import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import SessionLocal
from app.db_models import (
    AnnotationTask,
    BillingAccount,
    BillingLedger,
    ComputeSession,
    Dataset,
    DatasetImage,
    TrainingJob,
)
from app.schemas.task_spec import TaskSpec
from app.services.imagefolder_dataset import (
    ImageFolderDatasetError,
    prepare_imagefolder_archive,
)
from app.services import obs as obs_service
from app.services.compute_market import estimate_cost_cents
from app.services.compute_providers.autodl import AutoDLClient, AutoDLError
from app.storage_local import local_path_for_key


class AutoDLProjectTrainingError(RuntimeError):
    pass


@dataclass(frozen=True)
class PreparedAutoDLDataset:
    archive_path: str
    dataset_id: str
    image_count: int
    box_count: int
    class_names: list[str]
    archive_bytes: int

    def summary(self) -> dict[str, Any]:
        return {
            "dataset_id": self.dataset_id,
            "image_count": self.image_count,
            "box_count": self.box_count,
            "class_names": self.class_names,
            "archive_bytes": self.archive_bytes,
        }


def prepare_autodl_yolo_dataset(
    db: Session,
    owner_id: int,
    task_spec: TaskSpec,
    settings: Settings | None = None,
    *,
    enforce_transfer_limits: bool = True,
) -> PreparedAutoDLDataset:
    s = settings or get_settings()
    is_segment = task_spec.task_type == "segment"
    if (
        task_spec.task_type not in ("detect", "segment")
        or task_spec.model.family != "yolo"
    ):
        raise AutoDLProjectTrainingError(
            "AutoDL project test training currently supports YOLO detection and segmentation only"
        )

    dataset = db.get(Dataset, task_spec.dataset.id)
    if not dataset or dataset.owner_id != owner_id:
        raise AutoDLProjectTrainingError(
            "The selected project dataset does not exist or is not owned by this user"
        )

    images = list(
        db.execute(
            select(DatasetImage)
            .where(DatasetImage.dataset_id == dataset.id)
            .order_by(DatasetImage.id)
        )
        .scalars()
        .all()
    )
    tasks = {
        task.image_id: task
        for task in db.execute(
            select(AnnotationTask).where(AnnotationTask.dataset_id == dataset.id)
        )
        .scalars()
        .all()
    }
    annotated = [
        (image, tasks[image.id])
        for image in images
        if image.id in tasks
        and tasks[image.id].status == "completed"
        and tasks[image.id].annotation_json
    ]
    if len(annotated) < 2:
        raise AutoDLProjectTrainingError(
            f"Dataset contains {len(images)} images but only {len(annotated)} "
            "completed annotations. At least 2 annotated images are required "
            "for train/validation splitting. Upload each image together with "
            "its same-name YOLO .txt label, or draw and save boxes in the "
            "annotation page."
        )
    if enforce_transfer_limits and len(annotated) > s.autodl_max_dataset_images:
        raise AutoDLProjectTrainingError(
            "Dataset is too large for the guarded AutoDL test path "
            f"({len(annotated)} > {s.autodl_max_dataset_images} images)"
        )

    parsed: list[tuple[DatasetImage, dict[str, Any], list[dict[str, Any]]]] = []
    class_names: set[str] = set()
    box_count = 0
    for image, task in annotated:
        annotation = _annotation_object(task)
        if is_segment:
            shapes = _polygon_shapes(annotation)
        else:
            shapes = _rectangle_boxes(annotation)
        for shape in shapes:
            class_names.add(str(shape["label"]))
        box_count += len(shapes)
        parsed.append((image, annotation, shapes))

    if not class_names or box_count == 0:
        raise AutoDLProjectTrainingError(
            "The dataset has no labelled detection boxes to train"
        )
    ordered_classes = sorted(class_names)
    class_ids = {name: index for index, name in enumerate(ordered_classes)}
    splits = _assign_splits([item[0] for item in parsed])

    file_descriptor, archive_path = tempfile.mkstemp(
        prefix="wave-autodl-dataset-",
        suffix=".zip",
    )
    os.close(file_descriptor)
    total_source_bytes = 0
    try:
        with zipfile.ZipFile(
            archive_path,
            "w",
            compression=zipfile.ZIP_DEFLATED,
        ) as archive:
            for index, (image, annotation, shapes) in enumerate(parsed):
                image_bytes = _read_image_bytes(image.storage_key)
                total_source_bytes += len(image_bytes)
                if (
                    enforce_transfer_limits
                    and total_source_bytes > s.autodl_max_dataset_bytes
                ):
                    raise AutoDLProjectTrainingError(
                        "Dataset exceeds the guarded AutoDL transfer limit "
                        f"({s.autodl_max_dataset_bytes} bytes)"
                    )
                suffix = _image_suffix(image.filename)
                stem = f"{index:04d}_{image.id[:12]}"
                split = splits[image.id]
                archive.writestr(
                    f"dataset/images/{split}/{stem}{suffix}",
                    image_bytes,
                )
                labels = (
                    _yolo_seg_labels(annotation, shapes, class_ids)
                    if is_segment
                    else _yolo_labels(annotation, shapes, class_ids)
                )
                archive.writestr(
                    f"dataset/labels/{split}/{stem}.txt",
                    labels,
                )

            data_yaml = {
                "path": ".",
                "train": "images/train",
                "val": "images/val",
                "names": {index: name for index, name in enumerate(ordered_classes)},
            }
            archive.writestr(
                "dataset/data.yaml",
                yaml.safe_dump(data_yaml, allow_unicode=True, sort_keys=False),
            )

        archive_bytes = Path(archive_path).stat().st_size
        return PreparedAutoDLDataset(
            archive_path=archive_path,
            dataset_id=dataset.id,
            image_count=len(parsed),
            box_count=box_count,
            class_names=ordered_classes,
            archive_bytes=archive_bytes,
        )
    except Exception:
        Path(archive_path).unlink(missing_ok=True)
        raise


def prepare_autodl_training_dataset(
    db: Session,
    owner_id: int,
    task_spec: TaskSpec,
    settings: Settings | None = None,
    *,
    enforce_transfer_limits: bool = True,
) -> PreparedAutoDLDataset:
    if task_spec.task_type in ("detect", "segment"):
        return prepare_autodl_yolo_dataset(
            db,
            owner_id,
            task_spec,
            settings,
            enforce_transfer_limits=enforce_transfer_limits,
        )
    if task_spec.task_type != "classify" or task_spec.dataset.format != "imagefolder":
        raise AutoDLProjectTrainingError(
            f"Platform training does not support {task_spec.task_type}/{task_spec.dataset.format}"
        )
    if not task_spec.dataset.local_path:
        raise AutoDLProjectTrainingError(
            "Classification requires a server-accessible ImageFolder local_path"
        )
    try:
        prepared = prepare_imagefolder_archive(
            task_spec.dataset.local_path,
            seed=task_spec.train.seed,
        )
    except ImageFolderDatasetError as exc:
        raise AutoDLProjectTrainingError(str(exc)) from exc
    return PreparedAutoDLDataset(
        archive_path=prepared.archive_path,
        dataset_id=task_spec.dataset.id,
        image_count=prepared.image_count,
        box_count=0,
        class_names=prepared.class_names,
        archive_bytes=prepared.archive_bytes,
    )


def run_autodl_project_training(
    session_id: str,
    archive_path: str,
    task_spec_payload: dict[str, Any],
) -> None:
    settings = get_settings()
    instance_uuid = _session_instance_uuid(session_id)
    client = AutoDLClient(settings)
    watchdog_stop = Event()
    watchdog = Thread(
        target=_power_off_after_deadline,
        args=(
            watchdog_stop,
            instance_uuid,
            session_id,
            settings.autodl_training_timeout_seconds,
        ),
        daemon=True,
        name=f"autodl-watchdog-{session_id[:8]}",
    )
    watchdog.start()
    powered_off: dict[str, Any] | None = None
    try:
        task_spec = TaskSpec.model_validate(task_spec_payload)
        _update_session(
            session_id,
            stage="waiting_for_instance",
            message="Waiting for the AutoDL instance and SSH endpoint",
        )
        snapshot = _wait_for_ssh(
            client,
            instance_uuid,
            session_id,
            settings.autodl_ssh_wait_seconds,
        )
        _update_session(
            session_id,
            status="running",
            stage="uploading_dataset",
            message="AutoDL is running; uploading the project dataset",
        )
        log_tail, artifacts = _train_over_ssh(
            snapshot,
            session_id,
            archive_path,
            task_spec,
            settings,
        )
        _update_session(
            session_id,
            status="completed",
            stage="completed",
            message="Training completed and deployable artifacts were downloaded",
            log_tail=log_tail,
            artifacts=artifacts,
        )
    except Exception as exc:
        _update_session(
            session_id,
            status="failed",
            stage="failed",
            message=_safe_error(exc),
        )
    finally:
        watchdog_stop.set()
        Path(archive_path).unlink(missing_ok=True)
        if settings.autodl_auto_power_off_after_training:
            try:
                powered_off = client.power_off(instance_uuid)
            except AutoDLError as exc:
                powered_off = {"code": "PowerOffFailed", "msg": _safe_error(exc)}
            _update_session(
                session_id,
                auto_power_off=powered_off,
            )


def _power_off_after_deadline(
    stop_event: Event,
    instance_uuid: str,
    session_id: str,
    timeout_seconds: int,
) -> None:
    if stop_event.wait(max(60, timeout_seconds)):
        return
    try:
        response = AutoDLClient(get_settings()).power_off(instance_uuid)
        result: dict[str, Any] = {
            "code": response.get("code"),
            "timeout_seconds": timeout_seconds,
        }
    except AutoDLError as exc:
        result = {
            "code": "PowerOffFailed",
            "timeout_seconds": timeout_seconds,
            "message": _safe_error(exc),
        }
    _update_session(
        session_id,
        stage="stopping",
        message=f"Hard {timeout_seconds}-second deadline reached; powering off",
        watchdog_power_off=result,
    )


def _wait_for_ssh(
    client: AutoDLClient,
    instance_uuid: str,
    session_id: str,
    timeout_seconds: int,
) -> dict[str, Any]:
    deadline = time.monotonic() + max(30, timeout_seconds)
    last_status = "unknown"
    while time.monotonic() < deadline:
        status_response = client.status(instance_uuid)
        last_status = str(status_response.get("data") or "unknown")
        _update_session(
            session_id,
            provider_status=last_status,
        )
        if last_status == "running":
            snapshot_response = client.snapshot(instance_uuid)
            snapshot = snapshot_response.get("data")
            if isinstance(snapshot, dict) and all(
                snapshot.get(key) for key in ("proxy_host", "ssh_port", "root_password")
            ):
                return snapshot
        if last_status in {"released", "release", "error", "failed"}:
            break
        time.sleep(5)
    raise AutoDLProjectTrainingError(
        f"AutoDL SSH did not become ready; last status: {last_status}"
    )


def _train_over_ssh(
    snapshot: dict[str, Any],
    session_id: str,
    archive_path: str,
    task_spec: TaskSpec,
    settings: Settings,
) -> tuple[str, list[dict[str, Any]]]:
    try:
        import paramiko
    except ImportError as exc:
        raise AutoDLProjectTrainingError(
            "Paramiko is not installed; run pip install -r requirements.txt"
        ) from exc

    ssh = _connect_ssh_with_retry(
        paramiko,
        snapshot,
        session_id,
        settings.autodl_ssh_wait_seconds,
    )
    try:
        remote_root = f"/root/wave-runs/{session_id}"
        _run_remote_command(
            ssh,
            f"mkdir -p {remote_root}",
            timeout_seconds=60,
        )
        sftp = ssh.open_sftp()
        try:
            sftp.put(archive_path, f"{remote_root}/dataset.zip")
            repo_root = Path(__file__).resolve().parents[3]
            for filename in ("wave_train.py", "wave_classify.py"):
                sftp.put(
                    str(repo_root / "tools" / filename),
                    f"{remote_root}/{filename}",
                )
        finally:
            sftp.close()

        python_executable = _resolve_remote_python(ssh)
        _update_session(
            session_id,
            stage="training",
            message="Dataset uploaded; running the selected platform training configuration",
        )
        script = _remote_training_script(remote_root, task_spec)
        encoded = base64.b64encode(script.encode("utf-8")).decode("ascii")
        command = (
            f'{shlex.quote(python_executable)} -c "import base64;'
            f"exec(compile(base64.b64decode('{encoded}'),"
            "'<wave-autodl-training>','exec'))\""
        )
        log_tail = _run_remote_command(
            ssh,
            command,
            timeout_seconds=max(300, settings.autodl_training_timeout_seconds),
        )
        artifacts = _download_artifacts(ssh, remote_root, session_id, settings)
        return log_tail, artifacts
    finally:
        ssh.close()


def _resolve_remote_python(ssh: Any) -> str:
    command = (
        "for candidate in "
        "/root/miniconda3/bin/python "
        "/root/miniconda3/envs/*/bin/python "
        "/opt/conda/bin/python "
        "/usr/local/bin/python3 "
        "/usr/bin/python3; "
        'do [ -x "$candidate" ] && printf "%s\\n" "$candidate" && exit 0; '
        "done; exit 127"
    )
    output = _run_remote_command(ssh, command, timeout_seconds=30)
    lines = [line.strip() for line in output.splitlines() if line.strip()]
    if not lines or not lines[-1].startswith("/"):
        raise AutoDLProjectTrainingError(
            "AutoDL image does not expose a usable Python interpreter"
        )
    return lines[-1]


def _connect_ssh_with_retry(
    paramiko_module: Any,
    snapshot: dict[str, Any],
    session_id: str,
    timeout_seconds: int,
) -> Any:
    deadline = time.monotonic() + max(30, timeout_seconds)
    last_error: Exception | None = None
    attempt = 0
    while time.monotonic() < deadline:
        attempt += 1
        ssh = paramiko_module.SSHClient()
        ssh.set_missing_host_key_policy(paramiko_module.AutoAddPolicy())
        try:
            ssh.connect(
                hostname=str(snapshot["proxy_host"]),
                port=int(snapshot["ssh_port"]),
                username="root",
                password=str(snapshot["root_password"]),
                timeout=15,
                banner_timeout=30,
                auth_timeout=30,
            )
            return ssh
        except (OSError, paramiko_module.SSHException) as exc:
            last_error = exc
            ssh.close()
            _update_session(
                session_id,
                stage="waiting_for_ssh",
                message=(
                    "AutoDL is running; waiting for its SSH port "
                    f"(attempt {attempt})"
                ),
            )
            time.sleep(5)
    raise AutoDLProjectTrainingError(
        "AutoDL reported running but SSH did not become reachable within "
        f"{max(30, timeout_seconds)} seconds: {last_error}"
    )


def _remote_training_script(remote_root: str, task_spec: TaskSpec) -> str:
    if task_spec.task_type == "classify":
        return _remote_classification_script(remote_root, task_spec)
    epochs = task_spec.train.epochs
    batch = task_spec.train.batch
    resolved_batch = 4 if batch == "auto" else int(batch)
    imgsz = task_spec.train.imgsz
    workers = task_spec.train.workers
    model_name = task_spec.model.checkpoint or {
        "yolov5": "yolov5nu.pt",
        "yolov8": "yolov8n.pt",
        "yolov11": "yolo11n.pt",
        "yolo26": "yolo26n.pt",
    }.get(task_spec.model.name or "", task_spec.model.name or "yolo11n.pt")
    return f"""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

root = Path({remote_root!r})
with zipfile.ZipFile(root / "dataset.zip") as archive:
    archive.extractall(root)
subprocess.run(
    [
        sys.executable,
        "-m",
        "pip",
        "install",
        "--disable-pip-version-check",
        "--index-url",
        "https://pypi.tuna.tsinghua.edu.cn/simple",
        "--timeout",
        "60",
        "--retries",
        "2",
        "ultralytics>=8.3.40",
        "onnx>=1.16",
    ],
    check=True,
    timeout=600,
)
from ultralytics import YOLO

data_yaml = root / "dataset" / "data.yaml"
data_yaml.write_text(
    data_yaml.read_text().replace(
        "path: .",
        f"path: {{root / 'dataset'}}",
        1,
    )
)
model = YOLO({model_name!r})
result = model.train(
    data=str(data_yaml),
    epochs={epochs},
    batch={resolved_batch},
    imgsz={imgsz},
    workers={workers},
    device=0,
    project=str(root / "runs"),
    name="train",
    exist_ok=True,
    seed={task_spec.train.seed},
)
best = root / "runs" / "train" / "weights" / "best.pt"
if not best.is_file():
    raise RuntimeError("Training completed without best.pt")
exported = Path(YOLO(str(best)).export(format="onnx", imgsz={imgsz}, device=0))
target_onnx = best.with_suffix(".onnx")
if exported.resolve() != target_onnx.resolve():
    shutil.copy2(exported, target_onnx)
raw_metrics = result.results_dict if isinstance(result.results_dict, dict) else {{}}
numeric_metrics = {{
    "precision": raw_metrics.get("metrics/precision(B)"),
    "recall": raw_metrics.get("metrics/recall(B)"),
    "mAP50": raw_metrics.get("metrics/mAP50(B)"),
    "mAP50-95": raw_metrics.get("metrics/mAP50-95(B)"),
    "fitness": raw_metrics.get("fitness"),
}}
metrics = {{"evaluation_split": "validation"}}
metrics.update({{key: float(value) for key, value in numeric_metrics.items() if value is not None}})
(root / "training_metrics.json").write_text(json.dumps(metrics), encoding="utf-8")
print(json.dumps({{
    "wave_training_complete": True,
    "save_dir": str(result.save_dir),
    "model": {model_name!r},
    "metrics": metrics,
}}))
"""


def _remote_classification_script(remote_root: str, task_spec: TaskSpec) -> str:
    batch = task_spec.train.batch
    resolved_batch = 32 if batch == "auto" else int(batch)
    model_name = task_spec.model.name or "resnet50"
    export_value = ",".join(task_spec.export.formats)
    return f"""
from pathlib import Path
import subprocess
import sys
import zipfile

root = Path({remote_root!r})
with zipfile.ZipFile(root / "dataset.zip") as archive:
    archive.extractall(root)
try:
    import torch
    import torchvision
except ImportError as exc:
    raise RuntimeError("AutoDL image must provide torch and torchvision") from exc
if "onnx" in {export_value!r}.split(","):
    subprocess.run(
        [sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "onnx>=1.16"],
        check=True,
        timeout=600,
    )
subprocess.run(
    [
        sys.executable,
        str(root / "wave_train.py"),
        "--task", "classify",
        "--data", str(root / "dataset"),
        "--output", str(root / "artifacts"),
        "--model", {model_name!r},
        "--epochs", {str(task_spec.train.epochs)!r},
        "--batch", {str(resolved_batch)!r},
        "--imgsz", {str(task_spec.train.imgsz)!r},
        "--workers", {str(task_spec.train.workers)!r},
        "--device", "0",
        "--seed", {str(task_spec.train.seed)!r},
        "--dataset-format", "imagefolder",
        "--optimizer", {task_spec.train.optimizer!r},
        "--lr", {str(task_spec.train.lr)!r},
        "--export", {export_value!r},
    ],
    check=True,
)
"""


def _run_remote_command(
    ssh: Any,
    command: str,
    *,
    timeout_seconds: int,
) -> str:
    transport = ssh.get_transport()
    if transport is None:
        raise AutoDLProjectTrainingError("SSH transport is unavailable")
    channel = transport.open_session()
    channel.set_combine_stderr(True)
    channel.exec_command(command)
    deadline = time.monotonic() + timeout_seconds
    output: deque[bytes] = deque()
    output_bytes = 0
    while True:
        while channel.recv_ready():
            chunk = channel.recv(32768)
            output.append(chunk)
            output_bytes += len(chunk)
            while output_bytes > 32768 and output:
                output_bytes -= len(output.popleft())
        if channel.exit_status_ready():
            break
        if time.monotonic() >= deadline:
            text = b"".join(output).decode("utf-8", errors="replace")
            channel.close()
            raise AutoDLProjectTrainingError(
                f"Remote command exceeded {timeout_seconds} seconds: " f"{text[-4000:]}"
            )
        time.sleep(0.25)
    while channel.recv_ready():
        chunk = channel.recv(32768)
        output.append(chunk)
        output_bytes += len(chunk)
        while output_bytes > 32768 and output:
            output_bytes -= len(output.popleft())
    exit_status = channel.recv_exit_status()
    text = b"".join(output).decode("utf-8", errors="replace")
    if exit_status != 0:
        raise AutoDLProjectTrainingError(
            f"Remote training exited with code {exit_status}: {text[-4000:]}"
        )
    return text[-12000:]


def _download_artifacts(
    ssh: Any,
    remote_root: str,
    session_id: str,
    settings: Settings,
) -> list[dict[str, Any]]:
    local_root = Path(settings.data_dir) / "artifacts" / "autodl" / session_id
    local_root.mkdir(parents=True, exist_ok=True)
    candidates = [
        ("artifacts/best.pt", "best.pt"),
        ("artifacts/last.pt", "last.pt"),
        ("artifacts/best.onnx", "best.onnx"),
        ("artifacts/best.torchscript.pt", "best.torchscript.pt"),
        ("artifacts/results.csv", "results.csv"),
        ("artifacts/classes.json", "classes.json"),
        ("artifacts/train_summary.json", "train_summary.json"),
        ("artifacts/training_metrics.json", "training_metrics.json"),
        ("artifacts/artifact_manifest.json", "artifact_manifest.json"),
        ("runs/train/weights/best.pt", "best.pt"),
        ("runs/train/weights/last.pt", "last.pt"),
        ("runs/train/weights/best.onnx", "best.onnx"),
        ("runs/train/results.csv", "results.csv"),
        ("runs/train/args.yaml", "args.yaml"),
        ("training_metrics.json", "training_metrics.json"),
    ]
    downloaded: list[dict[str, Any]] = []
    sftp = ssh.open_sftp()
    try:
        for relative_remote, filename in candidates:
            remote_path = f"{remote_root}/{relative_remote}"
            try:
                stat = sftp.stat(remote_path)
            except OSError:
                continue
            local_path = local_root / filename
            sftp.get(remote_path, str(local_path))
            downloaded.append(
                {
                    "name": filename,
                    "path": str(local_path),
                    "size_bytes": int(stat.st_size),
                }
            )
    finally:
        sftp.close()
    from app.services.training_artifacts import collect_local_artifacts

    return collect_local_artifacts(local_root)


def _session_instance_uuid(session_id: str) -> str:
    with SessionLocal() as db:
        session = db.get(ComputeSession, session_id)
        if not session or not session.instance_id:
            raise AutoDLProjectTrainingError("Compute session has no AutoDL instance")
        return session.instance_id


def _update_session(
    session_id: str,
    *,
    status: str | None = None,
    stage: str | None = None,
    message: str | None = None,
    **payload_patch: Any,
) -> None:
    with SessionLocal() as db:
        session = db.get(ComputeSession, session_id)
        if not session:
            return
        if session.status in {"stopping", "stopped", "releasing", "released"}:
            return
        payload = json.loads(session.provider_payload_json)
        training = payload.get("training")
        if not isinstance(training, dict):
            training = {}
        if stage is not None:
            training["stage"] = stage
        if message is not None:
            training["message"] = message
        training.update(payload_patch)
        payload["training"] = training
        session.provider_payload_json = json.dumps(payload, ensure_ascii=False)
        if status is not None:
            session.status = status
            if status in {"completed", "failed"} and session.stopped_at is None:
                _settle_compute_session(db, session)
        if session.job_id:
            job = db.get(TrainingJob, session.job_id)
            if job:
                if status == "running":
                    job.status = "running"
                elif status == "completed":
                    job.status = "succeeded"
                elif status == "failed":
                    job.status = "failed"
                from app.services import jobs as jobs_service
                from app.services.training_artifacts import (
                    register_local_model_artifact,
                )

                metrics_patch: dict[str, Any] = {
                    "compute_session_id": session.id,
                    "provider": "autodl",
                    "training": training,
                }
                artifacts = training.get("artifacts")
                if isinstance(artifacts, list):
                    metrics_patch["artifacts"] = artifacts
                    onnx_artifact = next(
                        (
                            item
                            for item in artifacts
                            if isinstance(item, dict)
                            and str(item.get("name") or "").casefold().endswith(".onnx")
                        ),
                        None,
                    )
                    if onnx_artifact and onnx_artifact.get("path"):
                        model = register_local_model_artifact(
                            db,
                            job,
                            Path(str(onnx_artifact["path"])),
                        )
                        metrics_patch.update(
                            {
                                "output_model_id": model.id,
                                "output_model_filename": model.filename,
                                "output_model_runtime": "onnxruntime",
                            }
                        )
                    metrics_artifact = next(
                        (
                            item
                            for item in artifacts
                            if isinstance(item, dict)
                            and item.get("name") == "training_metrics.json"
                        ),
                        None,
                    )
                    if metrics_artifact and metrics_artifact.get("path"):
                        try:
                            test_results = json.loads(
                                Path(str(metrics_artifact["path"])).read_text(
                                    encoding="utf-8"
                                )
                            )
                        except (OSError, json.JSONDecodeError):
                            test_results = None
                        if isinstance(test_results, dict):
                            metrics_patch["test_results"] = test_results
                            metrics_patch.update(test_results)
                jobs_service.update_metrics_snapshot(job, metrics_patch)
        db.commit()


def _settle_compute_session(db: Session, session: ComputeSession) -> None:
    account = db.execute(
        select(BillingAccount).where(BillingAccount.owner_id == session.owner_id)
    ).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    session.stopped_at = now
    if not account:
        return
    started_at = session.started_at or session.created_at or now
    if started_at.tzinfo is None:
        started_at = started_at.replace(tzinfo=timezone.utc)
    elapsed_hours = max(1.0, (now - started_at).total_seconds()) / 3600
    actual = min(
        session.estimated_hold_cents,
        max(1, estimate_cost_cents(session.price_cents_per_hour, elapsed_hours)),
    )
    released = session.estimated_hold_cents - actual
    account.frozen_cents = max(
        0,
        account.frozen_cents - session.estimated_hold_cents,
    )
    account.balance_cents = max(0, account.balance_cents - actual)
    session.actual_cost_cents = actual
    db.add(
        BillingLedger(
            owner_id=session.owner_id,
            session_id=session.id,
            entry_type="capture",
            amount_cents=-actual,
            balance_after_cents=account.balance_cents,
            frozen_after_cents=account.frozen_cents,
            description=(
                "AutoDL test training ended; settled local estimate "
                f"{actual / 100:.2f} CNY."
            ),
        )
    )
    if released > 0:
        db.add(
            BillingLedger(
                owner_id=session.owner_id,
                session_id=session.id,
                entry_type="release",
                amount_cents=0,
                balance_after_cents=account.balance_cents,
                frozen_after_cents=account.frozen_cents,
                description=(
                    "Released unused local estimate " f"{released / 100:.2f} CNY."
                ),
            )
        )


def _annotation_object(task: AnnotationTask) -> dict[str, Any]:
    try:
        value = json.loads(task.annotation_json or "{}")
    except json.JSONDecodeError as exc:
        raise AutoDLProjectTrainingError(
            f"Annotation task {task.id} contains invalid JSON"
        ) from exc
    if not isinstance(value, dict):
        raise AutoDLProjectTrainingError(
            f"Annotation task {task.id} is not a JSON object"
        )
    width = value.get("width")
    height = value.get("height")
    if not isinstance(width, (int, float)) or width <= 0:
        raise AutoDLProjectTrainingError(
            f"Annotation task {task.id} has no valid image width"
        )
    if not isinstance(height, (int, float)) or height <= 0:
        raise AutoDLProjectTrainingError(
            f"Annotation task {task.id} has no valid image height"
        )
    return value


def _rectangle_boxes(annotation: dict[str, Any]) -> list[dict[str, Any]]:
    """Extract bounding boxes from annotation JSON, normalizing x/y/w/h or x1/y1/x2/y2 formats."""
    result = annotation.get("result")
    if not isinstance(result, list):
        return []
    boxes: list[dict[str, Any]] = []
    for item in result:
        if not isinstance(item, dict) or item.get("type") != "rectanglelabels":
            continue
        value = item.get("value")
        if not isinstance(value, dict):
            continue
        label = value.get("label")
        if not isinstance(label, str) or not label.strip():
            continue

        # Support both x1/y1/x2/y2 (corners) and x/y/w/h (top-left + size) formats
        x1 = value.get("x1")
        y1 = value.get("y1")
        x2 = value.get("x2")
        y2 = value.get("y2")
        if all(isinstance(v, (int, float)) for v in (x1, y1, x2, y2)):
            boxes.append(
                {"label": label.strip(), "x1": x1, "y1": y1, "x2": x2, "y2": y2}
            )
            continue

        x = value.get("x")
        y = value.get("y")
        w = value.get("w")
        h = value.get("h")
        if all(isinstance(v, (int, float)) for v in (x, y, w, h)):
            boxes.append(
                {"label": label.strip(), "x1": x, "y1": y, "x2": x + w, "y2": y + h}
            )
            continue

    return boxes


def _polygon_shapes(annotation: dict[str, Any]) -> list[dict[str, Any]]:
    """Extract polygons from annotation JSON (label-studio polygonlabels)."""
    result = annotation.get("result")
    if not isinstance(result, list):
        return []
    polygons: list[dict[str, Any]] = []
    for item in result:
        if not isinstance(item, dict) or item.get("type") != "polygonlabels":
            continue
        value = item.get("value")
        if not isinstance(value, dict):
            continue
        label = value.get("label")
        points = value.get("points") or value.get("polygon")
        if not isinstance(label, str) or not label.strip():
            continue
        if not isinstance(points, list) or len(points) < 3:
            continue
        # Accept [[x,y],...], [x1,y1,x2,y2,...], or flat [x1,y1,x2,y2,...]
        flat: list[float] = []
        valid = True
        if points and isinstance(points[0], (list, tuple)):
            for p in points:
                if isinstance(p, (list, tuple)) and len(p) >= 2:
                    try:
                        flat.extend([float(p[0]), float(p[1])])
                    except (TypeError, ValueError):
                        valid = False
                        break
                else:
                    valid = False
                    break
        else:
            for p in points:
                try:
                    flat.append(float(p))
                except (TypeError, ValueError):
                    valid = False
                    break
        if valid and len(flat) >= 6:
            polygons.append({"label": label.strip(), "points": flat})
    return polygons


def _yolo_seg_labels(
    annotation: dict[str, Any],
    polygons: list[dict[str, Any]],
    class_ids: dict[str, int],
) -> str:
    """Render polygons as YOLO-seg label lines: class x1 y1 x2 y2 ... (normalized)."""
    width = float(annotation.get("width") or 1.0)
    height = float(annotation.get("height") or 1.0)
    lines: list[str] = []
    for poly in polygons:
        cls = class_ids.get(poly["label"])
        if cls is None:
            continue
        flat = poly["points"]
        norm = []
        for i in range(0, len(flat), 2):
            x = min(max(flat[i] / width, 0.0), 1.0)
            y = min(max(flat[i + 1] / height, 0.0), 1.0)
            norm.extend([f"{x:.6f}", f"{y:.6f}"])
        if len(norm) < 6:
            continue
        lines.append(f"{cls} " + " ".join(norm))
    return "\n".join(lines)


def _yolo_labels(
    annotation: dict[str, Any],
    boxes: list[dict[str, Any]],
    class_ids: dict[str, int],
) -> str:
    width = float(annotation["width"])
    height = float(annotation["height"])
    lines: list[str] = []
    for box in boxes:
        x1 = min(max(float(box["x1"]), 0.0), width)
        y1 = min(max(float(box["y1"]), 0.0), height)
        x2 = min(max(float(box["x2"]), 0.0), width)
        y2 = min(max(float(box["y2"]), 0.0), height)
        left, right = sorted((x1, x2))
        top, bottom = sorted((y1, y2))
        box_width = right - left
        box_height = bottom - top
        if box_width <= 0 or box_height <= 0:
            continue
        center_x = (left + right) / 2 / width
        center_y = (top + bottom) / 2 / height
        lines.append(
            f"{class_ids[str(box['label'])]} {center_x:.8f} {center_y:.8f} "
            f"{box_width / width:.8f} {box_height / height:.8f}"
        )
    return "\n".join(lines) + ("\n" if lines else "")


def _assign_splits(images: list[DatasetImage]) -> dict[str, str]:
    aliases = {
        "train": "train",
        "training": "train",
        "val": "val",
        "valid": "val",
        "validation": "val",
        "test": "val",
    }
    assigned = {
        image.id: aliases.get((image.split or "").strip().lower(), "")
        for image in images
    }
    if not any(split == "val" for split in assigned.values()):
        assigned[images[-1].id] = "val"
    for image in images:
        if not assigned[image.id]:
            assigned[image.id] = "train"
    if not any(split == "train" for split in assigned.values()):
        assigned[images[0].id] = "train"
    return assigned


def _read_image_bytes(storage_key: str) -> bytes:
    path = local_path_for_key(storage_key)
    if path.is_file():
        return path.read_bytes()
    url = obs_service.presign_get_url(storage_key, 600)
    if url:
        try:
            response = httpx.get(url, timeout=60.0)
            response.raise_for_status()
            return response.content
        except httpx.HTTPError as exc:
            raise AutoDLProjectTrainingError(
                f"Dataset image file is unavailable: {storage_key} ({exc})"
            ) from exc
    raise AutoDLProjectTrainingError(f"Dataset image file is missing: {storage_key}")


def _image_suffix(filename: str) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix not in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}:
        raise AutoDLProjectTrainingError(
            f"Unsupported image type for AutoDL test training: {filename}"
        )
    return suffix


def _safe_error(exc: Exception) -> str:
    return str(exc).replace("\r", " ").replace("\n", " ")[:4000]

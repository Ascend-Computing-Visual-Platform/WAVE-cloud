from __future__ import annotations

from dataclasses import dataclass
import mimetypes
from pathlib import Path
import shlex
from typing import Any
from urllib.parse import urlparse
import zipfile

from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.schemas.task_spec import TaskSpec
from app.services.autodl_project_training import (
    AutoDLProjectTrainingError,
    prepare_autodl_training_dataset,
)


class AliyunProjectTrainingError(RuntimeError):
    pass


@dataclass(frozen=True)
class PreparedAliyunDataset:
    dataset_id: str
    image_count: int
    box_count: int
    class_names: list[str]
    archive_bytes: int
    object_count: int
    data_uri: str
    artifact_uri: str
    command: str

    def summary(self) -> dict[str, Any]:
        return {
            "dataset_id": self.dataset_id,
            "image_count": self.image_count,
            "box_count": self.box_count,
            "class_names": self.class_names,
            "archive_bytes": self.archive_bytes,
            "object_count": self.object_count,
            "data_uri": self.data_uri,
            "artifact_uri": self.artifact_uri,
        }


def prepare_aliyun_yolo_training(
    db: Session,
    owner_id: int,
    task_spec: TaskSpec,
    run_key: str,
    settings: Settings | None = None,
) -> PreparedAliyunDataset:
    s = settings or get_settings()
    data_bucket, data_base = _parse_oss_uri(s.aliyun_oss_data_uri or "")
    artifact_bucket, artifact_base = _parse_oss_uri(s.aliyun_oss_artifact_uri or "")
    _require_credentials(s)

    try:
        prepared = prepare_autodl_training_dataset(db, owner_id, task_spec, s)
    except AutoDLProjectTrainingError as exc:
        raise AliyunProjectTrainingError(
            str(exc).replace("AutoDL", "Alibaba Cloud PAI-DLC")
        ) from exc

    version = task_spec.dataset.version_id or run_key
    data_prefix = _join_prefix(
        data_base, "wave", "datasets", prepared.dataset_id, version
    )
    artifact_prefix = _join_prefix(
        artifact_base,
        "wave",
        "jobs",
        f"wave-{task_spec.task_type}-{run_key}",
        "output",
    )
    object_count = 0
    try:
        with zipfile.ZipFile(prepared.archive_path) as archive:
            for info in archive.infolist():
                if info.is_dir() or not info.filename.startswith("dataset/"):
                    continue
                relative = info.filename.removeprefix("dataset/")
                if not relative:
                    continue
                _put_object(
                    data_bucket,
                    f"{data_prefix}/{relative}",
                    archive.read(info),
                    mimetypes.guess_type(relative)[0],
                    s,
                )
                object_count += 1
        for filename in ("aliyun_yolo_train.py", "wave_train.py", "wave_classify.py"):
            source = _repo_root() / "tools" / filename
            if not source.is_file():
                raise AliyunProjectTrainingError(
                    f"Alibaba Cloud training code is missing: {source}"
                )
            _put_object(
                data_bucket,
                f"{data_prefix}/code/{filename}",
                source.read_bytes(),
                "text/x-python",
                s,
            )
            object_count += 1
    except Exception as exc:
        if isinstance(exc, AliyunProjectTrainingError):
            raise
        raise AliyunProjectTrainingError(
            f"Failed to prepare Alibaba Cloud training inputs: {exc}"
        ) from exc
    finally:
        Path(prepared.archive_path).unlink(missing_ok=True)

    data_uri = _dlc_oss_uri(data_bucket, data_prefix, s.aliyun_region)
    artifact_uri = _dlc_oss_uri(artifact_bucket, artifact_prefix, s.aliyun_region)
    command = _training_command(task_spec)
    return PreparedAliyunDataset(
        dataset_id=prepared.dataset_id,
        image_count=prepared.image_count,
        box_count=prepared.box_count,
        class_names=prepared.class_names,
        archive_bytes=prepared.archive_bytes,
        object_count=object_count,
        data_uri=data_uri,
        artifact_uri=artifact_uri,
        command=command,
    )


def list_aliyun_oss_objects(
    uri: str, settings: Settings | None = None
) -> list[dict[str, Any]]:
    s = settings or get_settings()
    bucket_name, prefix = _parse_oss_uri(uri)
    _require_credentials(s)
    try:
        import oss2

        bucket = _bucket(bucket_name, s)
        return [
            {"key": item.key, "size": int(item.size or 0)}
            for item in oss2.ObjectIteratorV2(bucket, prefix=prefix)
        ]
    except Exception as exc:
        raise AliyunProjectTrainingError(
            f"Failed to list Alibaba Cloud training artifacts: {exc}"
        ) from exc


def presign_aliyun_oss_get_url(
    uri: str,
    expires_seconds: int = 3600,
    settings: Settings | None = None,
) -> str | None:
    s = settings or get_settings()
    try:
        bucket_name, key = _parse_oss_uri(uri)
        _require_credentials(s)
        return str(
            _bucket(bucket_name, s).sign_url(
                "GET",
                key,
                max(60, min(int(expires_seconds), 86400)),
            )
        )
    except Exception:
        return None


def _training_command(task_spec: TaskSpec) -> str:
    export_formats = ",".join(task_spec.export.formats)
    selected_model = task_spec.model.checkpoint or task_spec.model.name or ""
    data_path = (
        "/mnt/data" if task_spec.task_type == "classify" else "/mnt/data/data.yaml"
    )
    return (
        "python /mnt/data/code/aliyun_yolo_train.py "
        f"--data {data_path} "
        "--output /mnt/output "
        f"--task {task_spec.task_type} "
        f"--model {shlex.quote(selected_model)} "
        f"--epochs {task_spec.train.epochs} "
        f"--batch {task_spec.train.batch} "
        f"--imgsz {task_spec.train.imgsz} "
        f"--optimizer {task_spec.train.optimizer} "
        f"--lr {task_spec.train.lr} "
        f"--workers {task_spec.train.workers} "
        f"--seed {task_spec.train.seed} "
        f"--dataset-format {task_spec.dataset.format or 'yolo'} "
        f"--export {export_formats}"
    )


def _put_object(
    bucket_name: str,
    key: str,
    data: bytes,
    content_type: str | None,
    settings: Settings,
) -> None:
    headers = {"Content-Type": content_type} if content_type else None
    result = _bucket(bucket_name, settings).put_object(key, data, headers=headers)
    status = int(getattr(result, "status", 0) or 0)
    if status and not 200 <= status < 300:
        raise AliyunProjectTrainingError(
            f"OSS PutObject failed for {key}: HTTP {status}"
        )


def _bucket(bucket_name: str, settings: Settings):
    try:
        import oss2
    except ImportError as exc:
        raise AliyunProjectTrainingError(
            "Alibaba Cloud OSS SDK is not installed; install oss2==2.19.1"
        ) from exc
    endpoint = f"https://oss-{settings.aliyun_region}.aliyuncs.com"
    auth = oss2.Auth(
        settings.aliyun_access_key_id or "",
        settings.aliyun_access_key_secret or "",
    )
    return oss2.Bucket(auth, endpoint, bucket_name)


def _require_credentials(settings: Settings) -> None:
    if not (settings.aliyun_access_key_id and settings.aliyun_access_key_secret):
        raise AliyunProjectTrainingError(
            "ALIYUN_ACCESS_KEY_ID and ALIYUN_ACCESS_KEY_SECRET are required"
        )


def _parse_oss_uri(uri: str) -> tuple[str, str]:
    parsed = urlparse(uri.strip())
    if parsed.scheme != "oss" or not parsed.netloc:
        raise AliyunProjectTrainingError(
            "Alibaba Cloud OSS URI must use oss://<bucket>/<prefix>"
        )
    bucket = parsed.netloc.split(".oss-", 1)[0]
    return bucket, parsed.path.strip("/")


def _dlc_oss_uri(bucket: str, prefix: str, region: str) -> str:
    return f"oss://{bucket}.oss-{region}-internal.aliyuncs.com/{prefix.strip('/')}/"


def _join_prefix(*parts: str) -> str:
    return "/".join(part.strip("/") for part in parts if part.strip("/"))


def _repo_root() -> Path:
    return Path(__file__).resolve().parents[3]

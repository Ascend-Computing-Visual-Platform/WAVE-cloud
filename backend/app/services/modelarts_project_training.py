from __future__ import annotations

from dataclasses import dataclass
import mimetypes
from pathlib import Path
from typing import Any
from urllib.parse import urlparse
import zipfile

from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.schemas.task_spec import TaskSpec
from app.services.compute_providers.huawei_modelarts import (
    normalize_modelarts_config_value,
)
from app.services.autodl_project_training import (
    AutoDLProjectTrainingError,
    prepare_autodl_training_dataset,
)
from app.services.obs import put_bucket_object_bytes


class ModelArtsProjectTrainingError(RuntimeError):
    pass


@dataclass(frozen=True)
class PreparedModelArtsDataset:
    dataset_id: str
    image_count: int
    box_count: int
    class_names: list[str]
    archive_bytes: int
    object_count: int
    data_uri: str
    code_uri: str
    boot_file: str

    def summary(self) -> dict[str, Any]:
        return {
            "dataset_id": self.dataset_id,
            "image_count": self.image_count,
            "box_count": self.box_count,
            "class_names": self.class_names,
            "archive_bytes": self.archive_bytes,
            "object_count": self.object_count,
            "data_uri": self.data_uri,
            "code_uri": self.code_uri,
            "boot_file": self.boot_file,
        }


def prepare_modelarts_training(
    db: Session,
    owner_id: int,
    task_spec: TaskSpec,
    run_key: str,
    settings: Settings | None = None,
) -> PreparedModelArtsDataset:
    s = settings or get_settings()
    data_bucket = normalize_modelarts_config_value(s.huawei_obs_data_bucket)
    if not data_bucket:
        raise ModelArtsProjectTrainingError("HUAWEI_OBS_DATA_BUCKET is required")
    code_uri = normalize_modelarts_config_value(s.huawei_obs_code_uri).rstrip("/")
    if not code_uri:
        raise ModelArtsProjectTrainingError("HUAWEI_OBS_CODE_URI is required")

    try:
        prepared = prepare_autodl_training_dataset(db, owner_id, task_spec, s)
    except AutoDLProjectTrainingError as exc:
        raise ModelArtsProjectTrainingError(
            str(exc).replace("AutoDL", "ModelArts")
        ) from exc

    version = task_spec.dataset.version_id or run_key
    data_prefix = f"wave/datasets/{prepared.dataset_id}/{version}".strip("/")
    object_count = 0
    try:
        with zipfile.ZipFile(prepared.archive_path) as archive:
            for info in archive.infolist():
                if info.is_dir() or not info.filename.startswith("dataset/"):
                    continue
                relative = info.filename.removeprefix("dataset/")
                if not relative:
                    continue
                content_type = mimetypes.guess_type(relative)[0]
                put_bucket_object_bytes(
                    data_bucket,
                    f"{data_prefix}/{relative}",
                    archive.read(info),
                    content_type,
                    region=s.hw_region,
                    settings=s,
                )
                object_count += 1
        _upload_training_code(code_uri, s)
    except Exception as exc:
        raise ModelArtsProjectTrainingError(
            f"Failed to prepare ModelArts training inputs: {exc}"
        ) from exc
    finally:
        Path(prepared.archive_path).unlink(missing_ok=True)

    return PreparedModelArtsDataset(
        dataset_id=prepared.dataset_id,
        image_count=prepared.image_count,
        box_count=prepared.box_count,
        class_names=prepared.class_names,
        archive_bytes=prepared.archive_bytes,
        object_count=object_count,
        data_uri=f"obs://{data_bucket}/{data_prefix}/",
        code_uri=f"{code_uri}/",
        boot_file="modelarts_yolo_train.py",
    )


def _upload_training_code(code_uri: str, settings: Settings) -> None:
    bucket, prefix = _parse_obs_uri(code_uri)
    repo_root = Path(__file__).resolve().parents[3]
    for filename in ("modelarts_yolo_train.py", "wave_train.py", "wave_classify.py"):
        source = repo_root / "tools" / filename
        if not source.is_file():
            raise ModelArtsProjectTrainingError(
                f"ModelArts training code is missing: {source}"
            )
        put_bucket_object_bytes(
            bucket,
            f"{prefix}/{filename}".strip("/"),
            source.read_bytes(),
            "text/x-python",
            region=settings.hw_region,
            settings=settings,
        )


def _parse_obs_uri(uri: str) -> tuple[str, str]:
    parsed = urlparse(uri)
    if parsed.scheme != "obs" or not parsed.netloc:
        raise ModelArtsProjectTrainingError(
            "HUAWEI_OBS_CODE_URI must use obs://<bucket>/<prefix>"
        )
    return parsed.netloc, parsed.path.strip("/")


prepare_modelarts_yolo_training = prepare_modelarts_training

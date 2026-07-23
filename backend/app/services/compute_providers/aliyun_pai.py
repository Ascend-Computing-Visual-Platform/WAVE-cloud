"""Alibaba Cloud PAI-DLC managed training adapter."""

from __future__ import annotations

import json
from typing import Any

from app.config import Settings, get_settings
from app.schemas.task_spec import TaskSpec


class AliyunPAIError(RuntimeError):
    pass


class AliyunPAIClient:
    """Small wrapper around Alibaba Cloud's generated PAI-DLC SDK."""

    def __init__(self, settings: Settings | None = None, *, client: Any = None) -> None:
        self.settings = settings or get_settings()
        self._client = client

    @property
    def credentials_configured(self) -> bool:
        s = self.settings
        return all(
            _present(value)
            for value in (
                s.aliyun_access_key_id,
                s.aliyun_access_key_secret,
                s.aliyun_region,
            )
        )

    @property
    def configured(self) -> bool:
        s = self.settings
        return all(
            _present(value)
            for value in (
                s.aliyun_access_key_id,
                s.aliyun_access_key_secret,
                s.aliyun_region,
                s.aliyun_pai_workspace_id,
                s.aliyun_pai_ecs_spec or s.aliyun_pai_ecs_spec_map,
                s.aliyun_oss_data_uri,
                s.aliyun_oss_artifact_uri,
                s.aliyun_acr_image,
            )
        )

    def create_training_job(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not self.settings.aliyun_enable_real_create:
            raise AliyunPAIError(
                "Alibaba Cloud real job creation is disabled; set "
                "ALIYUN_ENABLE_REAL_CREATE=true after confirming billing"
            )
        if not self.configured:
            raise AliyunPAIError("Alibaba Cloud PAI-DLC is not fully configured")
        try:
            from alibabacloud_pai_dlc20201203.models import CreateJobRequest

            response = self._sdk_client().create_job(
                CreateJobRequest().from_map(payload)
            )
            return _response_body(response)
        except AliyunPAIError:
            raise
        except Exception as exc:
            raise AliyunPAIError(f"PAI-DLC create job failed: {exc}") from exc

    def get_training_job(self, job_id: str) -> dict[str, Any]:
        try:
            from alibabacloud_pai_dlc20201203.models import GetJobRequest

            request = GetJobRequest()
            return _response_body(self._sdk_client().get_job(job_id, request))
        except AliyunPAIError:
            raise
        except Exception as exc:
            raise AliyunPAIError(f"PAI-DLC get job failed: {exc}") from exc

    def stop_training_job(self, job_id: str) -> dict[str, Any]:
        try:
            return _response_body(self._sdk_client().stop_job(job_id))
        except AliyunPAIError:
            raise
        except Exception as exc:
            raise AliyunPAIError(f"PAI-DLC stop job failed: {exc}") from exc

    def list_ecs_specs(self) -> list[dict[str, Any]]:
        if not self.credentials_configured:
            raise AliyunPAIError("Alibaba Cloud credentials are not configured")
        try:
            from alibabacloud_pai_dlc20201203.models import ListEcsSpecsRequest

            response = _response_body(
                self._sdk_client().list_ecs_specs(
                    ListEcsSpecsRequest(page_number=1, page_size=100)
                )
            )
            specs = response.get("EcsSpecs") or response.get("ecs_specs") or []
            return [item for item in specs if isinstance(item, dict)]
        except AliyunPAIError:
            raise
        except Exception as exc:
            raise AliyunPAIError(f"PAI-DLC list ECS specs failed: {exc}") from exc

    def get_training_job_observability(
        self, job_id: str, *, job: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        """Return best-effort events and worker logs for a DLC job."""
        from alibabacloud_pai_dlc20201203.models import (
            GetJobEventsRequest,
            GetPodLogsRequest,
        )

        events_body = _response_body(
            self._sdk_client().get_job_events(
                job_id, GetJobEventsRequest(max_events_num=100)
            )
        )
        events = events_body.get("Events") or events_body.get("events") or []
        current_job = job or self.get_training_job(job_id)
        pods = current_job.get("Pods") or current_job.get("pods") or []
        log_lines: list[str] = []
        for pod in pods[:4] if isinstance(pods, list) else []:
            if not isinstance(pod, dict):
                continue
            pod_id = str(pod.get("PodId") or pod.get("pod_id") or "")
            pod_uid = str(pod.get("PodUid") or pod.get("pod_uid") or "")
            if not pod_id:
                continue
            logs_body = _response_body(
                self._sdk_client().get_pod_logs(
                    job_id,
                    pod_id,
                    GetPodLogsRequest(max_lines=500, pod_uid=pod_uid or None),
                )
            )
            logs = logs_body.get("Logs") or logs_body.get("logs") or []
            if isinstance(logs, list):
                log_lines.extend(str(line) for line in logs)
        return {
            "events": (
                [str(event) for event in events] if isinstance(events, list) else []
            ),
            "logs": log_lines,
        }

    def _sdk_client(self) -> Any:
        if self._client is not None:
            return self._client
        if not self.credentials_configured:
            raise AliyunPAIError("Alibaba Cloud credentials are not configured")
        try:
            from alibabacloud_pai_dlc20201203.client import Client
            from alibabacloud_tea_openapi.models import Config
        except ImportError as exc:
            raise AliyunPAIError(
                "Alibaba Cloud SDK is not installed; install project requirements"
            ) from exc

        s = self.settings
        endpoint = s.aliyun_pai_endpoint or f"pai-dlc.{s.aliyun_region}.aliyuncs.com"
        config = Config(
            access_key_id=s.aliyun_access_key_id,
            access_key_secret=s.aliyun_access_key_secret,
            region_id=s.aliyun_region,
            endpoint=endpoint,
            protocol="https",
        )
        self._client = Client(config)
        return self._client


def build_aliyun_pai_payload(
    task_spec: TaskSpec,
    *,
    job_name: str,
    max_hours: float,
    chip: str | None = None,
    data_uri: str | None = None,
    dataset_archive_name: str | None = None,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Translate a WAVE task spec into a PAI-DLC CreateJob request."""
    s = settings or get_settings()
    model_name = task_spec.model.name or ""
    dataset_format = task_spec.dataset.format or "yolo"
    export_formats = ",".join(task_spec.export.formats)
    data_path = "/mnt/data"
    prepare_command = ""
    if dataset_archive_name:
        data_path = "/tmp/wave-dataset/dataset"
        prepare_command = (
            'python -c "import zipfile; '
            f"zipfile.ZipFile('/mnt/data/{dataset_archive_name}').extractall("
            "'/tmp/wave-dataset')\" && "
        )
    command = (
        prepare_command + "python /opt/wave/tools/wave_train.py "
        f"--task {task_spec.task_type} "
        f"--model {model_name} "
        f"--data {data_path} "
        "--output /mnt/output "
        f"--dataset-format {dataset_format} "
        f"--epochs {task_spec.train.epochs} "
        f"--batch {task_spec.train.batch} "
        f"--imgsz {task_spec.train.imgsz} "
        f"--optimizer {task_spec.train.optimizer} "
        f"--lr {task_spec.train.lr} "
        f"--workers {task_spec.train.workers} "
        f"--seed {task_spec.train.seed} "
        f"--export {export_formats}"
    )
    data_sources = [
        {
            "Uri": data_uri or s.aliyun_oss_data_uri or "",
            "MountPath": "/mnt/data",
        }
    ]
    if s.aliyun_oss_artifact_uri:
        artifact_uri = _job_artifact_uri(s.aliyun_oss_artifact_uri, job_name)
        data_sources.append(
            {
                "Uri": artifact_uri,
                "MountPath": "/mnt/output",
            }
        )

    payload: dict[str, Any] = {
        "WorkspaceId": s.aliyun_pai_workspace_id or "",
        "DisplayName": _safe_job_name(job_name),
        "JobType": "PyTorchJob",
        "JobSpecs": [
            {
                "Type": "Worker",
                "Image": s.aliyun_acr_image or "",
                "PodCount": 1,
                "EcsSpec": resolve_aliyun_ecs_spec(chip, s),
            }
        ],
        "UserCommand": command,
        "DataSources": data_sources,
        "JobMaxRunningTimeMinutes": max(1, min(int(max_hours * 60), 10080)),
    }
    if s.aliyun_pai_resource_id:
        payload["ResourceId"] = s.aliyun_pai_resource_id
    return payload


_PAI_STATUS_MAP = {
    "Creating": "queued",
    "Queuing": "queued",
    "EnvPreparing": "queued",
    "Running": "running",
    "Stopping": "running",
    "Succeeded": "succeeded",
    "Failed": "failed",
    "Stopped": "stopped",
}


def map_aliyun_pai_status(raw: str | None) -> str:
    if not raw:
        return "queued"
    return _PAI_STATUS_MAP.get(raw, "queued")


def resolve_aliyun_ecs_spec(chip: str | None, settings: Settings) -> str:
    mapping = _ecs_spec_map(settings.aliyun_pai_ecs_spec_map)
    if chip:
        selected = mapping.get(_normalize_chip(chip))
        if selected:
            return selected
    return settings.aliyun_pai_ecs_spec or ""


def _ecs_spec_map(raw: str | None) -> dict[str, str]:
    if not raw or not raw.strip():
        return {}
    try:
        value = json.loads(raw)
    except json.JSONDecodeError:
        value = {}
        for item in raw.split(","):
            key, separator, spec = item.partition("=")
            if separator and key.strip() and spec.strip():
                value[key.strip()] = spec.strip()
    if not isinstance(value, dict):
        return {}
    return {
        _normalize_chip(str(key)): str(spec).strip()
        for key, spec in value.items()
        if str(spec).strip()
    }


def _normalize_chip(value: str) -> str:
    return "".join(ch for ch in value.lower() if ch.isalnum())


def _job_artifact_uri(base_uri: str, job_name: str) -> str:
    return f"{base_uri.rstrip('/')}/{_safe_job_name(job_name)}/"


def _response_body(response: Any) -> dict[str, Any]:
    body = getattr(response, "body", response)
    if isinstance(body, dict):
        return body
    if hasattr(body, "to_map"):
        mapped = body.to_map()
        if isinstance(mapped, dict):
            return mapped
    raise AliyunPAIError("PAI-DLC returned an invalid response body")


def _safe_job_name(value: str) -> str:
    cleaned = "".join(ch if ch.isalnum() or ch in "_.-" else "-" for ch in value)
    return cleaned[:128] or "wave-training"


def _present(value: str | None) -> bool:
    return bool(value and value.strip())

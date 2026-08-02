"""Alibaba Cloud PAI-DLC managed training adapter."""

from __future__ import annotations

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
    def configured(self) -> bool:
        s = self.settings
        return all(
            _present(value)
            for value in (
                s.aliyun_access_key_id,
                s.aliyun_access_key_secret,
                s.aliyun_region,
                s.aliyun_pai_workspace_id,
                s.aliyun_pai_ecs_spec,
                s.aliyun_oss_data_uri,
                s.aliyun_acr_image,
            )
        )

    def create_training_job(self, payload: dict[str, Any]) -> dict[str, Any]:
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

    def get_training_job_logs(self, job_id: str, pod_id: str) -> dict[str, Any]:
        try:
            from alibabacloud_pai_dlc20201203.models import GetPodLogsRequest

            request = GetPodLogsRequest(max_lines=200)
            return _response_body(
                self._sdk_client().get_pod_logs(job_id, pod_id, request)
            )
        except AliyunPAIError:
            raise
        except Exception as exc:
            raise AliyunPAIError(f"PAI-DLC get pod logs failed: {exc}") from exc

    def _sdk_client(self) -> Any:
        if self._client is not None:
            return self._client
        if not self.configured:
            raise AliyunPAIError("Alibaba Cloud PAI-DLC is not fully configured")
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
    settings: Settings | None = None,
    data_uri: str | None = None,
    artifact_uri: str | None = None,
    command_override: str | None = None,
) -> dict[str, Any]:
    """Translate a WAVE task spec into a PAI-DLC CreateJob request."""
    s = settings or get_settings()
    model_name = task_spec.model.name or ""
    dataset_format = task_spec.dataset.format or "yolo"
    export_formats = ",".join(task_spec.export.formats)
    default_command = (
        "python /opt/wave/tools/wave_train.py "
        f"--task {task_spec.task_type} "
        f"--model {model_name} "
        "--data /mnt/data "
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
    command = command_override or default_command
    data_sources = [
        {
            "Uri": data_uri or s.aliyun_oss_data_uri or "",
            "MountPath": "/mnt/data",
            "MountAccess": "RO",
        }
    ]
    output_uri = artifact_uri or s.aliyun_oss_artifact_uri
    if output_uri:
        data_sources.append(
            {
                "Uri": output_uri,
                "MountPath": "/mnt/output",
                "MountAccess": "RW",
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
                "EcsSpec": s.aliyun_pai_ecs_spec or "",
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


def aliyun_pai_pod_id(response: dict[str, Any]) -> str | None:
    pods = response.get("Pods") or response.get("pods") or []
    if not isinstance(pods, list):
        return None
    for pod in pods:
        if not isinstance(pod, dict):
            continue
        value = pod.get("PodId") or pod.get("pod_id") or pod.get("Name")
        if value:
            return str(value)
    return None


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

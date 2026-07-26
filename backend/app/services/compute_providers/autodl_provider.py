"""AutoDL ComputeProvider adapter — 完整的生命周期实现。

将 AutoDL REST API 封装为 ComputeProvider 接口，
支持 submit / status / stop / logs / artifacts。
"""

from __future__ import annotations

from typing import Any

from app.config import get_settings
from app.schemas.task_spec import TaskSpec
from app.services.compute_providers.base import (
    ComputeProvider,
    ProviderArtifact,
    ProviderJobInfo,
)
from app.services.compute_providers.autodl import AutoDLClient, AutoDLError


class AutoDLProvider(ComputeProvider):
    """AutoDL GPU 云 Provider — 完整生命周期。"""

    name = "autodl"

    def dry_run(self, task_spec: TaskSpec) -> Any:
        from app.schemas.pipeline_spec import DryRunCommand

        return DryRunCommand(
            provider=self.name,
            command="autodl instance create <payload.json>",
            commands=["autodl instance create <payload.json>"],
            required_profile_fields=[
                "token",
                "image_uuid",
                "gpu_spec_uuid",
            ],
            safety_notes=[
                "需要 AUTODL_TOKEN 环境变量",
                "实例按小时计费，请确保余额充足",
            ],
        )

    def submit(self, job_spec: dict) -> ProviderJobInfo:
        client = AutoDLClient()
        try:
            response = client.create_instance(job_spec)
            instance_uuid = response.get("instance_uuid") or response.get(
                "data", {}
            ).get("instance_uuid", "")
            return ProviderJobInfo(
                remote_job_id=instance_uuid,
                status="queued",
                accelerator=job_spec.get("gpu_spec_uuid", "unknown"),
                raw=response,
            )
        except AutoDLError as exc:
            return ProviderJobInfo(
                remote_job_id="",
                status="failed",
                warnings=[str(exc)],
            )

    def get_status(self, remote_job_id: str) -> ProviderJobInfo:
        client = AutoDLClient()
        try:
            response = client.status(remote_job_id)
            raw_status = response.get("status") or response.get("data", {}).get(
                "status", "running"
            )
            mapped = _map_autodl_status(raw_status)
            return ProviderJobInfo(
                remote_job_id=remote_job_id,
                status=mapped,
                raw=response.get("data", response),
            )
        except AutoDLError as exc:
            return ProviderJobInfo(
                remote_job_id=remote_job_id,
                status="failed",
                warnings=[str(exc)],
            )

    def stop(self, remote_job_id: str) -> ProviderJobInfo:
        client = AutoDLClient()
        try:
            client.power_off(remote_job_id)
            return ProviderJobInfo(
                remote_job_id=remote_job_id,
                status="stopped",
            )
        except AutoDLError as exc:
            return ProviderJobInfo(
                remote_job_id=remote_job_id,
                status="failed",
                warnings=[str(exc)],
            )

    def list_artifacts(self, remote_job_id: str) -> list[ProviderArtifact]:
        """列出 AutoDL 实例上的训练产物。

        产物路径约定: /root/autodl-tmp/wave-runs/
        """
        # AutoDL 没有原生 artifact API — 需通过 SSH 或 agent 获取
        # 这里返回约定路径，由 agent 端实际获取
        return [
            ProviderArtifact(
                key=f"wave-runs/{remote_job_id}/best.pt",
                size_bytes=0,
                content_type="application/octet-stream",
            ),
        ]

    def download_artifact(self, remote_job_id: str, artifact_key: str) -> bytes:
        raise NotImplementedError(
            "AutoDL artifact download requires SSH access — "
            "use scp from the training agent or JupyterLab terminal"
        )


def _map_autodl_status(raw: str) -> str:
    raw_lower = (raw or "").lower()
    mapping = {
        "creating": "queued",
        "starting": "queued",
        "running": "running",
        "stopping": "running",
        "stopped": "stopped",
        "released": "stopped",
        "failed": "failed",
    }
    for prefix, mapped in mapping.items():
        if raw_lower.startswith(prefix):
            return mapped
    return "queued"


def build_autodl_payload(task_spec: TaskSpec) -> dict[str, Any]:
    """从 TaskSpec 构建 AutoDL create 请求 payload。"""
    from app.services.compute_providers.live_preflight import (
        _autodl_gpu_spec_uuid,
        _autodl_image_uuid,
        _linux_train_command,
    )

    settings = get_settings()
    gpu_type = task_spec.compute.gpu_type or "RTX 4090"
    spec_uuid = _autodl_gpu_spec_uuid(gpu_type, settings)
    image_uuid = _autodl_image_uuid(task_spec, settings)

    return {
        "gpu_spec_uuid": spec_uuid,
        "image_uuid": image_uuid,
        "req_gpu_amount": 1,
        "start_command": _linux_train_command(task_spec),
        "max_hours": task_spec.compute.max_hours or 4,
    }

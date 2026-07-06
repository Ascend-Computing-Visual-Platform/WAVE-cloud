from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Iterator

from app.schemas.pipeline_spec import DryRunCommand
from app.schemas.task_spec import TaskSpec


class ComputeProvider(ABC):
    name: str

    @abstractmethod
    def dry_run(self, task_spec: TaskSpec) -> DryRunCommand:
        raise NotImplementedError

    def submit(self, job_spec: dict) -> dict:
        raise NotImplementedError("真实提交第一阶段未启用，请先使用 dry-run")

    def get_status(self, remote_job_id: str) -> dict:
        raise NotImplementedError("真实 Provider 状态查询尚未启用")

    def stream_logs(self, remote_job_id: str) -> Iterator[str]:
        raise NotImplementedError("真实 Provider 日志流尚未启用")

    def stop(self, remote_job_id: str) -> dict:
        raise NotImplementedError("真实 Provider 停止尚未启用")

    def list_artifacts(self, remote_job_id: str) -> list[dict]:
        raise NotImplementedError("真实 Provider 产物列表尚未启用")

    def download_artifact(self, remote_job_id: str, artifact_path: str) -> bytes:
        raise NotImplementedError("真实 Provider 产物下载尚未启用")

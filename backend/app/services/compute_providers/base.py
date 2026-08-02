from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Iterator
from dataclasses import dataclass, field
from typing import Any

from app.schemas.pipeline_spec import DryRunCommand
from app.schemas.task_spec import TaskSpec


@dataclass
class ProviderArtifact:
    """统一产物描述。"""

    key: str
    size_bytes: int = 0
    content_type: str = "application/octet-stream"
    last_modified: str | None = None


@dataclass
class ProviderJobInfo:
    """Provider 作业状态统一结构。"""

    remote_job_id: str
    status: str  # queued|running|succeeded|failed|stopped
    duration_seconds: float = 0
    accelerator: str | None = None
    logs_url: str | None = None
    artifacts: list[ProviderArtifact] = field(default_factory=list)
    raw: dict[str, Any] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)


class ComputeProvider(ABC):
    name: str

    @abstractmethod
    def dry_run(self, task_spec: TaskSpec) -> DryRunCommand: ...

    def submit(self, job_spec: dict) -> ProviderJobInfo:
        """提交训练作业。默认抛出以提示子类覆盖。"""
        raise NotImplementedError(
            "submit() 未实现 — 请使用真实 adapter 或 dry-run 模式"
        )

    def get_status(self, remote_job_id: str) -> ProviderJobInfo:
        """查询作业状态。默认返回 queued。"""
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status="queued",
            warnings=["get_status() 未实现，返回默认状态"],
        )

    def stream_logs(self, remote_job_id: str) -> Iterator[str]:
        """流式读取日志。默认返回空迭代器。"""
        yield from ()

    def stop(self, remote_job_id: str) -> ProviderJobInfo:
        """停止作业。默认返回 stopped。"""
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status="stopped",
            warnings=["stop() 未实现，返回 stopped 标记"],
        )

    def list_artifacts(self, remote_job_id: str) -> list[ProviderArtifact]:
        """列出产物。默认返回空列表。"""
        return []

    def download_artifact(self, remote_job_id: str, artifact_key: str) -> bytes:
        """下载产物。默认抛出。"""
        raise NotImplementedError("download_artifact() 未实现")

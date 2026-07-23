"""Provider adapter registry — 统一入口，按 provider 名称分发到真实或模拟实现。

模式:
  - simulation (默认): 所有操作返回模拟结果，不调用任何云 API
  - live: 根据配置完整性决定是否调用真实云 API；配置缺失时降级为预检模式

使用:
    from app.services.compute_providers.provider_registry import get_provider

    provider = get_provider("huawei_modelarts")
    result = provider.submit(job_spec)  # 模拟模式下返回模拟结果
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from app.config import Settings, get_settings


@dataclass
class ProviderResult:
    """Provider 操作统一返回结构。

    所有 provider (无论真实/模拟) 都返回此结构，
    前端据此渲染成功/失败/模拟状态。
    """

    ok: bool
    provider: str
    mode: str  # "live" | "simulation" | "live_preflight"
    remote_job_id: str | None = None
    status: str = "queued"
    accelerator: str | None = None
    data: dict[str, Any] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)


def get_provider_result_class() -> type:
    return ProviderResult


# ---------------------------------------------------------------------------
# 通用 payload 构建 (模拟)
# ---------------------------------------------------------------------------

_SIMULATED_JOB_NAME = "wave-simulated-training"


def _simulated_submit(provider: str, job_spec: dict) -> ProviderResult:
    """模拟提交: 返回假 remote_job_id 和警告。"""
    import uuid

    return ProviderResult(
        ok=True,
        provider=provider,
        mode="simulation",
        remote_job_id=f"sim-{provider}-{uuid.uuid4().hex[:8]}",
        status="queued",
        accelerator="simulated",
        data={
            "submit_payload": job_spec,
            "submit_mode": "simulation",
        },
        warnings=[
            f"{provider} 当前为模拟模式，尚未调用真实云 API。",
            "设置 WAVE_COMPUTE_PROVIDER_MODE=live 并完成云凭证配置后可启用真实提交。",
        ],
    )


def _simulated_status(provider: str, remote_job_id: str) -> ProviderResult:
    """模拟状态查询: 总是返回 running。"""
    return ProviderResult(
        ok=True,
        provider=provider,
        mode="simulation",
        remote_job_id=remote_job_id,
        status="running",
        accelerator="simulated",
        data={
            "status": "running",
            "duration_seconds": 0,
            "simulated": True,
        },
        warnings=[f"状态查询为模拟: {provider} {remote_job_id}"],
    )


def _simulated_stop(provider: str, remote_job_id: str) -> ProviderResult:
    """模拟停止。"""
    return ProviderResult(
        ok=True,
        provider=provider,
        mode="simulation",
        remote_job_id=remote_job_id,
        status="stopped",
        accelerator="simulated",
        data={"stopped": True, "simulated": True},
        warnings=[f"停止操作为模拟: {provider} {remote_job_id}"],
    )


# ---------------------------------------------------------------------------
# 真实 Provider 分发
# ---------------------------------------------------------------------------


def _live_submit_modelarts(
    job_spec: dict,
    *,
    settings: Settings | None = None,
) -> ProviderResult:
    """华为云 ModelArts 真实提交。"""
    s = settings or get_settings()
    try:
        from app.services.compute_providers.huawei_modelarts import (
            HuaweiModelArtsClient,
            ModelArtsError,
            modelarts_job_id,
        )
    except ImportError:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live",
            errors=["ModelArts adapter not available"],
        )

    client = HuaweiModelArtsClient(s)
    if not client.configured:
        from app.services.compute_providers.huawei_modelarts import (
            resolve_credentials,
            resolve_project_id,
        )

        creds = resolve_credentials(s)
        pid = resolve_project_id(s)
        missing_parts = []
        if not creds:
            missing_parts.append("AK/SK (HW_AK/HW_SK 环境变量 或 ECS 委托/元数据)")
        if not pid:
            missing_parts.append("MODELARTS_PROJECT_ID (环境变量 或 ECS project_id)")
        if not (s.modelarts_endpoint or "").strip():
            missing_parts.append("MODELARTS_ENDPOINT")
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live_preflight",
            errors=[
                f"ModelArts 未完整配置，缺少: {', '.join(missing_parts) if missing_parts else '未知'}."
            ],
        )

    try:
        response = client.create_training_job(job_spec)
        remote_job_id = modelarts_job_id(response)
        accelerator = (
            job_spec.get("spec", {}).get("resource", {}).get("flavor_id", "unknown")
        )
        if not remote_job_id:
            raise ModelArtsError("ModelArts create response did not include a job id")
        return ProviderResult(
            ok=True,
            provider="huawei_modelarts",
            mode="live",
            remote_job_id=remote_job_id,
            status="queued",
            accelerator=accelerator,
            data={"modelarts_response": response},
            warnings=[
                f"ModelArts 作业已提交: {remote_job_id}",
                "训练作业创建请求已发送，后续需轮询状态。",
            ],
        )
    except ModelArtsError as exc:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live",
            status="failed",
            errors=[str(exc)],
            data={"error_type": "ModelArtsError"},
        )
    except Exception as exc:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live",
            status="failed",
            errors=[f"ModelArts 提交异常: {exc}"],
        )


def _live_status_modelarts(
    remote_job_id: str,
    *,
    settings: Settings | None = None,
) -> ProviderResult:
    """华为云 ModelArts 真实状态查询。"""
    s = settings or get_settings()
    try:
        from app.services.compute_providers.huawei_modelarts import (
            HuaweiModelArtsClient,
            ModelArtsError,
            modelarts_accelerator,
            modelarts_status_phase,
            modelarts_task_id,
            map_modelarts_status,
        )
    except ImportError:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live",
            errors=["ModelArts adapter not available"],
        )

    client = HuaweiModelArtsClient(s)
    if not client.configured:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live_preflight",
            errors=["ModelArts not configured"],
        )

    try:
        response = client.get_training_job(remote_job_id)
        raw_status = modelarts_status_phase(response)
        mapped_status = map_modelarts_status(raw_status)
        task_id = modelarts_task_id(response)
        data: dict[str, Any] = {
            "raw_status": raw_status,
            "modelarts_response": response,
            "task_id": task_id,
        }
        # Logs are best-effort: a newly queued job can legitimately return 404
        # before its worker task exists.
        try:
            data["modelarts_logs"] = client.get_training_job_logs(
                remote_job_id, task_id=task_id
            )
        except Exception as log_exc:
            data["modelarts_logs_error"] = str(log_exc)
        try:
            data["log_url"] = client.get_training_job_log_url(
                remote_job_id, task_id=task_id
            )
        except Exception:
            pass
        return ProviderResult(
            ok=True,
            provider="huawei_modelarts",
            mode="live",
            remote_job_id=remote_job_id,
            status=mapped_status,
            accelerator=modelarts_accelerator(response),
            data=data,
        )
    except ModelArtsError as exc:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live",
            remote_job_id=remote_job_id,
            status="failed",
            errors=[str(exc)],
        )
    except Exception as exc:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live",
            remote_job_id=remote_job_id,
            status="failed",
            errors=[f"ModelArts status query error: {exc}"],
        )


def _live_stop_modelarts(
    remote_job_id: str,
    *,
    settings: Settings | None = None,
) -> ProviderResult:
    """华为云 ModelArts 真实停止。"""
    s = settings or get_settings()
    try:
        from app.services.compute_providers.huawei_modelarts import (
            HuaweiModelArtsClient,
            ModelArtsError,
        )
    except ImportError:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live",
            errors=["ModelArts adapter not available"],
        )

    client = HuaweiModelArtsClient(s)
    if not client.configured:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live_preflight",
            errors=["ModelArts not configured"],
        )

    try:
        response = client.stop_training_job(remote_job_id)
        return ProviderResult(
            ok=True,
            provider="huawei_modelarts",
            mode="live",
            remote_job_id=remote_job_id,
            status="stopped",
            data={"modelarts_response": response},
        )
    except ModelArtsError as exc:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live",
            remote_job_id=remote_job_id,
            status="failed",
            errors=[str(exc)],
        )
    except Exception as exc:
        return ProviderResult(
            ok=False,
            provider="huawei_modelarts",
            mode="live",
            remote_job_id=remote_job_id,
            status="failed",
            errors=[f"ModelArts stop error: {exc}"],
        )


# ---------------------------------------------------------------------------
# 统一入口
# ---------------------------------------------------------------------------

CLOUD_PROVIDER_NAMES = frozenset({"huawei_modelarts", "aliyun_pai"})


def get_mode(settings: Settings | None = None) -> str:
    s = settings or get_settings()
    return "live" if s.wave_compute_provider_mode.lower() == "live" else "simulation"


def submit_job(
    provider: str,
    job_spec: dict,
    *,
    settings: Settings | None = None,
) -> ProviderResult:
    """提交训练作业到指定 provider。

    模拟模式: 返回假 remote_job_id
    live 模式: 调用真实云 API
    """
    s = settings or get_settings()
    mode = get_mode(s)

    if mode != "live":
        return _simulated_submit(provider, job_spec)

    # live mode — dispatch to real adapter
    if provider == "huawei_modelarts":
        return _live_submit_modelarts(job_spec, settings=s)
    if provider == "aliyun_pai":
        return _live_submit_aliyun(job_spec, settings=s)

    return _simulated_submit(provider, job_spec)


def query_job_status(
    provider: str,
    remote_job_id: str,
    *,
    settings: Settings | None = None,
) -> ProviderResult:
    """查询云作业状态。

    模拟模式: 总是返回 running
    live 模式: 调用真实云 API
    """
    s = settings or get_settings()
    mode = get_mode(s)

    if mode != "live":
        return _simulated_status(provider, remote_job_id)

    if provider == "huawei_modelarts":
        return _live_status_modelarts(remote_job_id, settings=s)
    if provider == "aliyun_pai":
        return _live_status_aliyun(remote_job_id, settings=s)

    return _simulated_status(provider, remote_job_id)


def stop_job(
    provider: str,
    remote_job_id: str,
    *,
    settings: Settings | None = None,
) -> ProviderResult:
    """停止云作业。

    模拟模式: 模拟停止
    live 模式: 调用真实云 API
    """
    s = settings or get_settings()
    mode = get_mode(s)

    if mode != "live":
        return _simulated_stop(provider, remote_job_id)

    if provider == "huawei_modelarts":
        return _live_stop_modelarts(remote_job_id, settings=s)
    if provider == "aliyun_pai":
        return _live_stop_aliyun(remote_job_id, settings=s)

    return _simulated_stop(provider, remote_job_id)


def _live_submit_aliyun(
    job_spec: dict, *, settings: Settings | None = None
) -> ProviderResult:
    s = settings or get_settings()
    from app.services.compute_providers.aliyun_pai import (
        AliyunPAIClient,
        AliyunPAIError,
    )

    client = AliyunPAIClient(s)
    if not client.configured:
        return ProviderResult(
            ok=False,
            provider="aliyun_pai",
            mode="live_preflight",
            errors=["Alibaba Cloud PAI-DLC is not fully configured"],
        )
    if not s.aliyun_enable_real_create:
        return ProviderResult(
            ok=False,
            provider="aliyun_pai",
            mode="live_preflight",
            errors=[
                "Alibaba Cloud real job creation is disabled; set "
                "ALIYUN_ENABLE_REAL_CREATE=true after confirming billing"
            ],
        )
    try:
        response = client.create_training_job(job_spec)
        remote_job_id = str(response.get("JobId") or response.get("job_id") or "")
        if not remote_job_id:
            raise AliyunPAIError("PAI-DLC response did not contain JobId")
        return ProviderResult(
            ok=True,
            provider="aliyun_pai",
            mode="live",
            remote_job_id=remote_job_id,
            status="queued",
            accelerator=job_spec.get("JobSpecs", [{}])[0].get("EcsSpec"),
            data={"aliyun_response": response},
        )
    except AliyunPAIError as exc:
        return ProviderResult(
            ok=False,
            provider="aliyun_pai",
            mode="live",
            status="failed",
            errors=[str(exc)],
        )


def _live_status_aliyun(
    remote_job_id: str, *, settings: Settings | None = None
) -> ProviderResult:
    s = settings or get_settings()
    from app.services.compute_providers.aliyun_pai import (
        AliyunPAIClient,
        AliyunPAIError,
        map_aliyun_pai_status,
    )

    client = AliyunPAIClient(s)
    if not client.configured:
        return ProviderResult(
            ok=False,
            provider="aliyun_pai",
            mode="live_preflight",
            errors=["Alibaba Cloud PAI-DLC is not fully configured"],
        )
    try:
        response = client.get_training_job(remote_job_id)
        raw_status = str(response.get("Status") or response.get("status") or "")
        data: dict[str, Any] = {
            "raw_status": raw_status,
            "aliyun_response": response,
        }
        try:
            observability = client.get_training_job_observability(
                remote_job_id, job=response
            )
            data["aliyun_events"] = observability["events"]
            data["aliyun_logs"] = observability["logs"]
        except Exception as log_exc:
            data["aliyun_logs_error"] = str(log_exc)
        return ProviderResult(
            ok=True,
            provider="aliyun_pai",
            mode="live",
            remote_job_id=remote_job_id,
            status=map_aliyun_pai_status(raw_status),
            data=data,
        )
    except AliyunPAIError as exc:
        return ProviderResult(
            ok=False,
            provider="aliyun_pai",
            mode="live",
            remote_job_id=remote_job_id,
            status="failed",
            errors=[str(exc)],
        )


def _live_stop_aliyun(
    remote_job_id: str, *, settings: Settings | None = None
) -> ProviderResult:
    s = settings or get_settings()
    from app.services.compute_providers.aliyun_pai import (
        AliyunPAIClient,
        AliyunPAIError,
    )

    client = AliyunPAIClient(s)
    if not client.configured:
        return ProviderResult(
            ok=False,
            provider="aliyun_pai",
            mode="live_preflight",
            errors=["Alibaba Cloud PAI-DLC is not fully configured"],
        )
    try:
        response = client.stop_training_job(remote_job_id)
        return ProviderResult(
            ok=True,
            provider="aliyun_pai",
            mode="live",
            remote_job_id=remote_job_id,
            status="stopped",
            data={"aliyun_response": response},
        )
    except AliyunPAIError as exc:
        return ProviderResult(
            ok=False,
            provider="aliyun_pai",
            mode="live",
            remote_job_id=remote_job_id,
            status="failed",
            errors=[str(exc)],
        )

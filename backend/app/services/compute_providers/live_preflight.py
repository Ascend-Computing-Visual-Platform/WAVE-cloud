from __future__ import annotations

from typing import Any

from app.config import Settings, get_settings
from app.schemas.task_spec import TaskSpec
from app.services.compute_market import ComputeSku


ComputeMarketProvider = str


def compute_provider_status(settings: Settings | None = None) -> dict[str, Any]:
    s = settings or get_settings()
    mode = _mode(s)
    providers = {
        "autodl": _provider_status(
            label="AutoDL",
            required=_autodl_required(),
            values={
                "AUTODL_TOKEN": s.autodl_token,
                "AUTODL_IMAGE_UUID": s.autodl_image_uuid,
                "AUTODL_GPU_SPEC_UUID_RTX_4090": s.autodl_gpu_spec_uuid_rtx_4090,
            },
            docs_url="https://www.autodl.com/docs/instance_pro_api/",
            next_steps=[
                "完成 AutoDL 实名认证",
                "在控制台生成开发者 Token",
                "确定镜像 UUID 和 GPU 规格 UUID",
            ],
        ),
        "huawei_cloud": _provider_status(
            label="华为云 ModelArts",
            required=_huawei_required(),
            values={
                "HW_AK": s.hw_ak,
                "HW_SK": s.hw_sk,
                "OBS_URL": s.obs_url,
                "MODELARTS_PROJECT_ID": s.modelarts_project_id,
                "MODELARTS_ENDPOINT": s.modelarts_endpoint,
                "HUAWEI_SWR_IMAGE": s.huawei_swr_image,
            },
            docs_url="https://support.huaweicloud.com/sdkreference-modelarts/modelarts_04_0001.html",
            next_steps=[
                "创建 IAM 子用户或委托",
                "创建 OBS 桶并配置访问域名",
                "推送训练镜像到 SWR",
                "确认 ModelArts 工作空间和资源池",
            ],
        ),
        "aliyun_cloud": _provider_status(
            label="阿里云 PAI-DLC",
            required=_aliyun_required(),
            values={
                "ALIYUN_ACCESS_KEY_ID": s.aliyun_access_key_id,
                "ALIYUN_ACCESS_KEY_SECRET": s.aliyun_access_key_secret,
                "ALIYUN_PAI_WORKSPACE_ID": s.aliyun_pai_workspace_id,
                "ALIYUN_OSS_DATA_URI": s.aliyun_oss_data_uri,
                "ALIYUN_ACR_IMAGE": s.aliyun_acr_image,
            },
            docs_url="https://help.aliyun.com/zh/pai/developer-reference/api-pai-dlc-2020-12-03-createjob",
            next_steps=[
                "创建 RAM 用户或角色",
                "准备 OSS 数据路径",
                "推送训练镜像到 ACR",
                "确认 PAI 工作空间和资源配额",
            ],
        ),
    }
    return {
        "mode": mode,
        "live_execution_enabled": mode == "live",
        "providers": providers,
    }


def build_live_provider_payload(
    *,
    provider: ComputeMarketProvider,
    sku: ComputeSku,
    task_spec: TaskSpec,
    runtime_plan: dict[str, Any],
    settings: Settings | None = None,
) -> dict[str, Any]:
    s = settings or get_settings()
    mode = _mode(s)
    readiness = compute_provider_status(s)["providers"][provider]
    base = {
        "mode": "simulation" if mode != "live" else "live_preflight",
        "provider": provider,
        "sku_id": sku.id,
        "runtime": runtime_plan,
        "live_ready": readiness["configured"],
        "missing": readiness["missing"],
        "docs_url": readiness["docs_url"],
    }
    if mode != "live":
        return {
            **base,
            "start_command": "python tools/wave_train.py --help",
            "secret_required_later": f"{provider.upper()}_API_TOKEN",
            "next_step": "设置 WAVE_COMPUTE_PROVIDER_MODE=live 后，后端会先执行真实云配置预检。",
        }

    preview = _request_preview(provider, sku, task_spec, runtime_plan, s)
    return {
        **base,
        "mode": (
            "live_preflight_ready"
            if readiness["configured"]
            else "live_preflight_blocked"
        ),
        "request_preview": preview,
        "next_step": (
            "配置完整。下一步实现 provider adapter start() 并接入后台 worker。"
            if readiness["configured"]
            else "配置未完整，后端不会创建真实云资源。"
        ),
    }


def missing_for_provider(
    provider: ComputeMarketProvider, settings: Settings | None = None
) -> list[str]:
    status = compute_provider_status(settings)
    return list(status["providers"].get(provider, {}).get("missing", []))


def _mode(settings: Settings) -> str:
    return (
        "live"
        if settings.wave_compute_provider_mode.lower() == "live"
        else "simulation"
    )


def _provider_status(
    *,
    label: str,
    required: list[str],
    values: dict[str, str | None],
    docs_url: str,
    next_steps: list[str],
) -> dict[str, Any]:
    missing = [key for key in required if not _present(values.get(key))]
    configured_keys = [key for key in required if key not in missing]
    return {
        "label": label,
        "configured": not missing,
        "required": required,
        "configured_keys": configured_keys,
        "missing": missing,
        "docs_url": docs_url,
        "next_steps": next_steps,
    }


def _autodl_required() -> list[str]:
    return [
        "AUTODL_TOKEN",
        "AUTODL_IMAGE_UUID",
        "AUTODL_GPU_SPEC_UUID_RTX_4090",
    ]


def _huawei_required() -> list[str]:
    return [
        "HW_AK",
        "HW_SK",
        "OBS_URL",
        "MODELARTS_PROJECT_ID",
        "MODELARTS_ENDPOINT",
        "HUAWEI_SWR_IMAGE",
    ]


def _aliyun_required() -> list[str]:
    return [
        "ALIYUN_ACCESS_KEY_ID",
        "ALIYUN_ACCESS_KEY_SECRET",
        "ALIYUN_PAI_WORKSPACE_ID",
        "ALIYUN_OSS_DATA_URI",
        "ALIYUN_ACR_IMAGE",
    ]


def _request_preview(
    provider: ComputeMarketProvider,
    sku: ComputeSku,
    task_spec: TaskSpec,
    runtime_plan: dict[str, Any],
    settings: Settings,
) -> dict[str, Any]:
    if provider == "autodl":
        return _autodl_preview(sku, task_spec, settings)
    if provider == "huawei_cloud":
        return _huawei_preview(sku, task_spec, runtime_plan, settings)
    if provider == "aliyun_cloud":
        return _aliyun_preview(sku, task_spec, runtime_plan, settings)
    return {}


def _autodl_preview(
    sku: ComputeSku, task_spec: TaskSpec, settings: Settings
) -> dict[str, Any]:
    return {
        "method": "POST",
        "url": f"{settings.autodl_api_base.rstrip('/')}/api/v1/dev/instance/pro/create",
        "headers": {"Authorization": "***"},
        "body": {
            "data_center_list": _csv(settings.autodl_default_data_centers),
            "req_gpu_amount": 1,
            "expand_system_disk_by_gb": max(0, sku.system_disk_gb - 30),
            "gpu_spec_uuid": _autodl_gpu_spec_uuid(sku.chip, settings) or "<missing>",
            "image_uuid": settings.autodl_image_uuid or "<missing>",
            "cuda_v_from": 118,
            "instance_name": _job_display_name(task_spec),
            "start_command": _linux_train_command(task_spec),
        },
    }


def _huawei_preview(
    sku: ComputeSku,
    task_spec: TaskSpec,
    runtime_plan: dict[str, Any],
    settings: Settings,
) -> dict[str, Any]:
    return {
        "action": "modelarts.training_job.create",
        "endpoint": settings.modelarts_endpoint or "<missing>",
        "project_id": _redacted_presence(settings.modelarts_project_id),
        "body": {
            "name": _job_display_name(task_spec),
            "workspace_id": settings.huawei_modelarts_workspace_id or "<optional>",
            "pool_id": settings.huawei_modelarts_pool_id or "<optional>",
            "image": settings.huawei_swr_image or "<missing>",
            "flavor": {
                "chip": sku.chip,
                "gpu_memory_gb": sku.gpu_memory_gb,
                "cpu_cores": runtime_plan.get("cpu_cores"),
                "memory_gb": runtime_plan.get("memory_gb"),
            },
            "inputs": {
                "dataset": _obs_uri(settings.huawei_obs_data_bucket, task_spec),
            },
            "outputs": {
                "artifacts": _obs_uri(settings.huawei_obs_artifact_bucket, task_spec),
            },
            "command": _linux_train_command(task_spec),
        },
    }


def _aliyun_preview(
    sku: ComputeSku,
    task_spec: TaskSpec,
    runtime_plan: dict[str, Any],
    settings: Settings,
) -> dict[str, Any]:
    return {
        "method": "POST",
        "url": f"https://pai-dlc.{settings.aliyun_region}.aliyuncs.com/api/v1/jobs",
        "body": {
            "DisplayName": _job_display_name(task_spec),
            "JobType": "PyTorchJob",
            "JobSpecs": [
                {
                    "Type": "Worker",
                    "Image": settings.aliyun_acr_image or "<missing>",
                    "PodCount": 1,
                    "UserCommand": _linux_train_command(task_spec),
                    "ResourceConfig": {
                        "CPU": runtime_plan.get("cpu_cores"),
                        "Memory": f"{runtime_plan.get('memory_gb')}Gi",
                        "GPU": 1,
                        "GPUType": sku.chip,
                    },
                }
            ],
            "DataSources": [
                {
                    "Uri": settings.aliyun_oss_data_uri or "<missing>",
                    "MountPath": "/workspace/dataset",
                }
            ],
            "WorkspaceId": settings.aliyun_pai_workspace_id or "<missing>",
            "ResourceId": settings.aliyun_pai_resource_id or "<optional>",
            "JobMaxRunningTimeMinutes": int((task_spec.compute.max_hours or 1) * 60),
        },
    }


def _autodl_gpu_spec_uuid(chip: str, settings: Settings) -> str | None:
    key = chip.lower().replace(" ", "_").replace("-", "_")
    return getattr(settings, f"autodl_gpu_spec_uuid_{key}", None)


def _linux_train_command(task_spec: TaskSpec) -> str:
    export_formats = ",".join(task_spec.export.formats)
    return (
        "python tools/wave_train.py "
        f"--task {task_spec.task_type} "
        f"--model {task_spec.model.name or ''} "
        "--data /workspace/dataset "
        "--output /workspace/artifacts "
        f"--dataset-format {task_spec.dataset.format or ''} "
        f"--epochs {task_spec.train.epochs} "
        f"--batch {task_spec.train.batch} "
        f"--imgsz {task_spec.train.imgsz} "
        f"--optimizer {task_spec.train.optimizer} "
        f"--lr {task_spec.train.lr} "
        f"--workers {task_spec.train.workers} "
        f"--seed {task_spec.train.seed} "
        f"--export {export_formats}"
    )


def _job_display_name(task_spec: TaskSpec) -> str:
    model = task_spec.model.name or task_spec.task_type
    version = task_spec.dataset.version_id or "latest"
    return f"wave-{model}-{task_spec.task_type}-{version}".replace(" ", "-")


def _obs_uri(bucket: str | None, task_spec: TaskSpec) -> str:
    if not bucket:
        return "<missing>"
    version = task_spec.dataset.version_id or "latest"
    return f"obs://{bucket}/wave/{task_spec.dataset.id}/{version}/"


def _csv(value: str | None) -> list[str]:
    if not value:
        return []
    return [item.strip() for item in value.split(",") if item.strip()]


def _present(value: str | None) -> bool:
    return bool(value and value.strip())


def _redacted_presence(value: str | None) -> str:
    return "<set>" if _present(value) else "<missing>"

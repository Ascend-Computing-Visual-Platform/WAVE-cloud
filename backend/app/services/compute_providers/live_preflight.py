from __future__ import annotations

import shlex
from typing import Any

from app.config import Settings, get_settings
from app.schemas.task_spec import TaskSpec
from app.services.compute_market import ComputeSku

ComputeMarketProvider = str


def compute_provider_status(
    settings: Settings | None = None,
    *,
    autodl_chip: str = "RTX 4090",
) -> dict[str, Any]:
    s = settings or get_settings()
    mode = _mode(s)
    providers = {
        "autodl": _autodl_status(s, autodl_chip),
        "huawei_cloud": _provider_status(
            label="Huawei Cloud ModelArts",
            required=_huawei_required(),
            values={
                "HW_AK": s.hw_ak,
                "HW_SK": s.hw_sk,
                "HUAWEI_OBS_DATA_BUCKET": s.huawei_obs_data_bucket,
                "HUAWEI_OBS_ARTIFACT_BUCKET": s.huawei_obs_artifact_bucket,
                "MODELARTS_PROJECT_ID": s.modelarts_project_id,
                "MODELARTS_ENDPOINT": s.modelarts_endpoint,
                "MODELARTS_RUNTIME": s.huawei_swr_image
                or (s.modelarts_engine_id if s.huawei_obs_code_uri else None),
                "MODELARTS_FLAVOR_ID_OR_MAP": s.modelarts_flavor_id
                or s.modelarts_flavor_map,
            },
            docs_url="https://support.huaweicloud.com/intl/en-us/api-modelarts/CreateTrainingJob.html",
            next_steps=[
                "Configure IAM credentials",
                "Prepare OBS data and artifact buckets",
                "Configure an SWR image, or a preset engine with an OBS code directory",
            ],
        ),
        "aliyun_cloud": _provider_status(
            label="Alibaba Cloud PAI-DLC",
            required=_aliyun_required(),
            values={
                "ALIYUN_ACCESS_KEY_ID": s.aliyun_access_key_id,
                "ALIYUN_ACCESS_KEY_SECRET": s.aliyun_access_key_secret,
                "ALIYUN_REGION": s.aliyun_region,
                "ALIYUN_PAI_WORKSPACE_ID": s.aliyun_pai_workspace_id,
                "ALIYUN_PAI_ECS_SPEC": s.aliyun_pai_ecs_spec,
                "ALIYUN_OSS_DATA_URI": s.aliyun_oss_data_uri,
                "ALIYUN_ACR_IMAGE": s.aliyun_acr_image,
            },
            docs_url="https://help.aliyun.com/en/pai/developer-reference/api-pai-dlc-2020-12-03-createjob",
            next_steps=[
                "Create a PAI workspace and resource quota",
                "Configure an OSS dataset URI",
                "Configure an ACR image and RAM policy",
            ],
        ),
    }
    provider_enabled = {
        "autodl": bool(
            s.autodl_enable_real_create and s.autodl_project_training_enabled
        ),
        "huawei_cloud": bool(s.modelarts_project_training_enabled),
        "aliyun_cloud": bool(s.aliyun_project_training_enabled),
    }
    for name, status in providers.items():
        status["execution_enabled"] = provider_enabled[name]
        status["ready_for_training"] = bool(
            mode == "live" and status["configured"] and provider_enabled[name]
        )
    return {
        "mode": mode,
        "live_execution_enabled": mode == "live",
        "autodl_real_create_enabled": s.autodl_enable_real_create,
        "autodl_project_training_enabled": s.autodl_project_training_enabled,
        "modelarts_project_training_enabled": s.modelarts_project_training_enabled,
        "aliyun_project_training_enabled": s.aliyun_project_training_enabled,
        "job_sync": {
            "strategy": "embedded" if s.wave_job_sync_embedded else "external",
            "embedded_enabled": s.wave_job_sync_embedded,
            "external_worker_required": mode == "live" and not s.wave_job_sync_embedded,
        },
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
    readiness = _task_provider_readiness(provider, task_spec, s, sku)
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
    provider: ComputeMarketProvider,
    settings: Settings | None = None,
    sku: ComputeSku | None = None,
) -> list[str]:
    if provider == "autodl" and sku is not None:
        status = _autodl_status(settings or get_settings(), sku.chip)
        return list(status["missing"])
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
    return _autodl_required_for_chip("RTX 4090")


def _autodl_required_for_chip(chip: str) -> list[str]:
    return [
        "AUTODL_TOKEN",
        "AUTODL_IMAGE_UUID",
        _autodl_gpu_spec_env(chip),
    ]


def _aliyun_required() -> list[str]:
    return [
        "ALIYUN_ACCESS_KEY_ID",
        "ALIYUN_ACCESS_KEY_SECRET",
        "ALIYUN_REGION",
        "ALIYUN_PAI_WORKSPACE_ID",
        "ALIYUN_PAI_ECS_SPEC",
        "ALIYUN_OSS_DATA_URI",
        "ALIYUN_OSS_ARTIFACT_URI",
        "ALIYUN_ACR_IMAGE",
    ]


def _huawei_required() -> list[str]:
    return [
        "HW_AK",
        "HW_SK",
        "HUAWEI_OBS_DATA_BUCKET",
        "HUAWEI_OBS_ARTIFACT_BUCKET",
        "MODELARTS_PROJECT_ID",
        "MODELARTS_ENDPOINT",
        "MODELARTS_RUNTIME",
        "MODELARTS_FLAVOR_ID_OR_MAP",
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


def autodl_create_payload(
    sku: ComputeSku, task_spec: TaskSpec, settings: Settings | None = None
) -> dict[str, Any]:
    s = settings or get_settings()
    payload = {
        "req_gpu_amount": 1,
        "expand_system_disk_by_gb": max(0, sku.system_disk_gb - 30),
        "gpu_spec_uuid": _autodl_gpu_spec_uuid(sku.chip, s) or "<missing>",
        "image_uuid": _autodl_image_uuid(task_spec, s) or "<missing>",
        "cuda_v_from": 118,
        "instance_name": _job_display_name(task_spec),
        "start_command": (
            "mkdir -p /root/wave-runs"
            if s.autodl_project_training_enabled
            else _linux_train_command(
                task_spec,
                smoke_training=s.autodl_smoke_training,
            )
        ),
    }
    data_centers = _csv(s.autodl_default_data_centers)
    if data_centers:
        payload["data_center_list"] = data_centers
    return payload


def _autodl_preview(
    sku: ComputeSku, task_spec: TaskSpec, settings: Settings
) -> dict[str, Any]:
    return {
        "method": "POST",
        "url": f"{settings.autodl_api_base.rstrip('/')}/api/v1/dev/instance/pro/create",
        "headers": {"Authorization": "***"},
        "body": autodl_create_payload(sku, task_spec, settings),
        "follow_up": [
            "GET /api/v1/dev/instance/pro/status 轮询实例状态",
            "GET /api/v1/dev/instance/pro/snapshot 读取 SSH/Jupyter 等连接信息",
            "POST /api/v1/dev/instance/pro/power_off 训练结束后关机",
            "POST /api/v1/dev/instance/pro/release 确认产物回写后释放实例",
        ],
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
            "flavor_id": _redacted_presence(
                settings.modelarts_flavor_id or settings.modelarts_flavor_map
            ),
            "runtime": settings.huawei_swr_image
            or settings.modelarts_engine_id
            or "<missing>",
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
        "action": "pai-dlc.job.create",
        "endpoint": settings.aliyun_pai_endpoint
        or f"pai-dlc.{settings.aliyun_region}.aliyuncs.com",
        "workspace_id": _redacted_presence(settings.aliyun_pai_workspace_id),
        "resource_id": _redacted_presence(settings.aliyun_pai_resource_id),
        "body": {
            "chip": sku.chip,
            "gpu_memory_gb": sku.gpu_memory_gb,
            "cpu_cores": runtime_plan.get("cpu_cores"),
            "memory_gb": runtime_plan.get("memory_gb"),
            "ecs_spec": _redacted_presence(settings.aliyun_pai_ecs_spec),
            "image": _redacted_presence(settings.aliyun_acr_image),
            "dataset": _redacted_presence(settings.aliyun_oss_data_uri),
            "artifacts": _redacted_presence(settings.aliyun_oss_artifact_uri),
            "command": "python /opt/wave/tools/wave_train.py ...",
        },
    }


def _autodl_gpu_spec_uuid(chip: str, settings: Settings) -> str | None:
    key = chip.lower().replace(" ", "_").replace("-", "_")
    return getattr(settings, f"autodl_gpu_spec_uuid_{key}", None)


def _autodl_gpu_spec_env(chip: str) -> str:
    key = chip.upper().replace(" ", "_").replace("-", "_")
    return f"AUTODL_GPU_SPEC_UUID_{key}"


def _autodl_image_uuid(task_spec: TaskSpec, settings: Settings) -> str | None:
    return task_spec.compute.image_id or settings.autodl_image_uuid


def _task_provider_readiness(
    provider: ComputeMarketProvider,
    task_spec: TaskSpec,
    settings: Settings,
    sku: ComputeSku | None = None,
) -> dict[str, Any]:
    status = (
        _autodl_status(settings, sku.chip)
        if provider == "autodl" and sku is not None
        else compute_provider_status(settings)["providers"][provider]
    )
    if provider != "autodl" or task_spec.compute.image_id is None:
        return status
    missing = [item for item in status["missing"] if item != "AUTODL_IMAGE_UUID"]
    configured_keys = list(status["configured_keys"])
    if "AUTODL_IMAGE_UUID" not in configured_keys:
        configured_keys.append("TASK_SPEC_COMPUTE_IMAGE_ID")
    return {
        **status,
        "configured": not missing,
        "configured_keys": configured_keys,
        "missing": missing,
    }


def _autodl_status(settings: Settings, chip: str) -> dict[str, Any]:
    return _provider_status(
        label="AutoDL",
        required=_autodl_required_for_chip(chip),
        values={
            "AUTODL_TOKEN": settings.autodl_token,
            "AUTODL_IMAGE_UUID": settings.autodl_image_uuid,
            _autodl_gpu_spec_env(chip): _autodl_gpu_spec_uuid(chip, settings),
        },
        docs_url="https://www.autodl.com/docs/instance_pro_api/",
        next_steps=[
            "完成 AutoDL 实名认证",
            "在控制台生成开发者 Token",
            "确定镜像 UUID 和 GPU 规格 UUID",
            "无需预租服务器；SSH 信息由实例创建后的详情接口返回",
        ],
    )


def _linux_train_command(
    task_spec: TaskSpec,
    *,
    smoke_training: bool = False,
) -> str:
    if smoke_training:
        epochs = max(1, min(task_spec.train.epochs, 3))
        batch = _smoke_batch(task_spec.train.batch)
        imgsz = max(64, min(task_spec.train.imgsz, 640))
        workers = max(0, min(task_spec.train.workers, 4))
        command = (
            "set -euo pipefail; "
            "mkdir -p /root/autodl-tmp/wave-runs; "
            "python -m pip install --disable-pip-version-check --quiet 'ultralytics>=8.3,<9'; "
            'python -c "from ultralytics import YOLO; '
            "YOLO('yolo11n.pt').train("
            "data='coco8.yaml', "
            f"epochs={epochs}, batch={batch}, imgsz={imgsz}, workers={workers}, "
            "device=0, project='/root/autodl-tmp/wave-runs', "
            "name='trainstudio-smoke', exist_ok=True)\" "
            "> /root/autodl-tmp/trainstudio-smoke.log 2>&1"
        )
        return f"bash -lc {shlex.quote(command)}"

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


def _smoke_batch(value: int | float | str) -> int:
    if str(value).lower() == "auto":
        return 4
    try:
        return max(1, min(int(float(value)), 16))
    except (TypeError, ValueError):
        return 4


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
    if not value or not value.strip():
        return False
    normalized = value.strip().lower()
    return not (
        normalized.startswith("paste_")
        or normalized.startswith("<")
        or normalized in {"todo", "changeme", "change-me", "replace-me"}
        or "paste" in normalized
        or "your_" in normalized
    )


def _redacted_presence(value: str | None) -> str:
    return "<set>" if _present(value) else "<missing>"

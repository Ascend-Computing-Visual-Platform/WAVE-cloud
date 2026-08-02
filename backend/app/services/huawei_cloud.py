from __future__ import annotations

from app.config import get_settings
from app.services import obs as obs_service
from app.services.huawei_cce import cce_readiness


def _configured(*values: str | None) -> bool:
    return all(bool(v and v.strip()) for v in values)


def integration_status() -> dict:
    """Return non-secret Huawei Cloud integration readiness.

    This is intentionally configuration-only. It helps the team confirm whether
    local, staging, or demo environments are ready without exposing AK/SK or
    other credentials in API responses or logs.
    """

    settings = get_settings()
    obs_ready = obs_service.obs_configured()
    obs_bucket = obs_service.obs_bucket_name() if obs_ready else None
    return {
        "obs": {
            "configured": obs_ready,
            "bucket": obs_bucket,
            "storage": "obs" if obs_ready else "local",
            "required": ["HW_AK", "HW_SK", "OBS_URL"],
        },
        "sts": {
            "configured": False,
            "credential_mode": "sts",
            "policy_scope": "wave/jobs/{job_id}/checkpoints/",
            "ttl_seconds": 900,
            "required": ["HW_AK", "HW_SK", "OBS_URL", "IAM_STS_ADAPTER"],
        },
        "cce": cce_readiness(settings),
        "modelarts": {
            "configured": _configured(
                settings.modelarts_project_id,
                settings.modelarts_endpoint,
            ),
            "adapter": "contract",
            "supported_actions": ["create_training_job", "get_training_job"],
            "project_id_set": bool(settings.modelarts_project_id),
            "endpoint_set": bool(settings.modelarts_endpoint),
            "required": ["MODELARTS_PROJECT_ID", "MODELARTS_ENDPOINT"],
        },
        "swr": {
            "configured": _configured(
                settings.swr_endpoint,
                settings.swr_namespace,
            ),
            "adapter": "metadata",
            "image_uri_template": (
                f"{settings.swr_endpoint}/{settings.swr_namespace}/{{repository}}:{{tag}}"
                if _configured(settings.swr_endpoint, settings.swr_namespace)
                else None
            ),
            "endpoint_set": bool(settings.swr_endpoint),
            "namespace_set": bool(settings.swr_namespace),
            "required": ["SWR_ENDPOINT", "SWR_NAMESPACE"],
        },
        "functiongraph": {
            "configured": _configured(
                settings.functiongraph_endpoint,
                settings.functiongraph_urn,
            ),
            "adapter": "contract",
            "supported_actions": ["invoke_async", "training_event"],
            "endpoint_set": bool(settings.functiongraph_endpoint),
            "urn_set": bool(settings.functiongraph_urn),
            "required": ["FUNCTIONGRAPH_ENDPOINT", "FUNCTIONGRAPH_URN"],
        },
    }


def modelarts_training_contract(payload: dict) -> dict:
    settings = get_settings()
    return {
        "provider": "huawei_modelarts",
        "configured": _configured(
            settings.modelarts_project_id,
            settings.modelarts_endpoint,
        ),
        "endpoint_set": bool(settings.modelarts_endpoint),
        "project_id_set": bool(settings.modelarts_project_id),
        "job_id": payload.get("job_id"),
        "name": payload.get("name") or "wave-training-job",
        "image_uri": payload.get("image_uri"),
        "code_dir": payload.get("code_dir"),
        "boot_file": payload.get("boot_file") or "train.py",
        "obs_output_dir": payload.get("obs_output_dir"),
        "spec_id": payload.get("spec_id"),
        "required": ["MODELARTS_PROJECT_ID", "MODELARTS_ENDPOINT"],
        "next_step": "wire Huawei ModelArts training job SDK or REST client",
    }


def swr_image_metadata(repository: str | None = None, tag: str | None = None) -> dict:
    settings = get_settings()
    configured = _configured(settings.swr_endpoint, settings.swr_namespace)
    repo = (repository or "{repository}").strip() or "{repository}"
    image_tag = (tag or "{tag}").strip() or "{tag}"
    image_uri = (
        f"{settings.swr_endpoint}/{settings.swr_namespace}/{repo}:{image_tag}"
        if configured
        else None
    )
    return {
        "provider": "huawei_swr",
        "configured": configured,
        "endpoint_set": bool(settings.swr_endpoint),
        "namespace_set": bool(settings.swr_namespace),
        "namespace": settings.swr_namespace if configured else None,
        "repository": repo,
        "tag": image_tag,
        "image_uri": image_uri,
        "required": ["SWR_ENDPOINT", "SWR_NAMESPACE"],
    }


def functiongraph_trigger_contract(payload: dict) -> dict:
    settings = get_settings()
    return {
        "provider": "huawei_functiongraph",
        "configured": _configured(
            settings.functiongraph_endpoint,
            settings.functiongraph_urn,
        ),
        "endpoint_set": bool(settings.functiongraph_endpoint),
        "urn_set": bool(settings.functiongraph_urn),
        "urn": settings.functiongraph_urn if settings.functiongraph_urn else None,
        "event_type": payload.get("event_type") or "training_event",
        "job_id": payload.get("job_id"),
        "payload_keys": sorted((payload.get("payload") or {}).keys()),
        "required": ["FUNCTIONGRAPH_ENDPOINT", "FUNCTIONGRAPH_URN"],
        "next_step": "wire Huawei FunctionGraph async invocation client",
    }

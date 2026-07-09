from __future__ import annotations

from app.config import get_settings
from app.services import obs as obs_service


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
        "modelarts": {
            "configured": _configured(
                settings.modelarts_project_id,
                settings.modelarts_endpoint,
            ),
            "project_id_set": bool(settings.modelarts_project_id),
            "endpoint_set": bool(settings.modelarts_endpoint),
            "required": ["MODELARTS_PROJECT_ID", "MODELARTS_ENDPOINT"],
        },
        "swr": {
            "configured": _configured(
                settings.swr_endpoint,
                settings.swr_namespace,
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
            "endpoint_set": bool(settings.functiongraph_endpoint),
            "urn_set": bool(settings.functiongraph_urn),
            "required": ["FUNCTIONGRAPH_ENDPOINT", "FUNCTIONGRAPH_URN"],
        },
    }

"""Huawei ModelArts adapter — 真实训练任务创建、状态查询和停止。

Auth: AK/SK 签名遵循华为云 Signature V4（兼容 AWS SigV4 语义）。
当 WAVE_COMPUTE_PROVIDER_MODE=live 且完整配置时，真实调用 ModelArts API；
否则返回明确的状态信息，前端据此展示“模拟/演示”提示。
"""

from __future__ import annotations

import hashlib
import hmac
import json
import shlex
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any, NamedTuple
from urllib.parse import parse_qsl, quote, urlparse

import httpx

from app.config import Settings, get_settings
from app.schemas.task_spec import TaskSpec


# ---------------------------------------------------------------------------
# ECS metadata credential resolver (Task 2: 委托凭证)
# ---------------------------------------------------------------------------

_METADATA_BASE = "http://169.254.169.254"


class ResolvedCredentials(NamedTuple):
    ak: str
    sk: str
    source: str  # "env" | "ecs_metadata"


@lru_cache(maxsize=1)
def _cached_metadata_json(url: str, timeout: float = 1.0) -> dict | None:
    try:
        resp = httpx.get(url, timeout=timeout)
        resp.raise_for_status()
        return resp.json()
    except Exception:
        return None


def resolve_credentials(settings: Settings | None = None) -> ResolvedCredentials | None:
    """解析 AK/SK，优先级: env > ECS metadata (169.254.169.254)。"""
    s = settings or get_settings()

    ak = (s.hw_ak or "").strip()
    sk = (s.hw_sk or "").strip()
    if ak and sk:
        return ResolvedCredentials(ak=ak, sk=sk, source="env")

    try:
        meta = _cached_metadata_json(
            f"{_METADATA_BASE}/openstack/latest/securitykey", timeout=1.0
        )
        if meta:
            cred = meta.get("credential", {})
            ak = (cred.get("access") or "").strip()
            sk = (cred.get("secret") or "").strip()
            if ak and sk:
                return ResolvedCredentials(ak=ak, sk=sk, source="ecs_metadata")
    except Exception:
        pass

    return None


def resolve_project_id(settings: Settings | None = None) -> str | None:
    """解析 project_id，优先级: env > ECS metadata。"""
    s = settings or get_settings()
    pid = (s.modelarts_project_id or "").strip()
    if pid:
        return pid
    try:
        meta = _cached_metadata_json(
            f"{_METADATA_BASE}/openstack/latest/meta_data.json", timeout=1.0
        )
        if meta:
            pid = (meta.get("project_id") or "").strip()
            if pid:
                return pid
    except Exception:
        pass
    return None


class ModelArtsError(RuntimeError):
    """ModelArts API 调用错误，保留原始 Provider 错误信息。"""

    pass


def _hmac_sha256(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def _sha256_hex(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def _sign_request(
    method: str,
    url: str,
    *,
    body: str,
    ak: str,
    sk: str,
    region: str = "cn-north-4",
    service: str = "modelarts",
) -> dict[str, str]:
    """Create Huawei Cloud SDK-HMAC-SHA256 headers.

    Huawei's AK/SK API signature is not AWS SigV4; the authorization value
    contains Access=<AK> and signs the canonical request hash directly.
    region and service remain accepted for adapter compatibility.
    """
    _ = region, service
    parsed = urlparse(url)
    host = parsed.netloc
    canonical_uri = parsed.path or "/"
    if not canonical_uri.endswith("/"):
        canonical_uri += "/"
    query_items = sorted(parse_qsl(parsed.query, keep_blank_values=True))
    canonical_query = "&".join(
        f"{quote(key, safe='-_.~')}={quote(value, safe='-_.~')}"
        for key, value in query_items
    )

    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    content_type = "application/json"
    payload_hash = _sha256_hex(body)
    canonical_headers = (
        f"content-type:{content_type}\n" f"host:{host}\n" f"x-sdk-date:{timestamp}\n"
    )
    signed_headers = "content-type;host;x-sdk-date"
    canonical_request = (
        f"{method.upper()}\n"
        f"{canonical_uri}\n"
        f"{canonical_query}\n"
        f"{canonical_headers}\n"
        f"{signed_headers}\n"
        f"{payload_hash}"
    )
    algorithm = "SDK-HMAC-SHA256"
    string_to_sign = f"{algorithm}\n{timestamp}\n{_sha256_hex(canonical_request)}"
    signature = hmac.new(
        sk.encode("utf-8"), string_to_sign.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    authorization = (
        f"{algorithm} Access={ak}, SignedHeaders={signed_headers}, "
        f"Signature={signature}"
    )

    return {
        "Authorization": authorization,
        "Content-Type": content_type,
        "X-Sdk-Date": timestamp,
        "Host": host,
    }


class HuaweiModelArtsClient:
    """ModelArts 训练作业 REST client。

    封装 create / status / stop 三个核心操作。
    凭证只在 Settings 中读取，不在日志或 payload 中展开。
    """

    def __init__(
        self,
        settings: Settings | None = None,
        *,
        client: httpx.Client | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self._client = client

    # ------------------------------------------------------------------
    # 配置检查
    # ------------------------------------------------------------------

    @property
    def configured(self) -> bool:
        """返回 True 当且仅当所有必需配置都存在（含 ECS metadata 回退）。"""
        creds = resolve_credentials(self.settings)
        pid = resolve_project_id(self.settings)
        ep = (self.settings.modelarts_endpoint or "").strip()
        return bool(creds and pid and ep)

    @property
    def project_id(self) -> str:
        return (self.settings.modelarts_project_id or "").strip()

    @property
    def endpoint(self) -> str:
        return (self.settings.modelarts_endpoint or "").strip().rstrip("/")

    # ------------------------------------------------------------------
    # 核心 API
    # ------------------------------------------------------------------

    def create_training_job(self, payload: dict[str, Any]) -> dict[str, Any]:
        """创建 ModelArts 训练作业。

        POST https://{endpoint}/v2/{project_id}/training-jobs
        """
        if not self.configured:
            raise ModelArtsError(
                "ModelArts not configured: missing AK/SK, project_id, or endpoint. "
                "Set HW_AK, HW_SK, MODELARTS_PROJECT_ID, MODELARTS_ENDPOINT."
            )
        url = f"{self.endpoint}/v2/{self.project_id}/training-jobs"
        return self._request("POST", url, json=payload)

    def get_training_job(
        self, job_id: str, *, version_id: str | None = None
    ) -> dict[str, Any]:
        """查询训练作业状态。

        GET https://{endpoint}/v2/{project_id}/training-jobs/{job_id}
        可带 ?version_id=xxx 查询特定版本。
        """
        if not self.configured:
            raise ModelArtsError("ModelArts not configured.")
        v = f"/versions/{version_id}" if version_id else ""
        url = f"{self.endpoint}/v2/{self.project_id}/training-jobs/{job_id}{v}"
        return self._request("GET", url, json={})

    def stop_training_job(self, job_id: str) -> dict[str, Any]:
        """停止训练作业。

        POST https://{endpoint}/v2/{project_id}/training-jobs/{job_id}/actions
        body: {"action_type": "terminate"}
        """
        if not self.configured:
            raise ModelArtsError("ModelArts not configured.")
        url = f"{self.endpoint}/v2/{self.project_id}/training-jobs/{job_id}/actions"
        return self._request("POST", url, json={"action_type": "terminate"})

    def get_training_job_logs(
        self, job_id: str, *, task_id: str = "worker-0"
    ) -> dict[str, Any]:
        """读取单节点训练任务的日志预览。"""
        if not self.configured:
            raise ModelArtsError("ModelArts not configured.")
        url = (
            f"{self.endpoint}/v2/{self.project_id}/training-jobs/{job_id}"
            f"/tasks/{task_id}/logs/preview"
        )
        return self._request("GET", url, json={})

    def get_training_job_log_url(
        self, job_id: str, *, task_id: str = "worker-0"
    ) -> dict[str, Any]:
        """获取 ModelArts 生成的日志 OBS 下载地址。"""
        if not self.configured:
            raise ModelArtsError("ModelArts not configured.")
        url = (
            f"{self.endpoint}/v2/{self.project_id}/training-jobs/{job_id}"
            f"/tasks/{task_id}/logs/url"
        )
        return self._request("GET", url, json={})

    # ------------------------------------------------------------------
    # HTTP 层
    # ------------------------------------------------------------------

    def _request(
        self,
        method: str,
        url: str,
        *,
        json: dict[str, Any],
    ) -> dict[str, Any]:
        creds = resolve_credentials(self.settings)
        if not creds:
            raise ModelArtsError(
                "HW_AK and HW_SK are required for ModelArts API calls "
                "(set env vars or run on Huawei ECS with agency/委托)"
            )

        pid = resolve_project_id(self.settings) or self.project_id
        endpoint = f"{self.settings.modelarts_endpoint or ''}".strip().rstrip("/")
        if not pid or not endpoint:
            raise ModelArtsError(
                "MODELARTS_PROJECT_ID and MODELARTS_ENDPOINT are required"
            )

        body = _json_dumps(json)
        region = self.settings.hw_region or "cn-north-4"
        headers = _sign_request(
            method, url, body=body, ak=creds.ak, sk=creds.sk, region=region
        )

        client = self._client or httpx.Client(timeout=60.0)
        close_client = self._client is None
        try:
            response = client.request(method, url, headers=headers, content=body)
            response.raise_for_status()
            data = response.json()
        except httpx.HTTPStatusError as exc:
            try:
                detail = exc.response.json()
            except ValueError:
                detail = exc.response.text[:2000]
            raise ModelArtsError(
                f"ModelArts request failed ({exc.response.status_code}): {detail}"
            ) from exc
        except httpx.HTTPError as exc:
            raise ModelArtsError(f"ModelArts request failed: {exc}") from exc
        finally:
            if close_client:
                client.close()

        if isinstance(data, dict) and data.get("error_code"):
            raise ModelArtsError(
                f"ModelArts error [{data.get('error_code')}]: {data.get('error_msg', 'unknown')}"
            )
        return data


# ---------------------------------------------------------------------------
# TaskSpec → ModelArts payload 转换
# ---------------------------------------------------------------------------


def _normalize_flavor_key(value: str) -> str:
    return "".join(ch for ch in value.lower() if ch.isalnum())


def resolve_modelarts_flavor_id(
    gpu_type: str | None, settings: Settings | None = None
) -> str:
    """Resolve an account-specific ModelArts flavor_id without guessing a GPU equivalent."""
    s = settings or get_settings()
    requested = (gpu_type or "").strip()
    raw_map = (s.modelarts_flavor_map or "").strip()
    if raw_map:
        try:
            flavor_map = json.loads(raw_map)
        except json.JSONDecodeError as exc:
            raise ModelArtsError("MODELARTS_FLAVOR_MAP must be valid JSON") from exc
        if not isinstance(flavor_map, dict):
            raise ModelArtsError("MODELARTS_FLAVOR_MAP must be a JSON object")
        normalized_requested = _normalize_flavor_key(requested)
        for key, value in flavor_map.items():
            if (
                _normalize_flavor_key(str(key)) == normalized_requested
                and str(value).strip()
            ):
                return str(value).strip()

    configured = (s.modelarts_flavor_id or "").strip()
    if configured:
        return configured

    raise ModelArtsError(
        "No ModelArts flavor_id is configured for "
        f"{requested or 'the selected GPU'}. Set MODELARTS_FLAVOR_ID or "
        "MODELARTS_FLAVOR_MAP using the flavor_id returned by ModelArts."
    )


def build_modelarts_payload(
    task_spec: TaskSpec,
    *,
    job_name: str,
    settings: Settings | None = None,
    data_obs_url: str | None = None,
    output_obs_url: str | None = None,
    boot_file_override: str | None = None,
) -> dict[str, Any]:
    """Convert a WAVE TaskSpec to the current ModelArts CreateTrainingJob shape."""
    s = settings or get_settings()
    live = s.wave_compute_provider_mode.lower() == "live"
    gpu_type = task_spec.compute.gpu_type or "RTX 4090"
    try:
        flavor_id = resolve_modelarts_flavor_id(gpu_type, s)
    except ModelArtsError:
        if live:
            raise
        flavor_id = "<missing:MODELARTS_FLAVOR_ID_OR_MAP>"

    data_bucket = (s.huawei_obs_data_bucket or "").strip()
    artifact_bucket = (s.huawei_obs_artifact_bucket or data_bucket).strip()
    swr_image = (s.huawei_swr_image or "").strip()
    version = task_spec.dataset.version_id or "latest"
    default_obs_data_url = (
        f"obs://{data_bucket}/wave/{task_spec.dataset.id}/{version}/"
        if data_bucket
        else ""
    )
    obs_data_url = (data_obs_url or default_obs_data_url).strip()
    safe_job_name = job_name.replace(" ", "-")[:64]
    default_obs_output_url = (
        f"obs://{artifact_bucket}/wave/jobs/{safe_job_name}/output/"
        if artifact_bucket
        else ""
    )
    obs_output_url = (output_obs_url or default_obs_output_url).strip()
    selected_model = task_spec.model.checkpoint or task_spec.model.name or ""
    train_cmd = (
        "python tools/wave_train.py "
        f"--task {task_spec.task_type} "
        f"--model {shlex.quote(selected_model)} "
        "--data /home/ma-user/modelarts/inputs/data/ "
        "--output /home/ma-user/modelarts/outputs/ "
        f"--dataset-format {task_spec.dataset.format or 'yolo'} "
        f"--epochs {task_spec.train.epochs} "
        f"--batch {task_spec.train.batch} "
        f"--imgsz {task_spec.train.imgsz} "
        f"--optimizer {task_spec.train.optimizer} "
        f"--lr {task_spec.train.lr} "
        f"--workers {task_spec.train.workers} "
        f"--seed {task_spec.train.seed} "
        f"--export {','.join(task_spec.export.formats)}"
    )
    algorithm: dict[str, Any] = {
        "command": train_cmd,
        "parameters": [
            {"name": "task", "value": task_spec.task_type},
            {"name": "model", "value": selected_model},
            {"name": "epochs", "value": str(task_spec.train.epochs)},
            {"name": "batch", "value": str(task_spec.train.batch)},
            {"name": "imgsz", "value": str(task_spec.train.imgsz)},
            {"name": "dataset_format", "value": task_spec.dataset.format or "yolo"},
            {"name": "optimizer", "value": task_spec.train.optimizer},
            {"name": "lr", "value": str(task_spec.train.lr)},
            {"name": "workers", "value": str(task_spec.train.workers)},
            {"name": "seed", "value": str(task_spec.train.seed)},
            {"name": "export", "value": ",".join(task_spec.export.formats)},
        ],
        "inputs": (
            [
                {
                    "name": "data_url",
                    "remote": {"obs": {"obs_url": obs_data_url}},
                }
            ]
            if obs_data_url
            else []
        ),
        "outputs": (
            [
                {
                    "name": "train_url",
                    "remote": {"obs": {"obs_url": obs_output_url}},
                }
            ]
            if obs_output_url
            else []
        ),
    }
    if swr_image:
        algorithm["engine"] = {"image_url": swr_image}
    elif s.modelarts_engine_id:
        algorithm["engine"] = {"engine_id": s.modelarts_engine_id.strip()}
    if s.huawei_obs_code_uri and (boot_file_override or not swr_image):
        code_uri = s.huawei_obs_code_uri.strip().rstrip("/")
        algorithm["code_dir"] = f"{code_uri}/"
        algorithm["local_code_dir"] = "/home/ma-user/modelarts/user-job-dir"
        boot_file = (
            boot_file_override or s.modelarts_boot_file or "modelarts_smoke_train.py"
        ).strip()
        algorithm["boot_file"] = f"{code_uri}/{boot_file}"
        code_folder = code_uri.rsplit("/", 1)[-1]
        algorithm["command"] = f"python ${{MA_JOB_DIR}}/{code_folder}/{boot_file}"

    resource: dict[str, Any] = {"flavor_id": flavor_id, "node_count": 1}
    if s.huawei_modelarts_pool_id:
        resource["pool_id"] = s.huawei_modelarts_pool_id.strip()
    metadata: dict[str, Any] = {
        "name": job_name.replace(" ", "-")[:64],
        "description": f"WAVE {task_spec.task_type} training - {task_spec.model.name or 'model'}",
    }
    if s.huawei_modelarts_workspace_id:
        metadata["workspace_id"] = s.huawei_modelarts_workspace_id.strip()

    payload: dict[str, Any] = {
        "kind": "job",
        "metadata": metadata,
        "algorithm": algorithm,
        "spec": {"resource": resource},
    }
    return payload


_MODELARTS_STATUS_MAP: dict[str, str] = {
    "Creating": "queued",
    "Pending": "queued",
    "Running": "running",
    "Completed": "succeeded",
    "Failed": "failed",
    "Stopping": "running",
    "Stopped": "stopped",
    "Abnormal": "failed",
    "Succeeded": "succeeded",
    "Terminating": "stopped",
    "Terminated": "stopped",
    "CreateFailed": "failed",
    "TerminatedFailed": "failed",
    "Lost": "failed",
}


def map_modelarts_status(raw: str | None) -> str:
    """将 ModelArts 返回的状态映射为 WAVE job status。"""
    if not raw:
        return "queued"
    for prefix, mapped in _MODELARTS_STATUS_MAP.items():
        if raw.lower().startswith(prefix.lower()):
            return mapped
    return "queued"


def modelarts_job_id(response: dict[str, Any]) -> str:
    metadata = response.get("metadata")
    if isinstance(metadata, dict) and metadata.get("id"):
        return str(metadata["id"])
    return str(response.get("job_id") or response.get("id") or "")


def modelarts_status_phase(response: dict[str, Any]) -> str:
    status = response.get("status")
    if isinstance(status, dict):
        return str(
            status.get("phase")
            or status.get("secondary_phase")
            or status.get("state")
            or "unknown"
        )
    return str(status or response.get("phase") or "unknown")


def modelarts_task_id(response: dict[str, Any]) -> str:
    status = response.get("status")
    tasks = status.get("tasks") if isinstance(status, dict) else None
    if isinstance(tasks, list) and tasks and isinstance(tasks[0], dict):
        return str(tasks[0].get("task_id") or tasks[0].get("id") or "worker-0")
    return "worker-0"


def modelarts_accelerator(response: dict[str, Any]) -> str | None:
    spec = response.get("spec")
    if isinstance(spec, dict):
        resource = spec.get("resource")
        if isinstance(resource, dict) and resource.get("flavor_id"):
            return str(resource["flavor_id"])
    return None


def _json_dumps(obj: dict[str, Any]) -> str:
    return json.dumps(obj, ensure_ascii=False, default=str)

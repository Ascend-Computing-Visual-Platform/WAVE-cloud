"""Huawei ModelArts adapter — 真实训练任务创建、状态查询和停止。

Auth: AK/SK 签名遵循华为云 Signature V4（兼容 AWS SigV4 语义）。
当 WAVE_COMPUTE_PROVIDER_MODE=live 且完整配置时，真实调用 ModelArts API；
否则返回明确的状态信息，前端据此展示“模拟/演示”提示。
"""

from __future__ import annotations

import hashlib
import hmac
import json
from datetime import datetime, timezone
from functools import lru_cache
from typing import Any, NamedTuple
from urllib.parse import urlparse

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
    """Huawei Cloud AK/SK Signature V4.

    参考: https://support.huaweicloud.com/api-modelarts/modelarts_03_0004.html

    注意: 此为最小实现；生产环境建议使用 huaweicloud-sdk-core 的 Signer。
    """
    parsed = urlparse(url)
    host = parsed.hostname or ""
    canonical_uri = parsed.path or "/"
    canonical_query = parsed.query or ""

    # 时间戳
    t = datetime.now(timezone.utc)
    timestamp = t.strftime("%Y%m%dT%H%M%SZ")
    datestamp = t.strftime("%Y%m%d")

    # Step 1: CanonicalRequest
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

    # Step 2: StringToSign
    algorithm = "SDK-HMAC-SHA256"
    credential_scope = f"{datestamp}/{region}/{service}/sdk_request"
    string_to_sign = (
        f"{algorithm}\n"
        f"{timestamp}\n"
        f"{credential_scope}\n"
        f"{_sha256_hex(canonical_request)}"
    )

    # Step 3: Signature
    k_date = _hmac_sha256(sk.encode("utf-8"), datestamp)
    k_region = _hmac_sha256(k_date, region)
    k_service = _hmac_sha256(k_region, service)
    k_signing = _hmac_sha256(k_service, "sdk_request")
    signature = hmac.new(
        k_signing, string_to_sign.encode("utf-8"), hashlib.sha256
    ).hexdigest()

    # Step 4: Authorization header
    authorization = (
        f"{algorithm} "
        f"Credential={ak}/{credential_scope}, "
        f"SignedHeaders={signed_headers}, "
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
        body: {"action_type": "stop"}
        """
        if not self.configured:
            raise ModelArtsError("ModelArts not configured.")
        url = f"{self.endpoint}/v2/{self.project_id}/training-jobs/{job_id}/actions"
        return self._request("POST", url, json={"action_type": "stop"})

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


def build_modelarts_payload(
    task_spec: TaskSpec,
    *,
    job_name: str,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """将 WAVE TaskSpec 转换为 ModelArts CreateTrainingJob API payload。

    参数映射:
      - task_spec.task_type → job_type (detect/segment → 训练)
      - task_spec.model.name → 训练镜像中的模型参数
      - task_spec.dataset → OBS 数据路径
      - task_spec.train → 超参数
      - task_spec.compute → 资源规格
    """
    s = settings or get_settings()

    # 资源规格映射
    pool_id = s.huawei_modelarts_pool_id or ""
    workspace_id = s.huawei_modelarts_workspace_id or ""

    # OBS 路径
    data_bucket = s.huawei_obs_data_bucket or ""
    artifact_bucket = s.huawei_obs_artifact_bucket or data_bucket or ""
    swr_image = s.huawei_swr_image or ""

    version = task_spec.dataset.version_id or "latest"
    obs_data_url = (
        f"obs://{data_bucket}/wave/{task_spec.dataset.id}/{version}/"
        if data_bucket
        else ""
    )
    obs_output_url = (
        f"obs://{artifact_bucket}/wave/jobs/{{job_id}}/output/"
        if artifact_bucket
        else ""
    )

    # 训练命令: python tools/wave_train.py ...
    train_cmd = (
        f"python tools/wave_train.py "
        f"--task {task_spec.task_type} "
        f"--model {task_spec.model.name or ''} "
        f"--data /home/ma-user/modelarts/inputs/data/ "
        f"--output /home/ma-user/modelarts/outputs/ "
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

    # 资源规格: 映射 GPU 类型到 ModelArts 规格
    # 参见 https://support.huaweicloud.com/modelarts_faq/modelarts_05_0044.html
    gpu_spec_mapping: dict[str, str] = {
        "RTX 3080": "modelarts.vm.gpu.p4",  # TESLA P4 等效
        "RTX 3090": "modelarts.vm.gpu.v100",  # V100 等效
        "RTX 4080": "modelarts.vm.gpu.t4",  # T4 等效
        "RTX 4090": "modelarts.vm.gpu.v100nv32",  # V100-32G 等效
        "RTX 5090": "modelarts.vm.gpu.a100",  # A100
        # Ascend NPU — 独立芯片类型，不走 NVIDIA spec
        "Ascend 910B": "modelarts.vm.npu.ascend910b",
        "Ascend 910B2": "modelarts.vm.npu.ascend910b2",
        "Ascend 310P": "modelarts.vm.npu.ascend310p",
    }
    gpu_type = task_spec.compute.gpu_type or "RTX 4090"
    spec_id = gpu_spec_mapping.get(gpu_type, "modelarts.vm.gpu.v100")

    # 检测是否为 Ascend 芯片 — 用于设置 accelerator 和 CANN 镜像
    is_ascend = "ascend" in gpu_type.lower() or "npu" in gpu_type.lower()

    # Ascend 场景使用 CANN 镜像而非普通 PyTorch 镜像
    engine_type = "pytorch"
    if is_ascend:
        engine_type = "mindspore"
        if not swr_image:
            swr_image = "swr.cn-north-4.myhuaweicloud.com/wave/yolo-trainer-ascend:v1"

    payload: dict[str, Any] = {
        "job_name": job_name.replace(" ", "-")[:64],
        "job_desc": f"WAVE {task_spec.task_type} training: {task_spec.model.name or 'model'}",
        "job_type": "train",
        "algorithm_type": "general",
        "engine_type": engine_type,
        "train_url": obs_data_url,
        "output_url": obs_output_url,
        "user_command": train_cmd,
        "user_image_url": swr_image if swr_image else "",
        "spec_id": spec_id,
        "pool_id": pool_id,
        "workspace_id": workspace_id,
        "accelerator": "ascend" if is_ascend else "gpu",
        "parameters": [
            {"label": "task", "value": task_spec.task_type},
            {"label": "model", "value": task_spec.model.name or ""},
            {"label": "epochs", "value": str(task_spec.train.epochs)},
            {"label": "batch", "value": str(task_spec.train.batch)},
            {"label": "imgsz", "value": str(task_spec.train.imgsz)},
            {"label": "dataset_format", "value": task_spec.dataset.format or "yolo"},
        ],
    }

    # modelarts 需要至少一个 input / output channel 定义
    if obs_data_url:
        payload["inputs"] = [
            {
                "name": "data",
                "data_url": obs_data_url,
            }
        ]
    if obs_output_url:
        payload["outputs"] = [
            {
                "name": "output",
                "data_url": obs_output_url.replace("{job_id}", "${job_id}"),
            }
        ]

    return payload


# ---------------------------------------------------------------------------
# 状态映射
# ---------------------------------------------------------------------------

_MODELARTS_STATUS_MAP: dict[str, str] = {
    "Creating": "queued",
    "Pending": "queued",
    "Running": "running",
    "Completed": "succeeded",
    "Failed": "failed",
    "Stopping": "running",
    "Stopped": "stopped",
    "Abnormal": "failed",
}


def map_modelarts_status(raw: str | None) -> str:
    """将 ModelArts 返回的状态映射为 WAVE job status。"""
    if not raw:
        return "queued"
    for prefix, mapped in _MODELARTS_STATUS_MAP.items():
        if raw.lower().startswith(prefix.lower()):
            return mapped
    return "queued"


def _json_dumps(obj: dict[str, Any]) -> str:
    return json.dumps(obj, ensure_ascii=False, default=str)

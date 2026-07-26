"""Aliyun PAI (Platform for AI) adapter — 真实训练任务创建、状态查询和停止。

Auth: 阿里云 AK/SK 签名遵循 Alibaba Cloud Signature V1。
当 WAVE_COMPUTE_PROVIDER_MODE=live 且完整配置时，真实调用 PAI DLC API；
否则返回明确的状态信息，前端据此展示"模拟/演示"提示。

PAI DLC API 参考: https://help.aliyun.com/document_detail/pai-dlc.html
"""

from __future__ import annotations

import hashlib
import hmac
import json
from datetime import datetime, timezone
from typing import Any
from urllib.parse import quote, urlparse

import httpx

from app.config import Settings, get_settings
from app.schemas.task_spec import TaskSpec
from app.services.compute_providers.base import ProviderJobInfo


class PAIError(RuntimeError):
    """PAI API 调用错误。"""

    pass


# ---------------------------------------------------------------------------
# 签名工具
# ---------------------------------------------------------------------------


def _percent_encode(s: str) -> str:
    return quote(s, safe="-/_.~")


def _sha1_hmac(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha1).digest()


def _sign_request(
    method: str,
    url: str,
    *,
    body: str = "",
    ak: str,
    sk: str,
    region: str = "cn-shanghai",
) -> dict[str, str]:
    """Alibaba Cloud Signature V1 (HMAC-SHA1).

    参考: https://help.aliyun.com/document_detail/52685.html
    """
    parsed = urlparse(url)
    host = parsed.hostname or ""
    path = parsed.path or "/"
    query = parsed.query or ""

    now_utc = datetime.now(timezone.utc)
    timestamp = now_utc.strftime("%Y-%m-%dT%H:%M:%SZ")

    # 构造 string-to-sign
    content_type = "application/json"
    content_md5 = ""
    if body:
        content_md5 = hashlib.md5(body.encode("utf-8")).hexdigest()

    signature_headers = (
        f"x-acs-signature-method:HMAC-SHA1\n"
        f"x-acs-signature-nonce:{timestamp}\n"
        f"x-acs-signature-version:1.0"
    )
    string_to_sign = (
        f"{method.upper()}\n"
        f"{content_md5}\n"
        f"{content_type}\n"
        f"{timestamp}\n"
        f"{signature_headers}\n"
        f"{path}"
    )
    if query:
        string_to_sign += f"?{query}"

    signature = hmac.new(
        sk.encode("utf-8"), string_to_sign.encode("utf-8"), hashlib.sha1
    ).hexdigest()

    return {
        "Authorization": f"acs {ak}:{signature}",
        "Content-Type": content_type,
        "Date": timestamp,
        "X-Acs-Signature-Method": "HMAC-SHA1",
        "X-Acs-Signature-Nonce": timestamp,
        "X-Acs-Signature-Version": "1.0",
        "Host": host,
        "Content-MD5": content_md5,
    }


# ---------------------------------------------------------------------------
# PAI Client
# ---------------------------------------------------------------------------


class AliyunPAIClient:
    """PAI DLC 训练作业 REST client。
    封装 create / status / stop / logs / artifacts 操作。
    """

    def __init__(self, settings: Settings | None = None) -> None:
        self.settings = settings or get_settings()
        self._base = (
            self.settings.modelarts_endpoint
            or "https://pai-dlc.cn-shanghai.aliyuncs.com"
        ).rstrip("/")

    @property
    def configured(self) -> bool:
        return bool(
            (self.settings.hw_ak or "").strip() and (self.settings.hw_sk or "").strip()
        )

    def create_training_job(self, job_spec: dict) -> dict:
        return self._request(
            "POST",
            "/api/v1/jobs",
            body=job_spec,
        )

    def get_training_job(self, job_id: str) -> dict:
        return self._request(
            "GET",
            f"/api/v1/jobs/{job_id}",
        )

    def stop_training_job(self, job_id: str) -> dict:
        return self._request(
            "DELETE",
            f"/api/v1/jobs/{job_id}",
        )

    def list_jobs(self, status: str | None = None) -> list[dict]:
        params = {}
        if status:
            params["Status"] = status
        result = self._request("GET", "/api/v1/jobs", params=params)
        return result.get("Jobs", [])

    def get_job_logs(self, job_id: str, start_line: int = 0, count: int = 100) -> dict:
        return self._request(
            "GET",
            f"/api/v1/jobs/{job_id}/logs",
            params={"StartLine": str(start_line), "Count": str(count)},
        )

    def list_artifacts(self, job_id: str) -> list[dict]:
        result = self._request("GET", f"/api/v1/jobs/{job_id}/artifacts")
        return result.get("Artifacts", [])

    def _request(
        self,
        method: str,
        path: str,
        *,
        body: dict | None = None,
        params: dict | None = None,
    ) -> dict:
        ak = (self.settings.hw_ak or "").strip()
        sk = (self.settings.hw_sk or "").strip()
        if not ak or not sk:
            raise PAIError("PAI credentials not configured (HW_AK/HW_SK)")

        url = f"{self._base}{path}"
        if params:
            url += "?" + "&".join(
                f"{quote(k)}={quote(str(v))}" for k, v in params.items()
            )

        body_str = json.dumps(body, ensure_ascii=False) if body else ""
        headers = _sign_request(
            method,
            url,
            body=body_str,
            ak=ak,
            sk=sk,
            region=(self.settings.hw_region or "cn-shanghai"),
        )

        client = httpx.Client(timeout=60.0)
        try:
            resp = client.request(
                method,
                url,
                headers=headers,
                content=body_str or None,
            )
            resp.raise_for_status()
            data = resp.json()
        except httpx.HTTPError as exc:
            raise PAIError(f"PAI request failed: {exc}") from exc
        finally:
            client.close()

        # 检查阿里云通用错误
        if (
            isinstance(data, dict)
            and data.get("Code")
            and data.get("Code") != "Success"
        ):
            raise PAIError(data.get("Message") or data.get("Code", "unknown error"))
        return data


# ---------------------------------------------------------------------------
# PAI ComputeProvider adapter
# ---------------------------------------------------------------------------

_PAI_STATUS_MAP: dict[str, str] = {
    "Submitted": "queued",
    "Pending": "queued",
    "Running": "running",
    "Succeeded": "succeeded",
    "Failed": "failed",
    "Stopped": "stopped",
    "Stopping": "running",
}


def map_pai_status(raw: str | None) -> str:
    if not raw:
        return "queued"
    for prefix, mapped in _PAI_STATUS_MAP.items():
        if raw.lower().startswith(prefix.lower()):
            return mapped
    return "queued"


# Alias expected by tests / external callers
map_aliyun_pai_status = map_pai_status


def build_aliyun_pai_payload(
    task_spec: TaskSpec,
    *,
    job_name: str = "",
    max_hours: int | None = None,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """将 WAVE TaskSpec 转换为 PAI DLC CreateTrainingJob payload。"""
    s = settings or get_settings()

    safe_job_name = (job_name or f"wave-{task_spec.task_type}").replace(" ", "-")[:64]
    obs_output_url = f"oss://{s.huawei_obs_artifact_bucket or 'wave-artifacts'}/wave/jobs/{safe_job_name}/output/"

    train_cmd = (
        f"python tools/wave_train.py "
        f"--task {task_spec.task_type} "
        f"--model {task_spec.model.name or ''} "
        f"--data /ml/input/data/ "
        f"--output /ml/output/ "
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

    gpu_spec_mapping: dict[str, str] = {
        "RTX 3080": "ecs.gn6i-c4g1.xlarge",
        "RTX 3090": "ecs.gn6e-c12g1.3xlarge",
        "RTX 4080": "ecs.gn7i-c8g1.2xlarge",
        "RTX 4090": "ecs.gn7i-c16g1.4xlarge",
        "RTX 5090": "ecs.gn8i-c32g1.8xlarge",
        "A100": "ecs.gn8is-c32g1.8xlarge",
    }
    gpu_type = task_spec.compute.gpu_type or "RTX 4090"
    spec_id = s.aliyun_pai_ecs_spec or gpu_spec_mapping.get(
        gpu_type, "ecs.gn7i-c16g1.4xlarge"
    )

    display_name = (
        job_name or f"wave-{task_spec.task_type}-{task_spec.model.name or 'model'}"
    ).replace(" ", "-")[:64]

    payload: dict[str, Any] = {
        "DisplayName": display_name,
        "JobType": "PyTorchJob",
        "JobSpecs": [
            {
                "Type": "Worker",
                "Count": 1,
                "Image": s.huawei_swr_image
                or "registry.cn-shanghai.aliyuncs.com/wave/yolo-trainer:v1",
                "PodCount": 1,
                "EcsSpec": spec_id,
            }
        ],
        "UserCommand": train_cmd,
        "Inputs": [
            {
                "Type": "OSS",
                "Uri": "oss://wave-datasets/datasets/",
            }
        ],
        "Outputs": [
            {
                "Type": "OSS",
                "Uri": obs_output_url,
            }
        ],
    }

    if max_hours:
        payload["JobMaxRunningTimeMinutes"] = int(max_hours * 60)

    return payload


# ---------------------------------------------------------------------------
# 公用的工厂函数 (供 provider_registry 使用)
# ---------------------------------------------------------------------------


def create_pai_client(settings: Settings | None = None) -> AliyunPAIClient:
    return AliyunPAIClient(settings)


def pai_submit(job_spec: dict, *, settings: Settings | None = None) -> ProviderJobInfo:
    """提交 PAI 训练作业并返回统一结构。"""
    client = create_pai_client(settings)

    if not client.configured:
        return ProviderJobInfo(
            remote_job_id="",
            status="queued",
            warnings=["PAI not fully configured — credentials missing"],
        )

    try:
        response = client.create_training_job(job_spec)
        remote_job_id = response.get("JobId", "")
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status="queued",
            accelerator=job_spec.get("JobSpecs", [{}])[0].get("EcsSpec"),
            raw=response,
        )
    except PAIError as exc:
        return ProviderJobInfo(
            remote_job_id="",
            status="failed",
            warnings=[str(exc)],
        )
    except Exception as exc:
        return ProviderJobInfo(
            remote_job_id="",
            status="failed",
            warnings=[f"PAI submit error: {exc}"],
        )


def pai_get_status(
    remote_job_id: str, *, settings: Settings | None = None
) -> ProviderJobInfo:
    client = create_pai_client(settings)

    if not client.configured:
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status="queued",
            warnings=["PAI not configured"],
        )

    try:
        response = client.get_training_job(remote_job_id)
        raw_status = response.get("Status", "unknown")
        mapped = map_pai_status(raw_status)
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status=mapped,
            duration_seconds=float(response.get("Duration", 0)),
            accelerator=response.get("EcsSpec"),
            raw=response,
        )
    except PAIError as exc:
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status="failed",
            warnings=[str(exc)],
        )
    except Exception as exc:
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status="failed",
            warnings=[f"PAI status error: {exc}"],
        )


def pai_stop(
    remote_job_id: str, *, settings: Settings | None = None
) -> ProviderJobInfo:
    client = create_pai_client(settings)

    if not client.configured:
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status="stopped",
            warnings=["PAI not configured"],
        )

    try:
        client.stop_training_job(remote_job_id)
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status="stopped",
        )
    except PAIError as exc:
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status="failed",
            warnings=[str(exc)],
        )
    except Exception as exc:
        return ProviderJobInfo(
            remote_job_id=remote_job_id,
            status="failed",
            warnings=[f"PAI stop error: {exc}"],
        )

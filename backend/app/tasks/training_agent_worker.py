"""Training Agent auto-runner — 自动领取 queued 任务并启动本地训练进程。

Phase 4: 周期的从 DB 拉取 status=queued 的 local 模式 TrainingJob，
调用 tools/wave_train.py 启动训练子进程，并实时上报 metrics/logs/finish。

启动: 在 FastAPI lifespan 中调用 start_training_agent()
停止: 在 lifespan shutdown 中调用 stop_training_agent()

配置 (env):
  JOB_AGENT_SECRET: 训练 Agent 鉴权 token（必填）
  WAVE_TRAINING_AGENT_ENABLED: 设为 "true" 启用 auto-runner (默认 false)
  WAVE_TRAINING_AGENT_POLL_SECONDS: 轮询间隔，默认 10s
  WAVE_TRAINING_AGENT_MAX_CONCURRENT: 最大并发训练数，默认 1
"""

from __future__ import annotations

import json
import os
import shlex
import subprocess
import sys
import threading
from datetime import datetime, timezone
from pathlib import Path

from app.logging import get_logger

logger = get_logger("app.tasks.training_agent_worker")

DEFAULT_POLL_INTERVAL = 10.0
DEFAULT_MAX_CONCURRENT = 1

_REPO_ROOT = Path(__file__).resolve().parent.parent.parent.parent
_WAVE_TRAIN_SCRIPT = _REPO_ROOT / "tools" / "wave_train.py"


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class TrainingAgentWorker:
    """后台训练 Agent worker。

    单线程轮询，每个周期:
    1. 查询 mode=local, status=queued 的 TrainingJob
    2. 调用 /api/jobs/agent/claim 领取任务
    3. 启动 subprocess 运行 tools/wave_train.py
    4. 逐行解析 stdout 中的 JSON metrics 行并 POST 到 /api/jobs/{id}/agent/metrics
    5. 进程结束后调用 /api/jobs/{id}/agent/finish
    """

    def __init__(
        self,
        *,
        poll_seconds: float | None = None,
        max_concurrent: int | None = None,
        api_base: str = "http://127.0.0.1:5000",
    ) -> None:
        self._poll = poll_seconds or DEFAULT_POLL_INTERVAL
        self._max_concurrent = max_concurrent or DEFAULT_MAX_CONCURRENT
        self._api_base = api_base.rstrip("/")
        self._agent_token: str | None = None
        self._thread: threading.Thread | None = None
        self._stop_event = threading.Event()
        self._running_jobs: dict[str, subprocess.Popen] = {}
        self._lock = threading.Lock()

    # ------------------------------------------------------------------
    # 生命周期
    # ------------------------------------------------------------------

    def start(self) -> None:
        self._agent_token = self._resolve_agent_secret()
        if not self._agent_token:
            logger.warning(
                "training_agent_disabled",
                reason="JOB_AGENT_SECRET not configured",
            )
            return

        enabled = os.environ.get("WAVE_TRAINING_AGENT_ENABLED", "").lower()
        if enabled not in ("1", "true", "yes"):
            logger.info(
                "training_agent_disabled",
                reason="WAVE_TRAINING_AGENT_ENABLED not set to true",
            )
            return

        if self._thread is not None and self._thread.is_alive():
            logger.info("training_agent_already_running")
            return

        self._stop_event.clear()
        self._thread = threading.Thread(
            target=self._run_loop, daemon=True, name="training-agent-worker"
        )
        self._thread.start()
        logger.info(
            "training_agent_started",
            poll_seconds=self._poll,
            max_concurrent=self._max_concurrent,
            api_base=self._api_base,
        )

    def stop(self, timeout: float = 15.0) -> None:
        self._stop_event.set()
        # 等待子进程退出
        with self._lock:
            for job_id, proc in list(self._running_jobs.items()):
                try:
                    proc.terminate()
                    proc.wait(timeout=5)
                except Exception:
                    try:
                        proc.kill()
                    except Exception:
                        pass
            self._running_jobs.clear()

        if self._thread is not None:
            self._thread.join(timeout=timeout)
            if self._thread.is_alive():
                logger.warning("training_agent_stop_timeout")
            else:
                logger.info("training_agent_stopped")

    # ------------------------------------------------------------------
    # 主循环
    # ------------------------------------------------------------------

    def _run_loop(self) -> None:
        logger.info("training_agent_loop_enter", poll_seconds=self._poll)
        while not self._stop_event.is_set():
            try:
                self._tick()
            except Exception:
                logger.exception("training_agent_tick_error")
            self._stop_event.wait(self._poll)

    def _tick(self) -> None:
        with self._lock:
            active_count = len(self._running_jobs)
        if active_count >= self._max_concurrent:
            return

        job = self._claim_job()
        if not job:
            return

        job_id = job["id"]
        logger.info("training_agent_claimed", job_id=job_id, job_name=job.get("name"))

        try:
            self._spawn_training(job)
        except Exception:
            logger.exception("training_agent_spawn_error", job_id=job_id)
            self._finish_job(
                job_id, status="failed", error="Failed to spawn training process"
            )

    # ------------------------------------------------------------------
    # HTTP helpers (import-free, uses urllib to avoid circular deps)
    # ------------------------------------------------------------------

    def _resolve_agent_secret(self) -> str | None:
        """从环境变量读取 agent secret；运行时注入兼容。"""
        from app.config import get_settings

        s = get_settings()
        return s.job_agent_secret or None

    def _api_post(self, path: str, body: dict | None = None) -> dict | None:
        import urllib.request

        url = f"{self._api_base}{path}"
        data = json.dumps(body).encode("utf-8") if body else None
        headers = {
            "Content-Type": "application/json",
            "X-Agent-Token": self._agent_token or "",
        }
        req = urllib.request.Request(url, data=data, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                return json.loads(resp.read())
        except Exception as exc:
            logger.warning("training_agent_api_error", path=path, error=str(exc))
            return None

    def _claim_job(self) -> dict | None:
        resp = self._api_post(
            "/api/jobs/agent/claim",
            {"mode": "local", "runner_id": "training-agent-worker"},
        )
        if not resp or not resp.get("ok"):
            return None
        data = resp.get("data", {})
        if not data.get("claimed"):
            return None
        return data.get("job")

    def _send_metrics(self, job_id: str, metrics: dict) -> None:
        self._api_post(f"/api/jobs/{job_id}/agent/metrics", metrics)

    def _send_log(self, job_id: str, line: str) -> None:
        self._api_post(f"/api/jobs/{job_id}/agent/logs", {"line": line})

    def _finish_job(
        self,
        job_id: str,
        *,
        status: str,
        message: str = "",
        error: str = "",
        metrics: dict | None = None,
    ) -> None:
        body: dict = {
            "status": status,
            "runner_id": "training-agent-worker",
        }
        if message:
            body["message"] = message
        if error:
            body["error"] = error
        if metrics:
            body["metrics"] = metrics
        self._api_post(f"/api/jobs/{job_id}/agent/finish", body)
        with self._lock:
            self._running_jobs.pop(job_id, None)

    # ------------------------------------------------------------------
    # 训练进程管理
    # ------------------------------------------------------------------

    def _spawn_training(self, job: dict) -> None:
        job_id = job["id"]
        job_name = job.get("name", "unnamed")

        # 从 config_json 解析训练参数
        config = self._load_config(job)
        dataset_path = config.get("dataset_path") or config.get("data_dir") or ""
        epochs = config.get("epochs", 10)
        batch = config.get("batch", 4)
        imgsz = config.get("imgsz", 320)
        model = config.get("model", "yolo11n.yaml")
        optimizer = config.get("optimizer", "adamw")
        lr = config.get("lr", 0.001)
        workers = config.get("workers", 2)
        task_type = config.get("task", "detect")
        dataset_format = config.get("dataset_format", "yolo")
        export_formats = config.get("export", "")
        seed = config.get("seed", 42)

        # 构建命令行
        args = [
            sys.executable,
            str(_WAVE_TRAIN_SCRIPT),
            "--task",
            str(task_type),
            "--model",
            str(model),
            "--epochs",
            str(epochs),
            "--batch",
            str(batch),
            "--imgsz",
            str(imgsz),
            "--optimizer",
            str(optimizer),
            "--lr",
            str(lr),
            "--workers",
            str(workers),
            "--seed",
            str(seed),
            "--dataset-format",
            str(dataset_format),
            "--name",
            shlex.quote(job_name),
        ]

        if dataset_path:
            args.extend(["--data", str(dataset_path)])
        else:
            # fallback to coco8
            args.extend(["--data", "coco8.yaml"])

        if export_formats:
            args.extend(["--export", str(export_formats)])

        # 压缩参数
        if config.get("distill"):
            args.extend(["--distill", "--teacher", str(config.get("teacher", ""))])
        if config.get("prune_method"):
            args.extend(
                [
                    "--prune",
                    str(config["prune_method"]),
                    "--prune-ratio",
                    str(config.get("prune_ratio", 0.2)),
                ]
            )
        if config.get("quantize_method"):
            args.extend(
                [
                    "--quantize",
                    str(config["quantize_method"]),
                    "--quant-backend",
                    str(config.get("quant_backend", "torch")),
                ]
            )

        logger.info(
            "training_agent_spawning",
            job_id=job_id,
            cmd=" ".join(args[:6]) + " ...",
        )

        self._send_log(job_id, f"[agent] 启动训练: {' '.join(args[:6])} ...")

        proc = subprocess.Popen(
            args,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            start_new_session=True,
        )

        with self._lock:
            self._running_jobs[job_id] = proc

        # 后台线程读取 stdout 并上报
        t = threading.Thread(
            target=self._stream_output,
            args=(job_id, proc),
            daemon=True,
        )
        t.start()

    def _stream_output(self, job_id: str, proc: subprocess.Popen) -> None:
        """逐行读取训练进程 stdout，解析 metrics 并上报。"""
        current_epoch = 0
        all_metrics: list[dict] = []

        try:
            for line in proc.stdout:  # type: ignore[union-attr]
                if self._stop_event.is_set():
                    proc.terminate()
                    break

                line = line.rstrip()
                if not line:
                    continue

                self._send_log(job_id, line)

                # 尝试解析 JSON metrics 行 (格式: {"type":"metrics","epoch":1,"loss":0.5,...})
                parsed = self._try_parse_metrics(line)
                if parsed:
                    all_metrics.append(parsed)
                    self._send_metrics(job_id, parsed)
                    current_epoch = parsed.get("epoch", current_epoch)
        except Exception:
            logger.exception("training_agent_stream_error", job_id=job_id)

        exit_code = proc.wait()
        final_metrics = self._summarize_metrics(all_metrics)

        status = "succeeded" if exit_code == 0 else "failed"
        message = (
            f"训练完成 (epochs={current_epoch})"
            if exit_code == 0
            else f"训练进程退出码={exit_code}"
        )
        error = "" if exit_code == 0 else f"exit_code={exit_code}"

        self._finish_job(
            job_id,
            status=status,
            message=message,
            error=error,
            metrics=final_metrics,
        )
        logger.info(
            "training_agent_job_done",
            job_id=job_id,
            status=status,
            exit_code=exit_code,
        )

    # ------------------------------------------------------------------
    # 辅助方法
    # ------------------------------------------------------------------

    def _load_config(self, job: dict) -> dict:
        raw = job.get("config_json") or job.get("hyperparams")
        if isinstance(raw, dict):
            return raw
        if isinstance(raw, str):
            try:
                return json.loads(raw)
            except (json.JSONDecodeError, TypeError):
                return {}
        return {}

    def _try_parse_metrics(self, line: str) -> dict | None:
        """尝试从日志行中解析 metrics JSON。

        支持的格式:
          {"type":"metrics", "epoch":5, "loss":0.123, "mAP50":0.85, ...}
          {"epoch":3, "metrics": {"loss":0.1}}
        """
        try:
            obj = json.loads(line)
        except (json.JSONDecodeError, TypeError):
            return None
        if not isinstance(obj, dict):
            return None

        # 格式 1: {"type":"metrics", ...}
        if obj.get("type") == "metrics":
            return {k: v for k, v in obj.items() if k != "type"}

        # 格式 2: {"epoch": N, "metrics": {...}}
        if "metrics" in obj and isinstance(obj["metrics"], dict):
            result = dict(obj["metrics"])
            if "epoch" in obj:
                result["epoch"] = obj["epoch"]
            return result

        # 格式 3: 直接包含 loss/mAP 等键
        metric_keys = {"loss", "mAP50", "mAP50-95", "mAP", "precision", "recall", "lr"}
        if any(k in obj for k in metric_keys):
            return obj

        return None

    def _summarize_metrics(self, all_metrics: list[dict]) -> dict:
        if not all_metrics:
            return {"total_metrics_records": 0}

        last = all_metrics[-1]
        summary = {
            "total_metrics_records": len(all_metrics),
            "final_epoch": last.get("epoch", 0),
        }
        for key in ("loss", "mAP50", "mAP50-95", "precision", "recall", "lr"):
            if key in last:
                summary[key] = last[key]
        return summary


# ---------------------------------------------------------------------------
# 全局单例
# ---------------------------------------------------------------------------

_worker: TrainingAgentWorker | None = None


def get_training_agent() -> TrainingAgentWorker:
    global _worker
    if _worker is None:
        _worker = TrainingAgentWorker()
    return _worker


def start_training_agent() -> None:
    worker = get_training_agent()
    worker.start()


def stop_training_agent(timeout: float = 15.0) -> None:
    global _worker
    if _worker is not None:
        _worker.stop(timeout=timeout)
        _worker = None

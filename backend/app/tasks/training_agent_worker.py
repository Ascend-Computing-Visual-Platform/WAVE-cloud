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
import subprocess
import sys
import threading
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from app.logging import get_logger

logger = get_logger("app.tasks.training_agent_worker")

DEFAULT_POLL_INTERVAL = 10.0
DEFAULT_MAX_CONCURRENT = 1
DEFAULT_HEARTBEAT_INTERVAL = 10.0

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
        runner_id: str | None = None,
    ) -> None:
        self._poll = poll_seconds or DEFAULT_POLL_INTERVAL
        self._max_concurrent = max_concurrent or DEFAULT_MAX_CONCURRENT
        self._api_base = api_base.rstrip("/")
        from app.config import get_settings
        from app.services.local_only import is_loopback_url

        if getattr(get_settings(), "wave_local_only", False) and not is_loopback_url(
            self._api_base
        ):
            raise ValueError("WAVE-client Training Agent 仅允许连接本机 API")
        self._runner_id = (
            runner_id
            or os.environ.get("WAVE_TRAINING_AGENT_RUNNER_ID")
            or "local-gpu-training-agent"
        )
        self._agent_token: str | None = None
        self._thread: threading.Thread | None = None
        self._stop_event = threading.Event()
        self._running_jobs: dict[str, subprocess.Popen] = {}
        self._job_output_dirs: dict[str, Path] = {}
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
            {
                "mode": "local",
                "runner_id": self._runner_id,
                "provider": "local_gpu_agent",
            },
        )
        if not resp or not resp.get("ok"):
            return None
        data = resp.get("data", {})
        if not data.get("claimed"):
            return None
        return data.get("job")

    def _send_heartbeat(self) -> None:
        self._api_post(
            "/api/jobs/agent/heartbeat",
            {
                "runner_id": self._runner_id,
                "provider": "local_gpu_agent",
            },
        )

    def _send_metrics(self, job_id: str, metrics: dict) -> None:
        self._api_post(f"/api/jobs/{job_id}/metrics", metrics)

    def _send_log(self, job_id: str, line: str) -> None:
        self._api_post(f"/api/jobs/{job_id}/logs", {"line": line})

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
            "runner_id": self._runner_id,
        }
        if message:
            body["message"] = message
        if error:
            body["error"] = error
        if metrics:
            body["metrics"] = metrics
        self._api_post(f"/api/jobs/{job_id}/finish", body)
        with self._lock:
            self._running_jobs.pop(job_id, None)
            self._job_output_dirs.pop(job_id, None)

    # ------------------------------------------------------------------
    # 训练进程管理
    # ------------------------------------------------------------------

    def _spawn_training(self, job: dict) -> None:
        job_id = job["id"]
        job_name = job.get("name", "unnamed")

        # pipeline 创建的任务把完整规范放在 task_spec 下；旧任务仍兼容顶层参数。
        config = self._load_config(job)
        task_spec_raw = config.get("task_spec")
        task_spec = task_spec_raw if isinstance(task_spec_raw, dict) else config
        train = (
            task_spec.get("train")
            if isinstance(task_spec.get("train"), dict)
            else task_spec
        )
        dataset = (
            task_spec.get("dataset")
            if isinstance(task_spec.get("dataset"), dict)
            else task_spec
        )
        model_spec = (
            task_spec.get("model")
            if isinstance(task_spec.get("model"), dict)
            else task_spec
        )
        export_spec = (
            task_spec.get("export")
            if isinstance(task_spec.get("export"), dict)
            else task_spec
        )
        compression = (
            task_spec.get("compression")
            if isinstance(task_spec.get("compression"), dict)
            else task_spec
        )

        from app.config import get_settings

        output_dir = Path(get_settings().data_dir).resolve() / "trainings" / str(job_id)
        output_dir.mkdir(parents=True, exist_ok=True)
        if isinstance(task_spec_raw, dict):
            dataset_path = self._materialize_platform_dataset(
                job_id, task_spec_raw, output_dir
            )
        else:
            raw_path = dataset.get("local_path") or dataset.get("dataset_path")
            dataset_path = Path(str(raw_path)).resolve() if raw_path else None
            if not dataset_path or not dataset_path.exists():
                raise ValueError("训练任务没有可访问的数据集，已拒绝使用示例数据替代")

        epochs = train.get("epochs", 10)
        batch = train.get("batch", 4)
        imgsz = train.get("imgsz", 320)
        model = (
            model_spec.get("checkpoint")
            or model_spec.get("name")
            or model_spec.get("model")
            or "yolo26"
        )
        optimizer = train.get("optimizer", "adamw")
        lr = train.get("lr", 0.001)
        workers = train.get("workers", 2)
        task_type = task_spec.get("task_type") or task_spec.get("task") or "detect"
        dataset_format = (
            dataset.get("format") or dataset.get("dataset_format") or "yolo"
        )
        export_formats = (
            export_spec.get("formats") or export_spec.get("export") or ["onnx"]
        )
        seed = train.get("seed", 42)

        # 构建命令行
        training_python = Path(
            os.environ.get("WAVE_TRAINING_PYTHON") or sys.executable
        ).resolve()
        if not training_python.is_file():
            raise ValueError(
                f"WAVE_TRAINING_PYTHON 不存在或不是文件: {training_python}"
            )
        args = [
            str(training_python),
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
            str(job_name),
            "--output",
            str(output_dir),
            "--data",
            str(dataset_path),
            "--device",
            os.environ.get("WAVE_TRAINING_DEVICE", "0"),
        ]

        if export_formats:
            export_value = (
                ",".join(str(item) for item in export_formats)
                if isinstance(export_formats, list)
                else str(export_formats)
            )
            args.extend(["--export", export_value])

        # 压缩参数
        distill = compression.get("distill", {})
        prune = compression.get("prune", {})
        quantize = compression.get("quantize", {})
        if isinstance(distill, dict) and distill.get("enabled"):
            args.extend(
                ["--distill", "--teacher", str(distill.get("teacher_model", ""))]
            )
        if isinstance(prune, dict) and prune.get("enabled"):
            args.extend(
                [
                    "--prune",
                    str(prune.get("method", "magnitude")),
                    "--prune-ratio",
                    str(prune.get("ratio", 0.2)),
                ]
            )
        if isinstance(quantize, dict) and quantize.get("enabled"):
            args.extend(
                [
                    "--quantize",
                    str(quantize.get("method", "int8_ptq")),
                    "--quant-backend",
                    str(quantize.get("backend", "torch")),
                ]
            )

        logger.info(
            "training_agent_spawning",
            job_id=job_id,
            cmd=" ".join(args[:6]) + " ...",
        )

        self._send_log(job_id, f"[agent] 启动训练: {' '.join(args[:6])} ...")

        process_env = os.environ.copy()
        process_env.setdefault("PYTHONUTF8", "1")
        proc = subprocess.Popen(
            args,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            start_new_session=True,
            cwd=str(_REPO_ROOT),
            env=process_env,
        )

        with self._lock:
            self._running_jobs[job_id] = proc
            self._job_output_dirs[job_id] = output_dir

        # 后台线程读取 stdout 并上报
        t = threading.Thread(
            target=self._stream_output,
            args=(job_id, proc),
            daemon=True,
        )
        t.start()
        heartbeat_thread = threading.Thread(
            target=self._heartbeat_while_running,
            args=(proc,),
            daemon=True,
        )
        heartbeat_thread.start()

    def _heartbeat_while_running(self, proc: subprocess.Popen) -> None:
        while not self._stop_event.is_set() and proc.poll() is None:
            self._send_heartbeat()
            if self._stop_event.wait(DEFAULT_HEARTBEAT_INTERVAL):
                return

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
        if exit_code == 0:
            try:
                from app.services.training_artifacts import sync_local_training_output

                with self._lock:
                    output_dir = self._job_output_dirs.get(job_id)
                if not output_dir:
                    raise RuntimeError("训练产物目录丢失")
                summary_path = output_dir / "train_summary.json"
                summary = (
                    json.loads(summary_path.read_text(encoding="utf-8"))
                    if summary_path.is_file()
                    else None
                )
                artifact_result = sync_local_training_output(
                    job_id,
                    output_dir,
                    summary=summary if isinstance(summary, dict) else None,
                    final_metrics=final_metrics,
                )
                final_metrics.update(
                    {
                        "output_model_id": artifact_result.get("output_model_id"),
                        "artifact_count": len(artifact_result.get("artifacts") or []),
                    }
                )
            except Exception as exc:
                logger.exception("training_agent_artifact_error", job_id=job_id)
                exit_code = 1
                final_metrics["artifact_error"] = str(exc)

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

    def _materialize_platform_dataset(
        self,
        job_id: str,
        task_spec_raw: dict,
        output_dir: Path,
    ) -> Path:
        """把平台内已完成标注转换成训练进程可直接读取的 YOLO 数据集。"""
        from app.config import get_settings
        from app.database import SessionLocal
        from app.db_models import TrainingJob
        from app.schemas.task_spec import TaskSpec
        from app.services.autodl_project_training import prepare_autodl_yolo_dataset

        task_spec = TaskSpec.model_validate(task_spec_raw)
        with SessionLocal() as db:
            job = db.get(TrainingJob, job_id)
            if not job:
                raise ValueError("训练任务不存在")
            prepared = prepare_autodl_yolo_dataset(
                db,
                job.owner_id,
                task_spec,
                get_settings(),
                enforce_transfer_limits=False,
            )
        try:
            with zipfile.ZipFile(prepared.archive_path) as archive:
                archive.extractall(output_dir)
        finally:
            Path(prepared.archive_path).unlink(missing_ok=True)
        dataset_root = output_dir / "dataset"
        if not (dataset_root / "data.yaml").is_file():
            raise ValueError("标注数据集物化失败：缺少 data.yaml")
        return dataset_root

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

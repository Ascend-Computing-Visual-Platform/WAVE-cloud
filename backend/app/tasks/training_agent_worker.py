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
import platform
import shutil
import signal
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


def resolve_training_python() -> Path:
    """Resolve the interpreter used by the platform-owned training runner."""
    from app.config import get_settings

    configured = (
        os.environ.get("WAVE_TRAINING_PYTHON", "").strip()
        or str(getattr(get_settings(), "wave_training_python", "")).strip()
    )
    if configured:
        return Path(configured).expanduser().resolve()

    candidates = (
        _REPO_ROOT / "backend" / ".venv" / "Scripts" / "python.exe",
        _REPO_ROOT / "backend" / ".venv" / "bin" / "python",
        _REPO_ROOT / ".venv" / "Scripts" / "python.exe",
        _REPO_ROOT / ".venv" / "bin" / "python",
    )
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return Path(sys.executable).resolve()


def collect_local_training_capabilities() -> dict[str, object]:
    """Inspect the local runner without exposing secrets or environment values."""
    training_python = resolve_training_python()
    issues: list[str] = []
    details: dict[str, object] = {
        "platform": platform.system().lower(),
        "python_version": platform.python_version(),
        "python_executable": training_python.name,
        "training_python_ready": training_python.is_file(),
        "gpu_available": False,
        "gpu_name": None,
        "gpu_memory_mb": None,
        "driver_version": None,
        "cuda_available": False,
        "cuda_version": None,
        "packages": {},
    }

    if not training_python.is_file():
        issues.append("训练 Python 不存在，请配置 WAVE_TRAINING_PYTHON")

    nvidia_smi = shutil.which("nvidia-smi")
    if not nvidia_smi:
        issues.append("未找到 nvidia-smi，请安装 NVIDIA 驱动")
    else:
        try:
            output = subprocess.check_output(
                [
                    nvidia_smi,
                    "--query-gpu=name,memory.total,driver_version",
                    "--format=csv,noheader,nounits",
                ],
                stderr=subprocess.STDOUT,
                timeout=8,
                text=True,
            ).strip()
            first_gpu = output.splitlines()[0] if output else ""
            parts = [part.strip() for part in first_gpu.split(",")]
            if len(parts) >= 3:
                details.update(
                    gpu_available=True,
                    gpu_name=parts[0],
                    gpu_memory_mb=int(float(parts[1])),
                    driver_version=parts[2],
                )
            else:
                issues.append("nvidia-smi 未返回可识别的 GPU 信息")
        except (OSError, subprocess.SubprocessError, ValueError) as exc:
            issues.append(f"GPU 检测失败: {exc}")

    if training_python.is_file():
        probe = (
            "import importlib.util,json,platform\n"
            "mods={n:importlib.util.find_spec(n) is not None "
            "for n in ('torch','torchvision','ultralytics','PIL')}\n"
            "cuda_available=False\n"
            "cuda_version=None\n"
            "if mods['torch']:\n"
            " import torch\n"
            " cuda_available=torch.cuda.is_available()\n"
            " cuda_version=torch.version.cuda\n"
            "print(json.dumps({'packages':mods,'cuda_available':cuda_available,"
            "'cuda_version':cuda_version,'python_version':platform.python_version()}))\n"
        )
        try:
            output = subprocess.check_output(
                [str(training_python), "-c", probe],
                stderr=subprocess.STDOUT,
                timeout=20,
                text=True,
            )
            runtime = json.loads(output.strip().splitlines()[-1])
            details.update(runtime)
            packages = runtime.get("packages", {})
            if isinstance(packages, dict):
                missing = [
                    name for name, installed in packages.items() if not installed
                ]
                if missing:
                    issues.append(f"训练环境缺少依赖: {', '.join(missing)}")
            if packages.get("torch") and not runtime.get("cuda_available"):
                issues.append("PyTorch 无法使用 CUDA，请检查 CUDA 与 PyTorch 版本")
        except subprocess.TimeoutExpired:
            issues.append("训练 Python 环境检测超时")
        except (OSError, subprocess.SubprocessError, json.JSONDecodeError) as exc:
            issues.append(f"训练 Python 环境检测失败: {exc}")

    details["issues"] = issues
    details["ready"] = not issues
    return details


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
        settings = get_settings()
        self._runner_id = (
            runner_id
            or os.environ.get("WAVE_TRAINING_AGENT_RUNNER_ID")
            or getattr(settings, "wave_training_agent_runner_id", "")
            or "local-gpu-training-agent"
        )
        self._agent_token: str | None = None
        self._capabilities: dict[str, object] | None = None
        self._thread: threading.Thread | None = None
        self._stop_event = threading.Event()
        self._running_jobs: dict[str, subprocess.Popen] = {}
        self._job_output_dirs: dict[str, Path] = {}
        self._lock = threading.Lock()

    # ------------------------------------------------------------------
    # 生命周期
    # ------------------------------------------------------------------

    def start(self) -> None:
        from app.config import get_settings

        self._agent_token = self._resolve_agent_secret()
        if not self._agent_token:
            logger.warning(
                "training_agent_disabled",
                reason="JOB_AGENT_SECRET not configured",
            )
            return

        if not get_settings().wave_training_agent_enabled:
            logger.info(
                "training_agent_disabled",
                reason="WAVE_TRAINING_AGENT_ENABLED not set to true",
            )
            return

        if self._thread is not None and self._thread.is_alive():
            logger.info("training_agent_already_running")
            return

        self._capabilities = collect_local_training_capabilities()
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
        self._send_heartbeat()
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
        import subprocess

        url = f"{self._api_base}{path}"
        data_str = json.dumps(body) if body else ""
        cmd = [
            "curl",
            "-s",
            "-X",
            "POST",
            url,
            "--max-time",
            "10",
            "-H",
            "Content-Type: application/json",
            "-H",
            f"X-Agent-Token: {self._agent_token or ''}",
        ]
        if data_str:
            cmd.extend(["-d", data_str])
        try:
            output = subprocess.check_output(
                cmd, stderr=subprocess.STDOUT, timeout=12, text=True
            )
            if not output.strip():
                logger.warning(
                    "training_agent_api_empty", path=path, cmd=" ".join(cmd[:6])
                )
                return None
            return json.loads(output)
        except subprocess.CalledProcessError as exc:
            logger.warning(
                "training_agent_api_error",
                path=path,
                rc=exc.returncode,
                output=(
                    (exc.output or b"")[:200]
                    if isinstance(exc.output, (str, bytes))
                    else ""
                ),
            )
            return None
        except Exception as exc:
            logger.warning("training_agent_api_error", path=path, error=str(exc))
            return None

    def _claim_job(self) -> dict | None:
        # Try HTTP first (compatible with tests and remote agents)
        resp = self._api_post(
            "/api/jobs/agent/claim",
            {
                "mode": "local",
                "runner_id": self._runner_id,
                "provider": "local_gpu_agent",
            },
        )
        if resp and resp.get("ok") and resp.get("data", {}).get("claimed"):
            return resp["data"]["job"]

        # Fallback: direct DB claim (used when HTTP loopback fails, e.g. local dev)
        from app.database import SessionLocal
        from app.db_models import TrainingJob
        from sqlalchemy import select

        db = SessionLocal()
        try:
            candidates = (
                db.execute(
                    select(TrainingJob)
                    .where(TrainingJob.mode == "local", TrainingJob.status == "queued")
                    .order_by(TrainingJob.created_at.asc())
                    .limit(100)
                )
                .scalars()
                .all()
            )
            import json as _json

            job = None
            for c in candidates:
                try:
                    config = _json.loads(c.config_json or "{}")
                except (_json.JSONDecodeError, TypeError):
                    config = {}
                provider = ((config.get("task_spec") or {}).get("compute") or {}).get(
                    "provider"
                )
                if provider == "local_gpu_agent":
                    job = c
                    break
            if not job and candidates:
                job = candidates[0]
            if not job:
                return None
            job.status = "running"
            from app.services import jobs as jobs_service

            jobs_service.update_metrics_snapshot(
                job, {"agent_state": "claimed", "runner_id": self._runner_id}
            )
            db.commit()
            db.refresh(job)
            logger.info("training_agent_claimed", job_id=job.id, job_name=job.name)
            return {
                "id": job.id,
                "name": job.name,
                "status": job.status,
                "mode": job.mode,
                "config_json": job.config_json,
                "hyperparams": (
                    _json.loads(job.config_json) if job.config_json else None
                ),
                "owner_id": job.owner_id,
            }
        except Exception:
            logger.exception("training_agent_claim_error")
            db.rollback()
            return None
        finally:
            db.close()

    def _send_heartbeat(self) -> None:
        body: dict[str, object] = {
            "runner_id": self._runner_id,
            "provider": "local_gpu_agent",
        }
        if self._capabilities is not None:
            body["capabilities"] = self._capabilities
        self._api_post(
            "/api/jobs/agent/heartbeat",
            body,
        )

    def _send_metrics(self, job_id: str, metrics: dict) -> None:
        if not self._api_post(f"/api/jobs/{job_id}/metrics", metrics):
            self._update_job_db(job_id, metrics_snapshot=metrics)

    def _send_log(self, job_id: str, line: str) -> None:
        self._api_post(f"/api/jobs/{job_id}/logs", {"line": line})

    def _update_job_db(
        self,
        job_id: str,
        *,
        status: str | None = None,
        metrics_snapshot: dict | None = None,
    ) -> None:
        """Direct DB update — fallback when HTTP loopback fails."""
        from app.database import SessionLocal
        from app.db_models import TrainingJob
        from app.services import jobs as jobs_service

        db = SessionLocal()
        try:
            job = db.get(TrainingJob, job_id)
            if not job:
                logger.warning("training_agent_db_job_not_found", job_id=job_id)
                return
            if status:
                job.status = status
            if metrics_snapshot:
                merged = {}
                if job.metrics_snapshot_json:
                    try:
                        merged = json.loads(job.metrics_snapshot_json)
                    except (json.JSONDecodeError, TypeError):
                        pass
                merged.update(metrics_snapshot)
                jobs_service.update_metrics_snapshot(job, merged)
            db.commit()
            logger.info("training_agent_db_updated", job_id=job_id, status=status)
        except Exception:
            logger.exception("training_agent_db_update_error", job_id=job_id)
            db.rollback()
        finally:
            db.close()

    def _finish_job(
        self,
        job_id: str,
        *,
        status: str,
        message: str = "",
        error: str = "",
        metrics: dict | None = None,
    ) -> None:
        snapshot = {"agent_state": "completed"}
        if metrics:
            snapshot.update(metrics)
        if error:
            snapshot["error"] = error
        if message:
            snapshot["message"] = message
        body: dict = {"status": status, "runner_id": self._runner_id}
        if message:
            body["message"] = message
        if error:
            body["error"] = error
        if metrics:
            body["metrics"] = metrics
        response = self._api_post(f"/api/jobs/{job_id}/finish", body)
        if not response or response.get("ok") is not True:
            self._update_job_db(job_id, status=status, metrics_snapshot=snapshot)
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

        training_python = resolve_training_python()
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

        with self._lock:
            self._running_jobs[job_id] = None  # placeholder
            self._job_output_dirs[job_id] = output_dir

        # Run training synchronously (simpler, more reliable than streaming)
        t = threading.Thread(
            target=self._run_training_sync,
            args=(job_id, args, output_dir),
            daemon=True,
        )
        t.start()
        heartbeat_thread = threading.Thread(
            target=self._heartbeat_while_running,
            args=(None,),  # heartbeat polls the running_jobs dict instead
            daemon=True,
        )
        heartbeat_thread.start()

    def _run_training_sync(
        self, job_id: str, args: list[str], output_dir: Path
    ) -> None:
        """Run training, redirect output to files, wait with timeout, clean up process group."""
        # Build clean environment for the training subprocess
        process_env = {
            k: v for k, v in os.environ.items() if not k.startswith("PYTHONPATH")
        }
        process_env.setdefault("PYTHONUTF8", "1")
        process_env["PYTHONNOUSERSITE"] = "1"  # isolate from parent venvs
        ultralytics_config = _REPO_ROOT / "backend" / "data" / "ultralytics"
        ultralytics_config.mkdir(parents=True, exist_ok=True)
        process_env.setdefault("YOLO_CONFIG_DIR", str(ultralytics_config))

        log_path = output_dir / "training_output.log"
        logger.info(
            "training_agent_spawning", job_id=job_id, cmd=" ".join(args[:6]) + " ..."
        )

        try:
            with open(log_path, "w") as log_file:
                popen_kwargs: dict[str, object] = {
                    "stdout": log_file,
                    "stderr": subprocess.STDOUT,
                    "cwd": str(_REPO_ROOT),
                    "env": process_env,
                }
                if os.name == "nt":
                    popen_kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
                else:
                    popen_kwargs["start_new_session"] = True
                proc = subprocess.Popen(
                    args,
                    **popen_kwargs,
                )

            # Wait for completion with a generous timeout
            try:
                exit_code = proc.wait(timeout=7200)  # 2 hours max
            except subprocess.TimeoutExpired:
                logger.warning("training_agent_timeout", job_id=job_id)
                if os.name == "nt":
                    proc.kill()
                else:
                    os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
                exit_code = proc.wait(timeout=10)

            # Clean up any remaining child processes
            try:
                if proc.poll() is None:
                    if os.name == "nt":
                        proc.terminate()
                    else:
                        os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
            except (AttributeError, ProcessLookupError, OSError):
                pass

        except Exception:
            logger.exception("training_agent_run_error", job_id=job_id)
            exit_code = 1

        # Parse output file for metrics
        all_metrics: list[dict] = []
        current_epoch = 0
        try:
            with open(log_path) as f:
                for line in f:
                    line = line.rstrip()
                    if not line:
                        continue
                    parsed = self._try_parse_metrics(line)
                    if parsed:
                        all_metrics.append(parsed)
                        self._send_metrics(job_id, parsed)
                        current_epoch = parsed.get("epoch", current_epoch)
        except Exception:
            pass

        final_metrics = self._summarize_metrics(all_metrics)
        if exit_code == 0:
            try:
                from app.services.training_artifacts import sync_local_training_output

                training_summary = None
                summary_path = output_dir / "train_summary.json"
                if summary_path.is_file():
                    try:
                        parsed_summary = json.loads(
                            summary_path.read_text(encoding="utf-8")
                        )
                        if isinstance(parsed_summary, dict):
                            training_summary = parsed_summary
                    except (OSError, json.JSONDecodeError):
                        logger.warning(
                            "training_agent_summary_invalid",
                            job_id=job_id,
                            path=str(summary_path),
                        )
                artifact_result = sync_local_training_output(
                    job_id,
                    output_dir,
                    summary=training_summary,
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
            job_id, status=status, message=message, error=error, metrics=final_metrics
        )
        logger.info(
            "training_agent_job_done", job_id=job_id, status=status, exit_code=exit_code
        )

    def _heartbeat_while_running(self, _proc: object = None) -> None:
        while not self._stop_event.is_set():
            with self._lock:
                if not self._running_jobs:
                    return
            self._send_heartbeat()
            if self._stop_event.wait(DEFAULT_HEARTBEAT_INTERVAL):
                return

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
        from app.services.autodl_project_training import prepare_autodl_training_dataset

        task_spec = TaskSpec.model_validate(task_spec_raw)
        with SessionLocal() as db:
            job = db.get(TrainingJob, job_id)
            if not job:
                raise ValueError("训练任务不存在")
            prepared = prepare_autodl_training_dataset(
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
        if (
            task_spec.task_type == "detect"
            and not (dataset_root / "data.yaml").is_file()
        ):
            raise ValueError("标注数据集物化失败：缺少 data.yaml")
        if task_spec.task_type == "classify" and not all(
            (dataset_root / split).is_dir() for split in ("train", "val")
        ):
            raise ValueError("Materialized classification dataset is missing train/val")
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
        for key in (
            "loss",
            "accuracy",
            "val_loss",
            "val_accuracy",
            "mAP50",
            "mAP50-95",
            "precision",
            "recall",
            "lr",
        ):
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

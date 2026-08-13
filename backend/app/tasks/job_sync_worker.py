"""Background lifecycle worker — 周期性同步云 Provider 作业状态。

Phase 3: 后台 worker 自动轮询所有 mode=cloud 的非终态 TrainingJob，
调用 provider_registry.query_job_status() 并将结果写回 DB。

生产启动: python -m app.tasks.job_sync_worker
单进程开发: WAVE_JOB_SYNC_EMBEDDED=true 时由 FastAPI lifespan 管理

配置 (env):
  WAVE_JOB_SYNC_INTERVAL_SECONDS: 轮询间隔，默认 30s
  WAVE_COMPUTE_PROVIDER_MODE: simulation 时 worker 不调用真实 API
"""

from __future__ import annotations

import json
import argparse
import signal
import threading
from datetime import datetime, timezone

from app.logging import get_logger
from app.models.ml import TrainingJob
from app.services.user_cloud_credentials import (
    settings_with_user_huawei_credentials,
)

logger = get_logger("app.tasks.job_sync_worker")

DEFAULT_SYNC_INTERVAL_SECONDS = 30.0
MAX_CLOUD_JOBS_PER_CYCLE = 50


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class JobSyncWorker:
    """后台作业状态同步器。

    单线程轮询，每个周期:
    1. 查询所有 mode=cloud 且 status 非终态 (queued|running|paused) 的 TrainingJob
    2. 对每个 job 调用 provider_registry.query_job_status()
    3. 将结果写回 DB (status, metrics_snapshot 等)
    4. 记录异常但不断开循环
    """

    def __init__(self, interval_seconds: float | None = None) -> None:
        self._interval = interval_seconds or DEFAULT_SYNC_INTERVAL_SECONDS
        self._thread: threading.Thread | None = None
        self._stop_event = threading.Event()

    # ------------------------------------------------------------------
    # 生命周期
    # ------------------------------------------------------------------

    def start(self) -> None:
        if self._thread is not None and self._thread.is_alive():
            logger.info("job_sync_worker_already_running")
            return

        self._stop_event.clear()
        self._thread = threading.Thread(
            target=self._run_loop, daemon=True, name="job-sync-worker"
        )
        self._thread.start()
        logger.info(
            "job_sync_worker_started",
            interval_seconds=self._interval,
        )

    def stop(self, timeout: float = 5.0) -> None:
        self._stop_event.set()
        if self._thread is not None:
            self._thread.join(timeout=timeout)
            if self._thread.is_alive():
                logger.warning("job_sync_worker_stop_timeout")
            else:
                logger.info("job_sync_worker_stopped")

    # ------------------------------------------------------------------
    # 主循环
    # ------------------------------------------------------------------

    def _run_loop(self) -> None:
        logger.info("job_sync_worker_loop_enter", interval_seconds=self._interval)
        while not self._stop_event.is_set():
            try:
                self._sync_cycle()
            except Exception:
                logger.exception("job_sync_worker_cycle_error")
            self._stop_event.wait(self._interval)

    def run_forever(self) -> None:
        """Run in the current process for a dedicated worker deployment."""
        self._stop_event.clear()
        self._run_loop()

    def request_stop(self) -> None:
        self._stop_event.set()

    def run_once(self) -> None:
        self._sync_cycle()

    # ------------------------------------------------------------------
    # 单次同步周期
    # ------------------------------------------------------------------

    def _sync_cycle(self) -> None:
        from app.database import SessionLocal
        from app.db_models import ComputeSession, TrainingJob
        from app.services.compute_providers.provider_registry import (
            get_mode,
            query_job_status,
        )
        from sqlalchemy import select

        db = SessionLocal()
        try:
            mode = get_mode()
            if mode == "simulation":
                # 模拟模式下跳过云状态同步 — 无需轮询
                return

            # 查询需要同步的 cloud 任务
            active_statuses = {"queued", "running", "paused"}
            rows = (
                db.execute(
                    select(TrainingJob)
                    .where(
                        TrainingJob.mode == "cloud",
                        TrainingJob.status.in_(active_statuses),
                        TrainingJob.remote_job_id.isnot(None),
                    )
                    .order_by(TrainingJob.updated_at.asc())
                    .limit(MAX_CLOUD_JOBS_PER_CYCLE)
                )
                .scalars()
                .all()
            )

            if not rows:
                return

            synced_count = 0
            for job in rows:
                if self._stop_event.is_set():
                    break
                if not job.remote_job_id:
                    continue

                # 从 config_json 解析 provider
                provider = self._extract_provider(job)
                if not provider:
                    continue

                try:
                    settings = settings_with_user_huawei_credentials(
                        db,
                        job.owner_id,
                    )
                    result = query_job_status(
                        provider,
                        job.remote_job_id,
                        settings=settings,
                    )

                    linked_session = (
                        db.execute(
                            select(ComputeSession)
                            .where(
                                ComputeSession.owner_id == job.owner_id,
                                ComputeSession.job_id == job.id,
                                ComputeSession.instance_id == job.remote_job_id,
                                ComputeSession.status.notin_(
                                    {"released", "succeeded", "failed", "stopped"}
                                ),
                            )
                            .order_by(ComputeSession.created_at.desc())
                        )
                        .scalars()
                        .first()
                    )
                    if linked_session is not None:
                        # Keep logs, artifacts and model registration synchronized
                        # even when no browser is polling the session endpoint.
                        from app.routers.compute import _refresh_managed_cloud_session

                        _refresh_managed_cloud_session(
                            db,
                            linked_session,
                            settings,
                            status_result=result,
                        )

                    # 同步状态
                    new_status = result.status
                    if new_status and new_status != job.status:
                        job.status = new_status
                        synced_count += 1

                    # 更新 metrics_snapshot 中的同步时间戳
                    self._update_sync_snapshot(job, result)

                    db.commit()

                except Exception:
                    logger.exception(
                        "job_sync_worker_single_error",
                        job_id=job.id,
                        remote_job_id=job.remote_job_id,
                        provider=provider,
                    )
                    db.rollback()
                    continue

            if synced_count:
                logger.info(
                    "job_sync_worker_cycle_done",
                    total_checked=len(rows),
                    status_updated=synced_count,
                )

        finally:
            db.close()

    # ------------------------------------------------------------------
    # 辅助方法
    # ------------------------------------------------------------------

    def _extract_provider(self, job: TrainingJob) -> str | None:
        """从 TrainingJob.config_json 中提取 provider 名称。"""
        if not job.config_json:
            return None
        try:
            config = json.loads(job.config_json)
            task_spec = config.get("task_spec", {})
            return task_spec.get("compute", {}).get("provider")
        except (json.JSONDecodeError, AttributeError, TypeError):
            return None

    def _update_sync_snapshot(self, job: TrainingJob, result: object) -> None:
        """更新 job 的 metrics_snapshot 中的同步信息。"""
        from app.services import jobs as jobs_service

        patch = {
            "last_synced_at": _utc_now().isoformat(),
            "remote_status": getattr(result, "status", None),
            "sync_mode": getattr(result, "mode", "unknown"),
        }
        errors = getattr(result, "errors", []) or []
        if errors:
            patch["sync_errors"] = errors

        jobs_service.update_metrics_snapshot(job, patch)


# ---------------------------------------------------------------------------
# 全局单例
# ---------------------------------------------------------------------------

_worker: JobSyncWorker | None = None


def get_worker(interval_seconds: float | None = None) -> JobSyncWorker:
    global _worker
    if _worker is None:
        _worker = JobSyncWorker(interval_seconds=interval_seconds)
    return _worker


def start_sync_worker(interval_seconds: float | None = None) -> None:
    """启动后台作业同步 worker。

    应在 FastAPI lifespan startup 中调用。
    幂等: 多次调用不会创建多个 worker。
    """
    worker = get_worker(interval_seconds=interval_seconds)
    worker.start()


def stop_sync_worker(timeout: float = 5.0) -> None:
    """停止后台作业同步 worker。

    应在 FastAPI lifespan shutdown 中调用。
    """
    global _worker
    if _worker is not None:
        _worker.stop(timeout=timeout)
        _worker = None


def main() -> None:
    parser = argparse.ArgumentParser(description="WAVE cloud job sync worker")
    parser.add_argument("--once", action="store_true", help="run one sync cycle")
    parser.add_argument("--interval", type=float, default=None)
    args = parser.parse_args()

    from app.config import get_settings

    settings = get_settings()
    interval = args.interval or settings.wave_job_sync_interval_seconds
    worker = JobSyncWorker(interval_seconds=interval)
    if args.once:
        worker.run_once()
        return

    def stop_handler(_signum, _frame) -> None:
        worker.request_stop()

    signal.signal(signal.SIGINT, stop_handler)
    signal.signal(signal.SIGTERM, stop_handler)
    logger.info("job_sync_worker_process_started", interval_seconds=interval)
    worker.run_forever()
    logger.info("job_sync_worker_process_stopped")


if __name__ == "__main__":
    main()

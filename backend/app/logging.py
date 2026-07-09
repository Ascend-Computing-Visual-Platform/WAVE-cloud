"""结构化日志系统 — 基于 structlog，支持文件持久化 + 数据库持久化。

三层输出：
  1. stdout（structlog ConsoleRenderer / JSONRenderer）
  2. 滚动日志文件（RotatingFileHandler，按大小轮转）
  3. 数据库（WARNING 及以上级别写入 system_logs 表，异步批量写入）

用法：
    from app.logging import get_logger, init_logging
    init_logging(get_settings())
    logger = get_logger("app.routers.auth")
    logger.info("user_login", user_id=123, provider="local")
"""

from __future__ import annotations

import contextvars
import json
import logging
import sys
import threading
import time
from collections import deque
from logging.handlers import RotatingFileHandler
from pathlib import Path

import structlog


# ---------------------------------------------------------------------------
# Database log handler — 异步批量写入
# ---------------------------------------------------------------------------


class _DBLogHandler(logging.Handler):
    """将 WARNING+ 日志收集到内存队列，由后台线程批量写入 system_logs 表。

    采用双缓冲 + 定时刷新策略，避免每条日志都开事务。
    """

    def __init__(self, flush_interval: float = 2.0, batch_size: int = 50):
        super().__init__(level=logging.WARNING)
        self._buffer: deque[dict] = deque()
        self._lock = threading.Lock()
        self._flush_interval = flush_interval
        self._batch_size = batch_size
        self._stop_event = threading.Event()
        self._worker: threading.Thread | None = None
        self._db_session_factory = None
        self._SystemLogModel = None

    def configure(self, db_session_factory, SystemLogModel):
        """注入数据库 session 工厂和 ORM 模型，延迟导入避免循环依赖。"""
        self._db_session_factory = db_session_factory
        self._SystemLogModel = SystemLogModel
        self._start_worker()

    def emit(self, record: logging.LogRecord) -> None:
        if self._db_session_factory is None:
            return
        try:
            # 从 structlog 上下文中提取结构化字段
            extra: dict = {}
            for key in (
                "user_id",
                "request_id",
                "request_method",
                "request_path",
                "status_code",
                "elapsed_ms",
            ):
                val = getattr(record, key, None)
                if val is not None:
                    extra[key] = val

            # structlog 关键字参数会挂在 LogRecord 上
            for key in record.__dict__:
                if key.startswith("_") or key in (
                    "name",
                    "msg",
                    "args",
                    "created",
                    "filename",
                    "funcName",
                    "levelname",
                    "levelno",
                    "lineno",
                    "module",
                    "msecs",
                    "message",
                    "pathname",
                    "process",
                    "processName",
                    "relativeCreated",
                    "stack_info",
                    "exc_info",
                    "exc_text",
                    "thread",
                    "threadName",
                    "taskName",
                ):
                    continue
                if key not in extra and record.__dict__[key] is not None:
                    extra[key] = record.__dict__[key]

            user_id = extra.get("user_id")
            if user_id is None:
                uid_ctx = _user_id_ctx.get()
                if uid_ctx is not None:
                    user_id = uid_ctx

            entry = {
                "level": record.levelname,
                "logger_name": record.name or "",
                "event": str(
                    extra.pop(
                        "event", getattr(record, "event", record.getMessage()[:256])
                    )
                ),
                "message": record.getMessage(),
                "extra_json": json.dumps(extra, ensure_ascii=False) if extra else None,
                "user_id": user_id,
                "request_id": extra.get("request_id"),
                "request_method": extra.get("request_method"),
                "request_path": extra.get("request_path"),
                "status_code": extra.get("status_code"),
                "source": "backend",
            }

            with self._lock:
                self._buffer.append(entry)
        except Exception:
            pass  # 日志写入不应影响主流程

    def _start_worker(self) -> None:
        self._worker = threading.Thread(
            target=self._flush_loop, daemon=True, name="db-log-writer"
        )
        self._worker.start()

    def _flush_loop(self) -> None:
        while not self._stop_event.is_set():
            self._stop_event.wait(timeout=self._flush_interval)
            self._flush()

    def _flush(self) -> None:
        with self._lock:
            if not self._buffer:
                return
            batch = list(self._buffer)
            self._buffer.clear()

        if not batch:
            return

        db = self._db_session_factory()
        try:
            for entry in batch:
                log_entry = self._SystemLogModel(**entry)
                db.add(log_entry)
            db.commit()
        except Exception:
            db.rollback()
        finally:
            db.close()

    def stop(self) -> None:
        self._stop_event.set()
        self._flush()
        if self._worker and self._worker.is_alive():
            self._worker.join(timeout=5)


# 全局单例
_db_handler = _DBLogHandler()


def get_db_log_handler() -> _DBLogHandler:
    """获取数据库日志处理器实例（供 lifespan 调用 configure）。"""
    return _db_handler


# ---------------------------------------------------------------------------
# Log file cleanup — 清理过期日志文件
# ---------------------------------------------------------------------------


def cleanup_old_logs(log_dir: str, max_age_days: int = 30) -> None:
    """删除超过 max_age_days 天的 .log 文件（启动时调用一次）。"""
    try:
        p = Path(log_dir)
        if not p.is_dir():
            return
        cutoff = time.time() - max_age_days * 86400
        for f in p.glob("*.log*"):
            if f.is_file() and f.stat().st_mtime < cutoff:
                f.unlink(missing_ok=True)
    except Exception:
        pass


# ---------------------------------------------------------------------------
# structlog 初始化
# ---------------------------------------------------------------------------


def init_logging(settings) -> None:
    """初始化 structlog + 标准库 logging + 文件 handler + 数据库 handler。

    参数 settings 可以是 Settings 对象或字符串（向后兼容）。
    """
    if isinstance(settings, str):
        log_level = settings
        file_enabled = False
        db_enabled = False
        log_dir = ""
        max_bytes = 10 * 1024 * 1024
        backup_count = 10
    else:
        log_level = settings.log_level
        file_enabled = settings.log_file_enabled
        db_enabled = settings.log_db_enabled
        log_dir = settings.log_dir
        max_bytes = settings.log_file_max_bytes
        backup_count = settings.log_file_backup_count

    numeric_level = getattr(logging, log_level.upper(), logging.INFO)

    # structlog 处理器链
    shared_processors: list[structlog.types.Processor] = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_log_level,
        structlog.stdlib.add_logger_name,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.format_exc_info,
        _add_request_context,  # 从 contextvars 注入请求上下文
    ]

    # 生产环境输出 JSON，开发环境输出彩色文本
    if sys.stderr.isatty():
        renderer: structlog.types.Processor = structlog.dev.ConsoleRenderer()
    else:
        renderer = structlog.processors.JSONRenderer(ensure_ascii=False)

    structlog.configure(
        processors=[
            *shared_processors,
            structlog.stdlib.ProcessorFormatter.wrap_for_formatter,
        ],
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        cache_logger_on_first_use=True,
    )

    formatter = structlog.stdlib.ProcessorFormatter(
        processors=[
            structlog.stdlib.ProcessorFormatter.remove_processors_meta,
            renderer,
        ],
        foreign_pre_chain=shared_processors,
    )

    # --- 根 logger ---
    root_logger = logging.getLogger()
    root_logger.handlers.clear()
    root_logger.setLevel(numeric_level)

    # 1. stdout handler
    stdout_handler = logging.StreamHandler(sys.stdout)
    stdout_handler.setFormatter(formatter)
    root_logger.addHandler(stdout_handler)

    # 2. 文件 handler（滚动日志）
    if file_enabled and log_dir:
        log_path = Path(log_dir)
        log_path.mkdir(parents=True, exist_ok=True)
        cleanup_old_logs(log_dir)

        file_formatter = structlog.stdlib.ProcessorFormatter(
            processors=[
                structlog.stdlib.ProcessorFormatter.remove_processors_meta,
                structlog.processors.JSONRenderer(ensure_ascii=False),
            ],
            foreign_pre_chain=shared_processors,
        )

        # 应用日志（全量）
        app_file_handler = RotatingFileHandler(
            filename=str(log_path / "app.log"),
            maxBytes=max_bytes,
            backupCount=backup_count,
            encoding="utf-8",
        )
        app_file_handler.setFormatter(file_formatter)
        root_logger.addHandler(app_file_handler)

        # 错误日志（仅 ERROR+）
        error_file_handler = RotatingFileHandler(
            filename=str(log_path / "error.log"),
            maxBytes=max_bytes,
            backupCount=backup_count,
            encoding="utf-8",
        )
        error_file_handler.setFormatter(file_formatter)
        error_file_handler.setLevel(logging.ERROR)
        root_logger.addHandler(error_file_handler)

        # 访问日志（独立文件）
        access_logger = logging.getLogger("uvicorn.access")
        access_file_handler = RotatingFileHandler(
            filename=str(log_path / "access.log"),
            maxBytes=max_bytes,
            backupCount=backup_count,
            encoding="utf-8",
        )
        access_file_handler.setFormatter(file_formatter)
        access_logger.addHandler(access_file_handler)

    # 3. 数据库 handler（WARNING+ 异步写入）
    if db_enabled:
        _db_handler.setFormatter(formatter)
        root_logger.addHandler(_db_handler)

    # 降低第三方库日志级别
    for name in ("uvicorn.access", "httpx", "httpcore"):
        logging.getLogger(name).setLevel(logging.WARNING)


def configure_db_logging(db_session_factory, SystemLogModel) -> None:
    """在 lifespan 中调用，注入 DB session 工厂并启动异步写入线程。"""
    _db_handler.configure(db_session_factory, SystemLogModel)


# ---------------------------------------------------------------------------
# 请求上下文注入
# ---------------------------------------------------------------------------

_request_id_ctx = contextvars.ContextVar("request_id", default=None)
_user_id_ctx = contextvars.ContextVar("user_id", default=None)
_request_method_ctx = contextvars.ContextVar("request_method", default=None)
_request_path_ctx = contextvars.ContextVar("request_path", default=None)


def set_request_context(
    request_id: str | None = None,
    user_id: int | None = None,
    method: str | None = None,
    path: str | None = None,
) -> None:
    """在请求中间件中调用，设置当前请求的上下文变量。"""
    if request_id is not None:
        _request_id_ctx.set(request_id)
    if user_id is not None:
        _user_id_ctx.set(user_id)
    if method is not None:
        _request_method_ctx.set(method)
    if path is not None:
        _request_path_ctx.set(path)


def clear_request_context() -> None:
    """请求结束后清理上下文。"""
    _request_id_ctx.set(None)
    _user_id_ctx.set(None)
    _request_method_ctx.set(None)
    _request_path_ctx.set(None)


def _add_request_context(logger: logging.Logger, method: str, event_dict: dict) -> dict:
    """structlog 处理器：自动注入请求上下文字段。"""
    rid = _request_id_ctx.get()
    uid = _user_id_ctx.get()
    m = _request_method_ctx.get()
    p = _request_path_ctx.get()
    if rid:
        event_dict["request_id"] = rid
    if uid:
        event_dict["user_id"] = uid
    if m:
        event_dict["request_method"] = m
    if p:
        event_dict["request_path"] = p
    return event_dict


# ---------------------------------------------------------------------------
# Logger 工厂
# ---------------------------------------------------------------------------


def get_logger(name: str) -> structlog.stdlib.BoundLogger:
    """获取命名 logger。"""
    return structlog.get_logger(name)

"""Graceful degradation utilities — 外部依赖超时 + fallback 机制。

提供统一的包装器，用于外部 API 调用（OBS、OAuth Provider、云 API）：
- 超时后不抛出异常，返回 fallback 值
- 记录结构化日志以便告警
- 支持 health check 区分 soft/hard dependency

用法:
    from app.services.graceful import graceful_call

    result = await graceful_call(
        coro=httpx.AsyncClient().get("https://api.example.com"),
        dependency="example_api",
        fallback={"ok": False, "cached": True},
        timeout_seconds=10.0,
    )
"""

from __future__ import annotations

import asyncio
import time
from typing import Any, Awaitable, Callable, TypeVar

from app.logging import get_logger

logger = get_logger("app.services.graceful")

T = TypeVar("T")

# 全局依赖健康状态追踪
_dependency_health: dict[str, dict[str, Any]] = {}


def dependency_status(dependency: str) -> dict[str, Any]:
    """获取指定外部依赖的当前健康状态。"""
    return _dependency_health.get(dependency, {"status": "unknown"})


def all_dependency_statuses() -> dict[str, dict[str, Any]]:
    """获取所有已追踪的外部依赖健康状态。"""
    return dict(_dependency_health)


async def graceful_call(
    coro: Awaitable[T],
    *,
    dependency: str,
    fallback: T | Callable[[], T],
    timeout_seconds: float = 10.0,
    max_retries: int = 0,
) -> T:
    """以 graceful degradation 模式调用外部依赖。

    Args:
        coro: 异步协程（如 httpx.AsyncClient().get(...)）
        dependency: 依赖名称，用于日志和健康追踪
        fallback: 失败时返回的 fallback 值（可以是值或工厂函数）
        timeout_seconds: 超时秒数
        max_retries: 最大重试次数（默认 0，不重试）

    Returns:
        成功时返回协程结果；失败时返回 fallback 值。
    """
    start = time.monotonic()

    last_error: str = ""
    for attempt in range(max_retries + 1):
        try:
            result = await asyncio.wait_for(coro, timeout=timeout_seconds)
            elapsed = time.monotonic() - start

            _dependency_health[dependency] = {
                "status": "healthy",
                "latency_ms": round(elapsed * 1000, 1),
                "last_check": time.time(),
                "attempts": attempt + 1,
            }

            if attempt > 0:
                logger.warning(
                    "graceful_retry_success",
                    dependency=dependency,
                    attempt=attempt + 1,
                    elapsed_ms=round(elapsed * 1000, 1),
                )

            return result

        except asyncio.TimeoutError:
            last_error = f"timeout after {timeout_seconds}s"
        except Exception as exc:
            last_error = f"{type(exc).__name__}: {exc}"

        if attempt < max_retries:
            backoff = min(2 ** attempt, 10)
            logger.warning(
                "graceful_retry",
                dependency=dependency,
                attempt=attempt + 1,
                error=last_error,
                backoff_seconds=backoff,
            )
            await asyncio.sleep(backoff)

    # 所有尝试失败
    elapsed = time.monotonic() - start
    _dependency_health[dependency] = {
        "status": "degraded",
        "error": last_error,
        "last_check": time.time(),
        "attempts": max_retries + 1,
    }

    logger.error(
        "graceful_fallback",
        dependency=dependency,
        error=last_error,
        attempts=max_retries + 1,
        elapsed_ms=round(elapsed * 1000, 1),
    )

    if callable(fallback):
        return fallback()
    return fallback


def graceful_sync(
    fn: Callable[..., T],
    *args: Any,
    dependency: str = "unknown",
    fallback: T | Callable[[], T] | None = None,
    timeout_seconds: float = 10.0,
    **kwargs: Any,
) -> T:
    """同步版本的 graceful 调用包装器。

    适用于非 async 上下文的外部调用（如 OBS STS 签发）。
    """
    import threading

    start = time.monotonic()
    result_container: dict[str, Any] = {"result": None, "error": None}

    def _target() -> None:
        try:
            result_container["result"] = fn(*args, **kwargs)
        except Exception as exc:
            result_container["error"] = str(exc)

    thread = threading.Thread(target=_target, daemon=True)
    thread.start()
    thread.join(timeout=timeout_seconds)

    if thread.is_alive():
        _dependency_health[dependency] = {
            "status": "degraded",
            "error": f"timeout after {timeout_seconds}s",
            "last_check": time.time(),
        }
        logger.error("graceful_timeout", dependency=dependency, timeout=timeout_seconds)
        if callable(fallback):
            return fallback()
        if fallback is not None:
            return fallback
        raise TimeoutError(f"{dependency} timed out after {timeout_seconds}s")

    if result_container["error"]:
        err = result_container["error"]
        _dependency_health[dependency] = {
            "status": "degraded",
            "error": err,
            "last_check": time.time(),
        }
        logger.error("graceful_error", dependency=dependency, error=err)
        if callable(fallback):
            return fallback()
        if fallback is not None:
            return fallback
        raise RuntimeError(f"{dependency}: {err}")

    elapsed = time.monotonic() - start
    _dependency_health[dependency] = {
        "status": "healthy",
        "latency_ms": round(elapsed * 1000, 1),
        "last_check": time.time(),
    }
    return result_container["result"]

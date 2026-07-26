"""Simple in-memory rate limiter middleware for FastAPI.

Per-IP sliding-window counters. Not distributed — for single-process deployments.
For multi-worker production, replace with Redis-backed limiter.
"""

from __future__ import annotations

import time
from collections import defaultdict
from typing import Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from app.config import get_settings


class RateLimiter:
    """Sliding-window per-IP rate limiter."""

    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self._max = max_requests
        self._window = window_seconds
        self._buckets: dict[str, list[float]] = defaultdict(list)

    def acquire(self, key: str) -> bool:
        now = time.time()
        cutoff = now - self._window
        bucket = self._buckets[key]
        # prune expired
        while bucket and bucket[0] < cutoff:
            bucket.pop(0)
        if len(bucket) >= self._max:
            return False
        bucket.append(now)
        return True

    def reset_after(self, key: str) -> float:
        bucket = self._buckets.get(key, [])
        if not bucket:
            return 0.0
        return max(0.0, bucket[0] + self._window - time.time())


# global instnaces — created once at startup
_auth_limiter: RateLimiter | None = None
_strict_limiter: RateLimiter | None = None
_api_limiter: RateLimiter | None = None

_SENSITIVE_PATHS = frozenset(
    {
        "/api/deploy/keys",
        "/api/workspaces",
        "/api/datasets",
        "/api/jobs",
    }
)


def _is_delete_or_stop(request: Request) -> bool:
    return request.method in ("DELETE",) or "/stop" in request.url.path


def _init_limiters() -> None:
    global _auth_limiter, _strict_limiter, _api_limiter
    if _auth_limiter is not None:
        return
    s = get_settings()
    _auth_limiter = RateLimiter(s.rate_limit_auth_per_minute, 60)
    _strict_limiter = RateLimiter(s.rate_limit_strict_per_minute, 60)
    _api_limiter = RateLimiter(s.rate_limit_api_per_minute, 60)


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


class RateLimitMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        s = get_settings()
        if not s.rate_limit_enabled:
            return await call_next(request)

        _init_limiters()
        ip = _client_ip(request)
        path = request.url.path

        # auth endpoints: strictest
        if path.startswith("/api/auth/login") or path.startswith("/api/auth/register"):
            if not _auth_limiter.acquire(ip):
                retry = int(_auth_limiter.reset_after(ip)) + 1
                return JSONResponse(
                    status_code=429,
                    content={
                        "ok": False,
                        "error": "请求过于频繁，请稍后再试",
                        "retry_after_seconds": retry,
                    },
                    headers={"Retry-After": str(retry)},
                )

        # sensitive operations (delete/stop)
        elif _is_delete_or_stop(request):
            if not _strict_limiter.acquire(ip):
                retry = int(_strict_limiter.reset_after(ip)) + 1
                return JSONResponse(
                    status_code=429,
                    content={
                        "ok": False,
                        "error": "操作过于频繁，请稍后再试",
                        "retry_after_seconds": retry,
                    },
                    headers={"Retry-After": str(retry)},
                )

        # skip internal endpoints that should never be rate-limited
        elif path.startswith("/api/logs/report") or path.startswith("/api/health"):
            pass

        # general API
        elif path.startswith("/api/"):
            if not _api_limiter.acquire(ip):
                retry = int(_api_limiter.reset_after(ip)) + 1
                return JSONResponse(
                    status_code=429,
                    content={
                        "ok": False,
                        "error": "请求过于频繁，请稍后再试",
                        "retry_after_seconds": retry,
                    },
                    headers={"Retry-After": str(retry)},
                )

        return await call_next(request)

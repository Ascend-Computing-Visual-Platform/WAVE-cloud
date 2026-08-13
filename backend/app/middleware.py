"""Simple in-memory rate limiter middleware for FastAPI.

Per-client sliding-window counters. Not distributed — for single-process deployments.
For multi-worker production, replace with Redis-backed limiter.
"""

from __future__ import annotations

import hashlib
import time
from collections import defaultdict
from typing import Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.middleware.gzip import GZipMiddleware
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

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
_api_write_limiter: RateLimiter | None = None
_api_global_limiter: RateLimiter | None = None
_api_write_global_limiter: RateLimiter | None = None
_inference_limiter: RateLimiter | None = None

_SENSITIVE_PATHS = frozenset(
    {
        "/api/deploy/keys",
        "/api/workspaces",
        "/api/datasets",
        "/api/jobs",
    }
)

_LOCAL_ONLY_BLOCKED_PREFIXES = (
    "/api/compute",
    "/api/v1/compute",
    "/api/deploy/cloud",
    "/api/v1/deploy/cloud",
    "/api/auth/github",
    "/api/v1/auth/github",
    "/api/auth/wechat",
    "/api/v1/auth/wechat",
    "/api/auth/huawei",
    "/api/v1/auth/huawei",
    "/api/copilot",
    "/api/v1/copilot",
    "/api/agent",
    "/api/v1/agent",
    "/api/train/repos",
    "/api/v1/train/repos",
    "/api/workflows/chat",
    "/api/v1/workflows/chat",
)


class LocalOnlyPolicyMiddleware(GZipMiddleware):
    """Apply local-only policy and gzip responses of at least 1 KiB."""

    def __init__(self, app: ASGIApp) -> None:
        super().__init__(app, minimum_size=1000)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "http":
            settings = get_settings()
            path = (scope.get("path") or "/").rstrip("/") or "/"
            if settings.wave_local_only and path.startswith(
                _LOCAL_ONLY_BLOCKED_PREFIXES
            ):
                response = JSONResponse(
                    status_code=403,
                    content={
                        "ok": False,
                        "error": "local_only_policy",
                        "detail": "WAVE-client 离线隐私模式已禁用云端和远程服务",
                    },
                )
                await response(scope, receive, send)
                return
        await super().__call__(scope, receive, send)


def _is_delete_or_stop(request: Request) -> bool:
    return request.method in ("DELETE",) or "/stop" in request.url.path


def _is_api_write(request: Request) -> bool:
    return request.method in {"POST", "PUT", "PATCH"}


def _is_service_inference(path: str) -> bool:
    return path.startswith("/api/deploy/inference/")


def _inference_bucket_key(request: Request, ip: str) -> str:
    api_key = request.headers.get("X-API-Key", "").strip()
    if not api_key:
        return f"ip:{ip}"
    digest = hashlib.sha256(api_key.encode("utf-8")).hexdigest()
    return f"key:{digest}"


def _api_bucket_key(request: Request, ip: str) -> str:
    """Keep unrelated control-plane endpoints from exhausting one allowance."""
    path = request.url.path.rstrip("/") or "/"
    return f"{ip}:{request.method}:{path}"


def _init_limiters() -> None:
    global _auth_limiter, _strict_limiter, _api_limiter, _api_write_limiter
    global _api_global_limiter, _api_write_global_limiter
    global _inference_limiter
    if _auth_limiter is not None:
        return
    s = get_settings()
    _auth_limiter = RateLimiter(s.rate_limit_auth_per_minute, 60)
    _strict_limiter = RateLimiter(s.rate_limit_strict_per_minute, 60)
    _api_limiter = RateLimiter(s.rate_limit_api_per_minute, 60)
    _api_write_limiter = RateLimiter(s.rate_limit_api_per_minute, 60)
    global_limit = getattr(
        s,
        "rate_limit_api_global_per_minute",
        s.rate_limit_api_per_minute * 10,
    )
    _api_global_limiter = RateLimiter(global_limit, 60)
    _api_write_global_limiter = RateLimiter(global_limit, 60)
    _inference_limiter = RateLimiter(s.rate_limit_inference_per_minute, 60)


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

        # Published model inference uses a separate per-key bucket so traffic on a
        # data-plane endpoint cannot exhaust the browser control-plane allowance.
        elif _is_service_inference(path):
            bucket_key = _inference_bucket_key(request, ip)
            if not _inference_limiter.acquire(bucket_key):
                retry = int(_inference_limiter.reset_after(bucket_key)) + 1
                return JSONResponse(
                    status_code=429,
                    content={
                        "ok": False,
                        "error": "推理请求过于频繁，请稍后再试",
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

        # Mutations use a separate allowance. A browser query storm must not
        # prevent a user from creating or updating a project.
        elif path.startswith("/api/") and _is_api_write(request):
            bucket_key = _api_bucket_key(request, ip)
            if not _api_write_limiter.acquire(bucket_key):
                retry = int(_api_write_limiter.reset_after(bucket_key)) + 1
                return JSONResponse(
                    status_code=429,
                    content={
                        "ok": False,
                        "error": "写入操作过于频繁，请稍后再试",
                        "retry_after_seconds": retry,
                    },
                    headers={"Retry-After": str(retry)},
                )
            if not _api_write_global_limiter.acquire(ip):
                retry = int(_api_write_global_limiter.reset_after(ip)) + 1
                return JSONResponse(
                    status_code=429,
                    content={
                        "ok": False,
                        "error": "Global write request limit exceeded",
                        "retry_after_seconds": retry,
                    },
                    headers={"Retry-After": str(retry)},
                )

        # general API
        elif path.startswith("/api/"):
            bucket_key = _api_bucket_key(request, ip)
            if not _api_limiter.acquire(bucket_key):
                retry = int(_api_limiter.reset_after(bucket_key)) + 1
                return JSONResponse(
                    status_code=429,
                    content={
                        "ok": False,
                        "error": "请求过于频繁，请稍后再试",
                        "retry_after_seconds": retry,
                    },
                    headers={"Retry-After": str(retry)},
                )
            if not _api_global_limiter.acquire(ip):
                retry = int(_api_global_limiter.reset_after(ip)) + 1
                return JSONResponse(
                    status_code=429,
                    content={
                        "ok": False,
                        "error": "Global API request limit exceeded",
                        "retry_after_seconds": retry,
                    },
                    headers={"Retry-After": str(retry)},
                )

        return await call_next(request)

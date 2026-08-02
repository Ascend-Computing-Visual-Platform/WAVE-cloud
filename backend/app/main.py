from __future__ import annotations

import logging
import os
import time
import uuid
import warnings
from contextlib import asynccontextmanager
from typing import Any

import socketio
from fastapi import APIRouter, FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from app.middleware import LocalOnlyPolicyMiddleware, RateLimitMiddleware
from sqlalchemy import text

from app import db_models  # noqa: F401
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.db_migrate import (
    ensure_annotation_tasks_schema,
    ensure_billing_schema,
    ensure_dataset_images_schema,
    ensure_datasets_schema,
    ensure_deploy_api_keys_schema,
    ensure_marketplace_schema,
    ensure_project_collaborators_schema,
    ensure_project_preview_schema,
    ensure_project_trash_schema,
    ensure_project_versions_schema,
    ensure_resource_files_schema,
    ensure_saved_workflows_schema,
    ensure_system_logs_schema,
    ensure_tier_schema,
    ensure_training_jobs_schema,
    ensure_user_lockout_schema,
    ensure_user_preferences_schema,
    ensure_vela_schema,
    ensure_workspace_schema,
)
from app.logging import (
    configure_db_logging,
    get_db_log_handler,
    get_logger,
    init_logging,
    set_request_context,
    clear_request_context,
)
from app.spa_static import SPAStaticFiles
from app.realtime import sio  # noqa: F401 — registers socket event handlers
from app.routers import (
    activity,
    agent_tokens,
    auth,
    compute,
    copilot,
    custom_roles,
    datasets,
    datasets_analytics,
    datasets_bulk,
    deploy,
    detect,
    editor,
    jobs,
    logs,
    marketplace,
    media,
    models,
    pipelines,
    preferences,
    projects,
    resource_files,
    task_specs,
    train,
    trash,
    versions,
    workflows_api,
    workflow_runs,
    teams,
    workspaces,
)
from app.services.tier_errors import (
    FeatureNotEnabledError,
    TierDowngradeBlockedError,
    TierRequiredError,
)
from app.storage_local import ensure_data_dirs
from app.vela.mcp_server import create_wave_mcp_runtime, mcp_runtime_proxy

# langgraph <0.4 calls langchain_core.load.load() without allowed_objects;
# suppress the PendingDeprecationWarning until langgraph ships a fix.
warnings.filterwarnings(
    "ignore",
    category=DeprecationWarning,
    message=".*allowed_objects.*",
    module="langchain_core.load",
)

# 初始化结构化日志（传入完整 settings 对象以启用文件 + DB 持久化）
init_logging(get_settings())
logger = get_logger("app.main")


def _db_type_label(url: str) -> str:
    """Extract database type from URL without exposing hostname."""
    if url.startswith("sqlite"):
        return "sqlite"
    if url.startswith("mysql"):
        return "mysql"
    if url.startswith("postgresql"):
        return "postgresql"
    return url.split(":")[0] if ":" in url else "unknown"


# 生产环境安全检查（仅在 WAVE_PRODUCTION=true 时启用严格检查）
_settings = get_settings()

if _settings.wave_production:
    if _settings.jwt_secret == "change-me-in-production-use-long-random":
        raise RuntimeError(
            "FATAL: JWT_SECRET 仍为默认值。生产部署必须设置 JWT_SECRET 环境变量。\n"
            "  export JWT_SECRET=$(openssl rand -hex 64)"
        )
    if _settings.cors_origins == ["*"]:
        raise RuntimeError(
            "FATAL: CORS_ORIGINS 仍为默认通配符 ['*']。生产部署必须设置 CORS_ORIGINS 为具体域名。\n"
            "  export CORS_ORIGINS=https://your-domain.com,https://app.your-domain.com"
        )
    if _settings.database_url.startswith("sqlite"):
        raise RuntimeError(
            "FATAL: DATABASE_URL 仍为 SQLite。生产环境必须使用 PostgreSQL 或 MySQL。\n"
            "  export DATABASE_URL=postgresql+psycopg://user:pass@host:5432/dbname"
        )
else:
    # 非生产模式：仅做不可绕过的基础检查
    if _settings.jwt_secret == "change-me-in-production-use-long-random":
        logger.warning(
            "jwt_secret_default",
            message="JWT_SECRET 为默认值，仅适用于本地开发。",
        )
    if _settings.cors_origins == ["*"] and not (
        _settings.database_url.startswith("sqlite")
    ):
        logger.warning(
            "cors_origins_default_wildcard",
            message="CORS_ORIGINS 为通配符 ['*']，非 SQLite 下请设置具体域名。",
        )

# 轮询端点 — 不记录每次请求日志
_NOISY_PATHS = frozenset(
    {
        "/api/jobs",
    }
)


class _NoisyAccessFilter(logging.Filter):
    """过滤轮询端点的 uvicorn.access 日志。"""

    def filter(self, record: logging.LogRecord) -> bool:
        msg = record.getMessage()
        return not any(p in msg for p in _NOISY_PATHS)


class _UploadTooLarge(Exception):
    """分块传输体超出大小限制时抛出的内部异常。"""

    pass


def _create_base_tables(engine) -> None:
    """Create all Base.metadata tables atomically using IF NOT EXISTS.

    SQLAlchemy's create_all(checkfirst=True) has a TOCTOU race with multiple
    gunicorn workers — the SELECT check and CREATE are not atomic.  SQLite's
    native ``CREATE TABLE IF NOT EXISTS`` is atomic, so we use raw DDL here.
    """
    from sqlalchemy.schema import CreateTable

    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            ddl = str(CreateTable(table, if_not_exists=True).compile(engine))
            conn.execute(text(ddl))


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    mcp_lifespan = None
    if settings.vela_enabled:
        runtime_mcp, runtime_mcp_app = create_wave_mcp_runtime()
        mcp_runtime_proxy.target = runtime_mcp_app
        mcp_runtime_proxy.disabled = False
        mcp_lifespan = runtime_mcp.session_manager.run()
        await mcp_lifespan.__aenter__()
    else:
        mcp_runtime_proxy.target = None
        mcp_runtime_proxy.disabled = True
    ensure_data_dirs()
    _create_base_tables(engine)
    ensure_workspace_schema(engine)
    ensure_training_jobs_schema(engine)
    ensure_saved_workflows_schema(engine)
    ensure_project_collaborators_schema(engine)
    ensure_project_preview_schema(engine)
    ensure_project_trash_schema(engine)
    ensure_tier_schema(engine)
    ensure_system_logs_schema(engine)
    ensure_project_versions_schema(engine)
    ensure_datasets_schema(engine)
    ensure_dataset_images_schema(engine)
    ensure_annotation_tasks_schema(engine)
    ensure_user_preferences_schema(engine)
    ensure_marketplace_schema(engine)
    ensure_resource_files_schema(engine)
    ensure_deploy_api_keys_schema(engine)
    ensure_user_lockout_schema(engine)
    ensure_billing_schema(engine)
    ensure_vela_schema(engine)
    # 配置数据库日志持久化
    if settings.log_db_enabled:
        configure_db_logging(SessionLocal, db_models.SystemLog)
        # P2-4: 启动时清理过期数据库日志
        try:
            from datetime import datetime, timedelta, timezone

            cutoff = datetime.now(timezone.utc) - timedelta(
                days=settings.log_db_retention_days
            )
            db = SessionLocal()
            try:
                db.query(db_models.SystemLog).filter(
                    db_models.SystemLog.created_at < cutoff
                ).delete()
                db.commit()
            except Exception:
                db.rollback()
            finally:
                db.close()
        except Exception:
            pass
    # 启动后台云作业同步 worker (Phase 3)
    from app.tasks.job_sync_worker import start_sync_worker, stop_sync_worker

    sync_interval = float(
        getattr(settings, "wave_job_sync_interval_seconds", None) or 30
    )
    if not settings.wave_local_only:
        start_sync_worker(interval_seconds=sync_interval)

    # 启动训练 Agent auto-runner (Phase 4)
    from app.tasks.training_agent_worker import (
        start_training_agent,
        stop_training_agent,
    )

    start_training_agent()

    logger.info(
        "app_started",
        database=_db_type_label(settings.database_url),
        log_file_enabled=settings.log_file_enabled,
        log_db_enabled=settings.log_db_enabled,
        training_agent=bool(settings.job_agent_secret),
    )
    try:
        yield
    finally:
        # 停止后台 worker
        stop_training_agent()
        stop_sync_worker()
        # 停止 DB 日志写入线程
        get_db_log_handler().stop()
        if mcp_lifespan is not None:
            await mcp_lifespan.__aexit__(None, None, None)
        mcp_runtime_proxy.target = None
        logger.info("app_stopping")


app = FastAPI(
    title=("WAVE-client API" if get_settings().wave_local_only else "WAVE-cloud API"),
    lifespan=lifespan,
)
app.mount("/api/v1/mcp", mcp_runtime_proxy, name="wave-mcp")

# CORS — 生产环境应配置 CORS_ORIGINS
settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Rate limiting
app.add_middleware(RateLimitMiddleware)
app.add_middleware(LocalOnlyPolicyMiddleware)

# 静态资源与 JSON 响应压缩（≥1KB 响应启用 gzip）
app.add_middleware(GZipMiddleware, minimum_size=1000)


# 文件上传大小限制
@app.middleware("http")
async def enforce_upload_size_limit(request: Request, call_next):
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            size = int(content_length)
            if size > settings.max_upload_size_bytes:
                return JSONResponse(
                    status_code=413,
                    content={
                        "ok": False,
                        "error": f"上传文件大小超过限制 ({settings.max_upload_size_mb}MB)",
                        "max_size_mb": settings.max_upload_size_mb,
                    },
                )
        except (ValueError, TypeError):
            pass
    # P2-5: 对于分块传输（Transfer-Encoding: chunked）的请求，
    # 通过 ASGI receive 累积 body 大小，超出限制时提前终止。
    if request.headers.get(
        "transfer-encoding", ""
    ).lower() == "chunked" and request.method in ("POST", "PUT", "PATCH"):
        _limit = settings.max_upload_size_bytes
        _receive = request._receive

        async def _size_limited_receive():
            total = 0
            while True:
                message = await _receive()
                if message["type"] == "http.request":
                    total += len(message.get("body", b""))
                    if total > _limit:
                        # 消费剩余 body 避免连接残留
                        while message.get("more_body", False):
                            message = await _receive()
                        raise _UploadTooLarge()
                return message

        request._receive = _size_limited_receive
        try:
            return await call_next(request)
        except _UploadTooLarge:
            return JSONResponse(
                status_code=413,
                content={
                    "ok": False,
                    "error": f"上传文件大小超过限制 ({settings.max_upload_size_mb}MB)",
                    "max_size_mb": settings.max_upload_size_mb,
                },
            )
    return await call_next(request)


# 请求日志中间件
@app.middleware("http")
async def log_requests(request: Request, call_next):
    request_id = uuid.uuid4().hex[:16]
    start = time.time()
    # 设置请求上下文（所有后续 logger 调用自动携带 request_id / method / path）
    set_request_context(
        request_id=request_id,
        method=request.method,
        path=request.url.path,
    )
    try:
        response = await call_next(request)
    except Exception:
        logger.exception(
            "unhandled_exception", method=request.method, path=request.url.path
        )
        raise
    else:
        elapsed = time.time() - start
        path = request.url.path
        if path not in _NOISY_PATHS or response.status_code >= 400:
            logger.info(
                "request_completed",
                method=request.method,
                path=path,
                status=response.status_code,
                elapsed_ms=round(elapsed * 1000, 1),
            )
        response.headers["X-Request-ID"] = request_id
        return response
    finally:
        clear_request_context()


# 全局异常处理
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    logger.warning("validation_error", path=request.url.path, errors=exc.errors())
    return JSONResponse(
        status_code=422,
        content=jsonable_encoder(
            {"ok": False, "error": "validation_error", "details": exc.errors()}
        ),
    )


@app.exception_handler(TierRequiredError)
async def tier_required_handler(_request: Request, exc: TierRequiredError):
    return JSONResponse(
        status_code=402,
        content={
            "ok": False,
            "error": "tier_required",
            "code": "TIER_REQUIRED",
            "data": {
                "required": exc.required,
                "current": exc.current,
                "upgrade_url": exc.upgrade_url,
            },
        },
    )


@app.exception_handler(FeatureNotEnabledError)
async def feature_not_enabled_handler(_request: Request, exc: FeatureNotEnabledError):
    return JSONResponse(
        status_code=403,
        content={
            "ok": False,
            "error": "feature_not_enabled",
            "code": "FEATURE_NOT_ENABLED",
            "data": {"feature": exc.feature},
        },
    )


@app.exception_handler(TierDowngradeBlockedError)
async def tier_downgrade_blocked_handler(
    _request: Request, exc: TierDowngradeBlockedError
):
    return JSONResponse(
        status_code=409,
        content={
            "ok": False,
            "error": "tier_downgrade_blocked",
            "code": "TIER_DOWNGRADE_BLOCKED",
            "data": {"blockers": exc.blockers},
        },
    )


@app.exception_handler(Exception)
async def general_exception_handler(request: Request, exc: Exception):
    logger.exception("unhandled_exception", path=request.url.path)
    return JSONResponse(
        status_code=500,
        content={"ok": False, "error": "internal_server_error"},
    )


# 路由挂载
# 所有 API 路由注册到此路由器，同时挂载到 /api (向后兼容) 和 /api/v1 (版本化)
def _register_routes(router: APIRouter) -> None:
    router.include_router(auth.router, prefix="/auth", tags=["auth"])
    router.include_router(datasets.router, prefix="/datasets", tags=["datasets"])
    router.include_router(
        datasets_bulk.router, prefix="/datasets", tags=["datasets-bulk"]
    )
    router.include_router(
        datasets_analytics.router, prefix="/datasets", tags=["datasets-analytics"]
    )
    router.include_router(models.router, prefix="/models", tags=["models"])
    router.include_router(detect.router, tags=["detect"])
    router.include_router(train.router, prefix="/train", tags=["train"])
    router.include_router(jobs.router, prefix="/jobs", tags=["jobs"])
    router.include_router(editor.router, prefix="/model", tags=["model"])
    router.include_router(media.router, prefix="/media", tags=["media"])
    router.include_router(copilot.router, prefix="/agent", tags=["agent"])
    router.include_router(agent_tokens.router, prefix="/agent", tags=["agent-tokens"])
    router.include_router(
        copilot.router,
        prefix="/copilot",
        tags=["copilot-compat"],
        deprecated=True,
    )
    router.include_router(compute.router, prefix="/compute", tags=["compute"])
    router.include_router(task_specs.router, tags=["task-specs"])
    router.include_router(pipelines.router, tags=["pipelines"])
    router.include_router(
        preferences.router, prefix="/preferences", tags=["preferences"]
    )
    router.include_router(
        resource_files.router, prefix="/resource-files", tags=["resource-files"]
    )
    router.include_router(workspaces.router, prefix="/workspaces", tags=["workspaces"])
    router.include_router(trash.router, prefix="/workspaces", tags=["trash"])
    router.include_router(activity.router, prefix="/activity", tags=["activity"])
    router.include_router(logs.router, prefix="/logs", tags=["logs"])
    router.include_router(
        marketplace.router, prefix="/marketplace", tags=["marketplace"]
    )
    router.include_router(workflows_api.router, prefix="/workflows", tags=["workflows"])
    router.include_router(
        workflow_runs.router, prefix="/workflows", tags=["workflow-runs"]
    )
    router.include_router(
        projects.router,
        prefix="/workspaces/{workspace_slug}/projects",
        tags=["projects"],
    )
    router.include_router(
        versions.router,
        prefix="/workspaces/{workspace_slug}/projects",
        tags=["versions"],
    )
    router.include_router(
        teams.router, prefix="/workspaces/{workspace_slug}/teams", tags=["teams"]
    )
    router.include_router(
        custom_roles.router, prefix="/workspaces/{workspace_slug}/roles", tags=["roles"]
    )
    router.include_router(deploy.router, prefix="/deploy", tags=["deploy"])


# 向后兼容路径
api = APIRouter(prefix="/api")
_register_routes(api)
app.include_router(api)

# 版本化 API 路径（推荐使用）
api_v1 = APIRouter(prefix="/api/v1")
_register_routes(api_v1)
app.include_router(api_v1)


@app.get("/health")
def health() -> dict:
    """Health check with dependency verification.

    Returns 200 if healthy, 503 if any hard dependency fails.
    Checks: database (hard), OBS (soft — optional), external deps (soft).
    """
    current_settings = get_settings()
    result: dict[str, Any] = {
        "ok": True,
        "edition": current_settings.wave_edition,
        "local_only": current_settings.wave_local_only,
        "checks": {},
    }

    # Database check (hard dependency — 503 on failure)
    try:
        db = SessionLocal()
        db.execute(text("SELECT 1"))
        db.close()
        result["checks"]["database"] = "ok"
    except Exception as exc:
        result["ok"] = False
        result["checks"]["database"] = {"status": "error", "error": str(exc)}

    # OBS check (soft dependency — non-blocking, only if configured)
    try:
        from app.services.obs import obs_bucket_name, obs_configured

        if obs_configured():
            result["checks"]["obs"] = {"configured": True, "bucket": obs_bucket_name()}
        else:
            result["checks"]["obs"] = {"configured": False}
    except Exception as exc:
        result["checks"]["obs"] = {
            "configured": True,
            "status": "error",
            "error": str(exc),
        }

    # P2-6: External dependency health from graceful degradation tracker
    try:
        from app.services.graceful import all_dependency_statuses

        ext_status = all_dependency_statuses()
        if ext_status:
            degraded = {
                dep: info
                for dep, info in ext_status.items()
                if info.get("status") != "healthy"
            }
            result["checks"]["external_dependencies"] = {
                "total": len(ext_status),
                "degraded": len(degraded),
                "details": ext_status,
            }
    except Exception:
        pass

    status_code = 200 if result["ok"] else 503
    return JSONResponse(content=result, status_code=status_code)


# Serve frontend SPA from the static/dist directory (built into the Docker image)
_static_dir = os.path.join(os.path.dirname(__file__), "..", "static", "dist")
logger.info(f"Static dir: {_static_dir} exists={os.path.isdir(_static_dir)}")
if os.path.isdir(_static_dir):
    # hashed 静态资源（/assets/**）可长缓存：文件名带内容哈希，更新后 URL 变化。
    # starlette 0.41 的 StaticFiles 不支持 headers 参数，用子类补 Cache-Control。
    class _ImmutableAssets(StaticFiles):
        def file_response(self, full_path, stat_result, scope, status_code=200):
            resp = super().file_response(full_path, stat_result, scope, status_code)
            resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
            return resp

    _assets_dir = os.path.join(_static_dir, "assets")
    if os.path.isdir(_assets_dir):
        app.mount(
            "/assets",
            _ImmutableAssets(directory=_assets_dir),
            name="static-assets",
        )
    app.mount("/", SPAStaticFiles(directory=_static_dir, html=True), name="static")
else:
    logger.warning(f"Static directory not found: {_static_dir}")

# Socket.IO 与 FastAPI 合并 ASGI；生产/Docker 使用 uvicorn app.main:asgi_app
asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)

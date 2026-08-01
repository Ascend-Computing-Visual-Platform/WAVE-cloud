from __future__ import annotations

import logging
import os
import time
import uuid
import warnings
from contextlib import asynccontextmanager

import socketio
from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app import db_models  # noqa: F401
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.db_migrate import (
    ensure_dataset_images_schema,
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
    ensure_user_preferences_schema,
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
from app.realtime import sio  # noqa: F401 — registers socket event handlers
from app.routers import (
    activity,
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
from app.agent.api import router as agent_router
from app.storage_local import ensure_data_dirs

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


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_data_dirs()
    Base.metadata.create_all(bind=engine)
    ensure_workspace_schema(engine)
    ensure_training_jobs_schema(engine)
    ensure_saved_workflows_schema(engine)
    ensure_project_collaborators_schema(engine)
    ensure_project_preview_schema(engine)
    ensure_project_trash_schema(engine)
    ensure_tier_schema(engine)
    ensure_system_logs_schema(engine)
    ensure_project_versions_schema(engine)
    ensure_dataset_images_schema(engine)
    ensure_user_preferences_schema(engine)
    ensure_marketplace_schema(engine)
    ensure_resource_files_schema(engine)
    from app.services.shared_test_user import ensure_shared_test_user
    from app.services.user_cloud_credentials import (
        import_shared_test_user_obs_credentials,
    )

    with SessionLocal() as db:
        startup_settings = get_settings()
        shared_test_user = ensure_shared_test_user(db, startup_settings)
        if shared_test_user:
            credential = import_shared_test_user_obs_credentials(
                db, shared_test_user, startup_settings
            )
            logger.info(
                "shared_test_user_ready",
                username=shared_test_user.username,
                obs_credentials_bound=credential is not None,
            )
    # 配置数据库日志持久化
    settings = get_settings()
    if settings.log_db_enabled:
        configure_db_logging(SessionLocal, db_models.SystemLog)
    # 启动后台云作业同步 worker (Phase 3)
    from app.tasks.job_sync_worker import start_sync_worker, stop_sync_worker

    sync_interval = float(
        getattr(settings, "wave_job_sync_interval_seconds", None) or 30
    )
    start_sync_worker(interval_seconds=sync_interval)
    logger.info(
        "app_started",
        database_url=settings.database_url.split("@")[-1],
        log_file_enabled=settings.log_file_enabled,
        log_db_enabled=settings.log_db_enabled,
    )
    yield
    # 停止后台 worker
    stop_sync_worker()
    # 停止 DB 日志写入线程
    get_db_log_handler().stop()
    logger.info("app_stopping")


app = FastAPI(title="WAVE-cloud API", lifespan=lifespan)

# CORS — 生产环境应配置 CORS_ORIGINS
settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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
        content={"ok": False, "error": "validation_error", "details": exc.errors()},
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
api = APIRouter(prefix="/api")
api.include_router(auth.router, prefix="/auth", tags=["auth"])
api.include_router(datasets.router, prefix="/datasets", tags=["datasets"])
api.include_router(datasets_bulk.router, prefix="/datasets", tags=["datasets-bulk"])
api.include_router(
    datasets_analytics.router, prefix="/datasets", tags=["datasets-analytics"]
)
api.include_router(models.router, prefix="/models", tags=["models"])
api.include_router(detect.router, tags=["detect"])
api.include_router(train.router, prefix="/train", tags=["train"])
api.include_router(jobs.router, prefix="/jobs", tags=["jobs"])
api.include_router(editor.router, prefix="/model", tags=["model"])
api.include_router(media.router, prefix="/media", tags=["media"])
api.include_router(agent_router, prefix="/agent", tags=["agent"])
api.include_router(copilot.router, prefix="/copilot", tags=["copilot"])
api.include_router(compute.router, prefix="/compute", tags=["compute"])
api.include_router(task_specs.router, tags=["task-specs"])
api.include_router(pipelines.router, tags=["pipelines"])
api.include_router(preferences.router, prefix="/preferences", tags=["preferences"])
api.include_router(
    resource_files.router, prefix="/resource-files", tags=["resource-files"]
)
api.include_router(workspaces.router, prefix="/workspaces", tags=["workspaces"])
api.include_router(trash.router, prefix="/workspaces", tags=["trash"])
api.include_router(activity.router, prefix="/activity", tags=["activity"])
api.include_router(logs.router, prefix="/logs", tags=["logs"])
api.include_router(marketplace.router, prefix="/marketplace", tags=["marketplace"])
api.include_router(workflows_api.router, prefix="/workflows", tags=["workflows"])
api.include_router(workflow_runs.router, prefix="/workflows", tags=["workflow-runs"])
api.include_router(
    projects.router, prefix="/workspaces/{workspace_slug}/projects", tags=["projects"]
)
api.include_router(
    versions.router, prefix="/workspaces/{workspace_slug}/projects", tags=["versions"]
)
api.include_router(
    teams.router, prefix="/workspaces/{workspace_slug}/teams", tags=["teams"]
)
api.include_router(
    custom_roles.router, prefix="/workspaces/{workspace_slug}/roles", tags=["roles"]
)
api.include_router(deploy.router, prefix="/deploy", tags=["deploy"])
app.include_router(api)


@app.get("/health")
def health() -> dict:
    return {"ok": True}


# Serve frontend SPA from the static/dist directory (built into the Docker image)
_static_dir = os.path.join(os.path.dirname(__file__), "..", "static", "dist")
logger.info(f"Static dir: {_static_dir} exists={os.path.isdir(_static_dir)}")
if os.path.isdir(_static_dir):
    app.mount("/", StaticFiles(directory=_static_dir, html=True), name="static")
else:
    logger.warning(f"Static directory not found: {_static_dir}")

# Socket.IO 与 FastAPI 合并 ASGI；生产/Docker 使用 uvicorn app.main:asgi_app
asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)

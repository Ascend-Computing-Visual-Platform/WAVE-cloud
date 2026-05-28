from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager

import socketio
from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import db_models  # noqa: F401
from app.config import get_settings
from app.database import Base, engine
from app.db_migrate import (
    ensure_project_collaborators_schema,
    ensure_project_preview_schema,
    ensure_saved_workflows_schema,
    ensure_tier_schema,
    ensure_training_jobs_schema,
    ensure_workspace_schema,
)
from app.logging import get_logger, init_logging
from app.realtime import sio  # noqa: F401 — registers socket event handlers
from app.routers import (
    activity,
    auth,
    copilot,
    custom_roles,
    datasets,
    deploy,
    detect,
    editor,
    jobs,
    media,
    models,
    projects,
    train,
    workflows_api,
    teams,
    workspaces,
)
from app.services.tier_errors import (
    FeatureNotEnabledError,
    TierDowngradeBlockedError,
    TierRequiredError,
)
from app.storage_local import ensure_data_dirs

# 初始化结构化日志
init_logging(get_settings().log_level)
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
    ensure_tier_schema(engine)
    logger.info("app_started", database_url=get_settings().database_url.split("@")[-1])
    yield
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
    start = time.time()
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
        return response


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
api.include_router(models.router, prefix="/models", tags=["models"])
api.include_router(detect.router, tags=["detect"])
api.include_router(train.router, prefix="/train", tags=["train"])
api.include_router(jobs.router, prefix="/jobs", tags=["jobs"])
api.include_router(editor.router, prefix="/model", tags=["model"])
api.include_router(media.router, prefix="/media", tags=["media"])
api.include_router(copilot.router, prefix="/copilot", tags=["copilot"])
api.include_router(workspaces.router, prefix="/workspaces", tags=["workspaces"])
api.include_router(activity.router, prefix="/activity", tags=["activity"])
api.include_router(workflows_api.router, prefix="/workflows", tags=["workflows"])
api.include_router(
    projects.router, prefix="/workspaces/{workspace_slug}/projects", tags=["projects"]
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


# Socket.IO 与 FastAPI 合并 ASGI；生产/Docker 使用 uvicorn app.main:asgi_app
asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)

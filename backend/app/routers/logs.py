"""系统日志查询 API — 查询持久化日志 + 接收前端错误上报。"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import SystemLog, User
from app.dependencies import get_current_user
from app.logging import get_logger

router = APIRouter()
logger = get_logger("app.routers.logs")


# ---------------------------------------------------------------------------
# 响应模型
# ---------------------------------------------------------------------------

class LogEntry(BaseModel):
    id: int
    level: str
    logger_name: str
    event: str
    message: str
    extra: dict | None = None
    user_id: int | None = None
    request_id: str | None = None
    request_method: str | None = None
    request_path: str | None = None
    status_code: int | None = None
    source: str
    created_at: str


class LogListResponse(BaseModel):
    items: list[LogEntry]
    total: int
    page: int
    page_size: int


class LogStatsResponse(BaseModel):
    total: int
    by_level: dict[str, int]
    by_source: dict[str, int]
    recent_error_count_24h: int


# ---------------------------------------------------------------------------
# 前端日志上报
# ---------------------------------------------------------------------------

class FrontendLogPayload(BaseModel):
    level: Literal["ERROR", "WARNING", "INFO"] = "ERROR"
    event: str
    message: str
    url: str | None = None
    user_agent: str | None = None
    stack: str | None = None
    component_stack: str | None = None
    extra: dict | None = None


@router.post("/report")
def report_frontend_log(
    payload: FrontendLogPayload,
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """前端错误上报接口 — 无需登录即可调用（客户端错误可能发生在登录前）。"""
    extra_data = payload.extra or {}
    if payload.url:
        extra_data["url"] = payload.url
    if payload.user_agent:
        extra_data["user_agent"] = payload.user_agent
    if payload.stack:
        extra_data["stack"] = payload.stack
    if payload.component_stack:
        extra_data["component_stack"] = payload.component_stack

    entry = SystemLog(
        level=payload.level,
        logger_name="frontend",
        event=payload.event,
        message=payload.message,
        extra_json=json.dumps(extra_data, ensure_ascii=False) if extra_data else None,
        source="frontend",
    )
    db.add(entry)
    db.commit()

    logger.info(
        "frontend_log_received",
        log_level=payload.level,
        log_event=payload.event,
        url=payload.url,
    )
    return {"ok": True}


# ---------------------------------------------------------------------------
# 日志查询（需登录）
# ---------------------------------------------------------------------------

@router.get("/")
def list_logs(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    level: Annotated[str | None, Query(description="按级别过滤: WARNING|ERROR|CRITICAL")] = None,
    source: Annotated[str | None, Query(description="按来源过滤: backend|frontend")] = None,
    logger_name: Annotated[str | None, Query(description="按 logger 名称过滤")] = None,
    q: Annotated[str | None, Query(description="全文搜索（event/message）")] = None,
    start_time: Annotated[str | None, Query(description="起始时间 ISO8601")] = None,
    end_time: Annotated[str | None, Query(description="结束时间 ISO8601")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 50,
) -> dict:
    """查询系统日志 — 支持按级别、来源、时间范围、关键字过滤。"""
    stmt = select(SystemLog)
    count_stmt = select(func.count(SystemLog.id))

    # 应用过滤条件
    filters = []
    if level:
        filters.append(SystemLog.level == level.upper())
    if source:
        filters.append(SystemLog.source == source)
    if logger_name:
        filters.append(SystemLog.logger_name.contains(logger_name))
    if q:
        q_pattern = f"%{q}%"
        filters.append(
            (SystemLog.event.contains(q)) | (SystemLog.message.contains(q))
        )
    if start_time:
        try:
            st = datetime.fromisoformat(start_time)
            filters.append(SystemLog.created_at >= st)
        except ValueError:
            pass
    if end_time:
        try:
            et = datetime.fromisoformat(end_time)
            filters.append(SystemLog.created_at <= et)
        except ValueError:
            pass

    for f in filters:
        stmt = stmt.where(f)
        count_stmt = count_stmt.where(f)

    total = db.execute(count_stmt).scalar() or 0

    stmt = (
        stmt.order_by(SystemLog.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    rows = db.execute(stmt).scalars().all()

    items = []
    for r in rows:
        extra = None
        if r.extra_json:
            try:
                extra = json.loads(r.extra_json)
            except (json.JSONDecodeError, TypeError):
                extra = None
        items.append(
            LogEntry(
                id=r.id,
                level=r.level,
                logger_name=r.logger_name,
                event=r.event,
                message=r.message,
                extra=extra,
                user_id=r.user_id,
                request_id=r.request_id,
                request_method=r.request_method,
                request_path=r.request_path,
                status_code=r.status_code,
                source=r.source,
                created_at=r.created_at.isoformat() if r.created_at else "",
            )
        )

    return {
        "ok": True,
        "data": LogListResponse(
            items=items, total=total, page=page, page_size=page_size
        ).model_dump(),
    }


@router.get("/stats")
def log_stats(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """日志统计概览 — 按级别/来源分组计数 + 最近 24h 错误数。"""
    now = datetime.now(timezone.utc)
    yesterday = now - timedelta(hours=24)

    # 按级别分组
    level_rows = (
        db.execute(
            select(SystemLog.level, func.count(SystemLog.id)).group_by(SystemLog.level)
        )
        .all()
    )
    by_level = {row[0]: row[1] for row in level_rows}

    # 按来源分组
    source_rows = (
        db.execute(
            select(SystemLog.source, func.count(SystemLog.id)).group_by(SystemLog.source)
        )
        .all()
    )
    by_source = {row[0]: row[1] for row in source_rows}

    # 最近 24h 错误数
    recent_errors = (
        db.execute(
            select(func.count(SystemLog.id)).where(
                SystemLog.level.in_(["ERROR", "CRITICAL"]),
                SystemLog.created_at >= yesterday,
            )
        ).scalar()
        or 0
    )

    total = db.execute(select(func.count(SystemLog.id))).scalar() or 0

    return {
        "ok": True,
        "data": LogStatsResponse(
            total=total,
            by_level=by_level,
            by_source=by_source,
            recent_error_count_24h=recent_errors,
        ).model_dump(),
    }


@router.delete("/cleanup")
def cleanup_logs(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    days: Annotated[int, Query(ge=1, le=365)] = 90,
) -> dict:
    """清理指定天数之前的日志记录。"""
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    deleted = (
        db.execute(
            select(func.count(SystemLog.id)).where(SystemLog.created_at < cutoff)
        ).scalar()
        or 0
    )
    # 批量删除
    from sqlalchemy import delete

    db.execute(delete(SystemLog).where(SystemLog.created_at < cutoff))
    db.commit()

    logger.info("log_cleanup", deleted_count=deleted, cutoff_days=days)
    return {"ok": True, "data": {"deleted": deleted}}

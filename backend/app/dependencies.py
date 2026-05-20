from __future__ import annotations

from typing import Annotated

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.auth_utils import decode_token_safe
from app.config import get_settings
from app.database import get_db
from app.db_models import Project, User
from app.routers._workspace_utils import get_project_in_workspace, get_workspace_by_slug
from app.services.permission_resolver import perm_at_least, resolve_project_permission


def get_current_user(
    db: Annotated[Session, Depends(get_db)],
    authorization: Annotated[str | None, Header()] = None,
) -> User:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="未登录")
    token = authorization.split(" ", 1)[1].strip()
    payload = decode_token_safe(token)
    if not payload or "sub" not in payload:
        raise HTTPException(status_code=401, detail="无效令牌")
    try:
        uid = int(payload["sub"])
    except (TypeError, ValueError):
        raise HTTPException(status_code=401, detail="无效令牌")
    user = db.get(User, uid)
    if not user:
        raise HTTPException(status_code=401, detail="用户不存在")
    return user


def verify_job_agent(
    authorization: Annotated[str | None, Header()] = None,
    x_agent_token: Annotated[str | None, Header(alias="X-Agent-Token")] = None,
) -> None:
    """Agent 上报：优先 X-Agent-Token；未配置 JOB_AGENT_SECRET 时允许 Bearer JWT（仅开发）。"""
    settings = get_settings()
    secret = (settings.job_agent_secret or "").strip()
    if secret:
        if x_agent_token and x_agent_token.strip() == secret:
            return
        raise HTTPException(status_code=401, detail="无效 Agent 令牌")
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        if decode_token_safe(token):
            return
    raise HTTPException(
        status_code=401,
        detail="需要配置 JOB_AGENT_SECRET 并提供 X-Agent-Token",
    )


def _require_project_with_perm(
    workspace_slug: str,
    project_slug: str,
    min_perm: str,
    db: Session,
    user: User,
) -> Project:
    ws = get_workspace_by_slug(db, workspace_slug)
    project = get_project_in_workspace(db, ws.id, project_slug)
    effective = resolve_project_permission(db, user.id, project.id)
    if not perm_at_least(effective, min_perm):
        raise HTTPException(status_code=403, detail="权限不足")
    return project


def require_project_read(
    workspace_slug: str,
    project_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> Project:
    return _require_project_with_perm(workspace_slug, project_slug, "read", db, user)


def require_project_write(
    workspace_slug: str,
    project_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> Project:
    return _require_project_with_perm(workspace_slug, project_slug, "write", db, user)


def require_project_admin(
    workspace_slug: str,
    project_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> Project:
    return _require_project_with_perm(workspace_slug, project_slug, "admin", db, user)

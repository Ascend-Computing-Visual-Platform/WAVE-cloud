"""JWT-authenticated management API for external WAVE Agent PATs."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import User, Workspace
from app.dependencies import get_current_user
from app.services.agent_tokens import (
    DEFAULT_AGENT_SCOPES,
    AgentTokenError,
    create_agent_token,
    list_agent_tokens,
    revoke_agent_token,
    rotate_agent_token,
    token_public_dict,
)
from app.vela.feature import require_vela_enabled

router = APIRouter(dependencies=[Depends(require_vela_enabled)])


class AgentTokenCreateBody(BaseModel):
    workspace: str
    label: str = Field(default="WAVE Agent", min_length=1, max_length=128)
    scopes: list[str] = Field(default_factory=lambda: sorted(DEFAULT_AGENT_SCOPES))
    expires_in_days: int | None = Field(default=90, ge=1, le=365)


class AgentTokenRotateBody(BaseModel):
    workspace: str
    expires_in_days: int | None = Field(default=90, ge=1, le=365)


def _workspace(db: Session, ref: str) -> Workspace:
    query = select(Workspace)
    if ref.isdigit():
        query = query.where(Workspace.id == int(ref))
    else:
        query = query.where(Workspace.slug == ref)
    workspace = db.execute(query).scalar_one_or_none()
    if not workspace:
        raise HTTPException(status_code=404, detail="工作区不存在")
    return workspace


def _error(exc: AgentTokenError) -> HTTPException:
    message = str(exc)
    status = 404 if "不存在" in message else 422
    return HTTPException(status_code=status, detail=message)


@router.get("/tokens")
def get_tokens(
    workspace: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = _workspace(db, workspace)
    try:
        items = list_agent_tokens(db, user_id=user.id, workspace_id=row.id)
    except AgentTokenError as exc:
        raise _error(exc) from exc
    return {"ok": True, "data": {"items": items, "count": len(items)}}


@router.post("/tokens")
def post_token(
    body: AgentTokenCreateBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    workspace = _workspace(db, body.workspace)
    try:
        created = create_agent_token(
            db,
            user_id=user.id,
            workspace_id=workspace.id,
            label=body.label,
            scopes=frozenset(body.scopes),
            expires_in_days=body.expires_in_days,
        )
    except AgentTokenError as exc:
        raise _error(exc) from exc
    return {
        "ok": True,
        "data": token_public_dict(created.row, plaintext=created.plaintext),
    }


@router.post("/tokens/{token_id}/rotate")
def rotate_token(
    token_id: str,
    body: AgentTokenRotateBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    workspace = _workspace(db, body.workspace)
    try:
        created = rotate_agent_token(
            db,
            user_id=user.id,
            workspace_id=workspace.id,
            token_id=token_id,
            expires_in_days=body.expires_in_days,
        )
    except AgentTokenError as exc:
        raise _error(exc) from exc
    return {
        "ok": True,
        "data": token_public_dict(created.row, plaintext=created.plaintext),
    }


@router.delete("/tokens/{token_id}")
def delete_token(
    token_id: str,
    workspace: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = _workspace(db, workspace)
    try:
        revoked = revoke_agent_token(
            db, user_id=user.id, workspace_id=row.id, token_id=token_id
        )
    except AgentTokenError as exc:
        raise _error(exc) from exc
    return {"ok": True, "data": token_public_dict(revoked)}

"""Scoped, revocable PAT lifecycle for external WAVE Agent clients."""

from __future__ import annotations

import hashlib
import hmac
import json
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import AgentAuditEvent, AgentToken, Workspace
from app.services.permission_resolver import get_workspace_member
from app.vela.redaction import redact

VALID_AGENT_SCOPES = frozenset(
    {
        "agent:read",
        "agent:write",
        "training:read",
        "training:create",
        "deployment:read",
        "deployment:create",
    }
)
DEFAULT_AGENT_SCOPES = frozenset({"agent:read", "training:read", "deployment:read"})


class AgentTokenError(ValueError):
    pass


@dataclass(frozen=True)
class CreatedAgentToken:
    row: AgentToken
    plaintext: str


@dataclass(frozen=True)
class AuthenticatedAgentToken:
    token_id: str
    user_id: int
    workspace_id: int
    scopes: frozenset[str]


def hash_agent_token(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime | None) -> datetime | None:
    if value is None or value.tzinfo is not None:
        return value
    return value.replace(tzinfo=timezone.utc)


def _authorize_workspace(db: Session, workspace_id: int, user_id: int) -> Workspace:
    workspace = db.get(Workspace, workspace_id)
    if not workspace:
        raise AgentTokenError("工作区不存在")
    member = get_workspace_member(db, workspace.id, user_id)
    if workspace.owner_id != user_id and member is None:
        raise AgentTokenError("工作区不存在")
    return workspace


def _validate_scopes(scopes: set[str] | frozenset[str]) -> frozenset[str]:
    normalized = frozenset(str(scope).strip() for scope in scopes if str(scope).strip())
    if not normalized:
        raise AgentTokenError("至少选择一个作用域")
    invalid = normalized.difference(VALID_AGENT_SCOPES)
    if invalid:
        raise AgentTokenError(f"不支持的作用域：{', '.join(sorted(invalid))}")
    if (
        any(scope.endswith(":create") for scope in normalized)
        and "agent:write" not in normalized
    ):
        raise AgentTokenError("创建作用域必须同时包含 agent:write")
    return normalized


def _audit(
    db: Session,
    *,
    user_id: int,
    workspace_id: int,
    action: str,
    token_id: str,
    detail: dict | None = None,
) -> None:
    db.add(
        AgentAuditEvent(
            owner_id=user_id,
            workspace_id=workspace_id,
            actor_kind="builtin",
            action=action,
            resource_kind="agent_token",
            resource_id=token_id,
            risk_tier=(
                3 if action in {"agent_token.rotate", "agent_token.revoke"} else 1
            ),
            success=1,
            detail_json=(
                json.dumps(redact(detail), ensure_ascii=False) if detail else None
            ),
        )
    )


def create_agent_token(
    db: Session,
    *,
    user_id: int,
    workspace_id: int,
    label: str,
    scopes: set[str] | frozenset[str] = DEFAULT_AGENT_SCOPES,
    expires_in_days: int | None = 90,
    rotated_from_id: str | None = None,
) -> CreatedAgentToken:
    _authorize_workspace(db, workspace_id, user_id)
    normalized_scopes = _validate_scopes(scopes)
    clean_label = label.strip()
    if not clean_label or len(clean_label) > 128:
        raise AgentTokenError("Token 名称长度必须为 1 到 128")
    if expires_in_days is not None and not 1 <= expires_in_days <= 365:
        raise AgentTokenError("有效期必须为 1 到 365 天")
    prefix_id = secrets.token_urlsafe(6).replace("-", "").replace("_", "")[:8]
    plaintext = f"wave_pat_{prefix_id}_{secrets.token_urlsafe(32)}"
    row = AgentToken(
        owner_id=user_id,
        workspace_id=workspace_id,
        label=clean_label,
        token_prefix=f"wave_pat_{prefix_id}",
        token_hash=hash_agent_token(plaintext),
        scopes_json=json.dumps(sorted(normalized_scopes)),
        rotated_from_id=rotated_from_id,
        expires_at=(
            _now() + timedelta(days=expires_in_days)
            if expires_in_days is not None
            else None
        ),
    )
    db.add(row)
    db.flush()
    _audit(
        db,
        user_id=user_id,
        workspace_id=workspace_id,
        action="agent_token.create",
        token_id=row.id,
        detail={
            "scopes": sorted(normalized_scopes),
            "expires_in_days": expires_in_days,
        },
    )
    db.commit()
    db.refresh(row)
    return CreatedAgentToken(row=row, plaintext=plaintext)


def token_public_dict(row: AgentToken, *, plaintext: str | None = None) -> dict:
    value = {
        "id": row.id,
        "workspace_id": row.workspace_id,
        "label": row.label,
        "prefix": row.token_prefix,
        "scopes": _json_scopes(row.scopes_json),
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "expires_at": row.expires_at.isoformat() if row.expires_at else None,
        "revoked_at": row.revoked_at.isoformat() if row.revoked_at else None,
        "last_used_at": row.last_used_at.isoformat() if row.last_used_at else None,
        "active": row.revoked_at is None
        and (_aware(row.expires_at) is None or _aware(row.expires_at) > _now()),
    }
    if plaintext is not None:
        value["token"] = plaintext
        value["token_display"] = "once"
    return value


def _json_scopes(raw: str) -> list[str]:
    try:
        value = json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return []
    return [str(item) for item in value] if isinstance(value, list) else []


def list_agent_tokens(db: Session, *, user_id: int, workspace_id: int) -> list[dict]:
    _authorize_workspace(db, workspace_id, user_id)
    rows = list(
        db.execute(
            select(AgentToken)
            .where(
                AgentToken.owner_id == user_id,
                AgentToken.workspace_id == workspace_id,
            )
            .order_by(AgentToken.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [token_public_dict(row) for row in rows]


def revoke_agent_token(
    db: Session, *, user_id: int, workspace_id: int, token_id: str
) -> AgentToken:
    _authorize_workspace(db, workspace_id, user_id)
    row = db.get(AgentToken, token_id)
    if not row or row.owner_id != user_id or row.workspace_id != workspace_id:
        raise AgentTokenError("Token 不存在")
    if row.revoked_at is None:
        row.revoked_at = _now()
        _audit(
            db,
            user_id=user_id,
            workspace_id=workspace_id,
            action="agent_token.revoke",
            token_id=row.id,
        )
        db.commit()
        db.refresh(row)
    return row


def rotate_agent_token(
    db: Session,
    *,
    user_id: int,
    workspace_id: int,
    token_id: str,
    expires_in_days: int | None = 90,
) -> CreatedAgentToken:
    _authorize_workspace(db, workspace_id, user_id)
    old = db.get(AgentToken, token_id)
    if not old or old.owner_id != user_id or old.workspace_id != workspace_id:
        raise AgentTokenError("Token 不存在")
    if old.revoked_at is not None:
        raise AgentTokenError("已撤销的 Token 不能轮换")
    scopes = frozenset(_json_scopes(old.scopes_json))
    old.revoked_at = _now()
    created = create_agent_token(
        db,
        user_id=user_id,
        workspace_id=workspace_id,
        label=old.label,
        scopes=scopes,
        expires_in_days=expires_in_days,
        rotated_from_id=old.id,
    )
    _audit(
        db,
        user_id=user_id,
        workspace_id=workspace_id,
        action="agent_token.rotate",
        token_id=created.row.id,
        detail={"rotated_from_id": old.id},
    )
    db.commit()
    return created


def authenticate_agent_token(
    db: Session, plaintext: str, *, touch: bool = True
) -> AuthenticatedAgentToken:
    if not plaintext.startswith("wave_pat_"):
        raise AgentTokenError("无效 WAVE Agent Token")
    parts = plaintext.split("_", 3)
    if len(parts) != 4:
        raise AgentTokenError("无效 WAVE Agent Token")
    prefix = "_".join(parts[:3])
    candidates = list(
        db.execute(select(AgentToken).where(AgentToken.token_prefix == prefix))
        .scalars()
        .all()
    )
    expected = hash_agent_token(plaintext)
    row = next(
        (
            candidate
            for candidate in candidates
            if hmac.compare_digest(candidate.token_hash, expected)
        ),
        None,
    )
    if not row or row.revoked_at is not None:
        raise AgentTokenError("无效或已撤销的 WAVE Agent Token")
    expires_at = _aware(row.expires_at)
    if expires_at is not None and expires_at <= _now():
        raise AgentTokenError("WAVE Agent Token 已过期")
    if touch:
        row.last_used_at = _now()
        db.commit()
    return AuthenticatedAgentToken(
        token_id=row.id,
        user_id=row.owner_id,
        workspace_id=row.workspace_id,
        scopes=frozenset(_json_scopes(row.scopes_json)),
    )

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import AgentToken, User, Workspace, WorkspaceMember
from app.services.agent_tokens import (
    AgentTokenError,
    authenticate_agent_token,
    create_agent_token,
    hash_agent_token,
    list_agent_tokens,
    revoke_agent_token,
    rotate_agent_token,
)


def _context(db: Session) -> tuple[User, User, Workspace]:
    owner = User(username="pat-owner", password_hash="x")
    other = User(username="pat-other", password_hash="x")
    db.add_all([owner, other])
    db.flush()
    workspace = Workspace(slug="pat-ws", display_name="PAT", owner_id=owner.id)
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=owner.id, role="owner"))
    db.commit()
    return owner, other, workspace


def test_pat_creation_hash_scope_and_one_time_plaintext(db: Session) -> None:
    owner, _, workspace = _context(db)
    created = create_agent_token(
        db,
        user_id=owner.id,
        workspace_id=workspace.id,
        label="Codex",
        scopes=frozenset({"agent:read", "training:read"}),
        expires_in_days=30,
    )
    assert created.plaintext.startswith("wave_pat_")
    assert created.row.token_hash == hash_agent_token(created.plaintext)
    assert created.plaintext not in created.row.token_hash
    listed = list_agent_tokens(db, user_id=owner.id, workspace_id=workspace.id)
    assert listed[0]["prefix"].startswith("wave_pat_")
    assert "token" not in listed[0]
    assert listed[0]["scopes"] == ["agent:read", "training:read"]


def test_pat_authentication_expiration_and_revocation(db: Session) -> None:
    owner, _, workspace = _context(db)
    created = create_agent_token(
        db,
        user_id=owner.id,
        workspace_id=workspace.id,
        label="MCP",
        scopes=frozenset({"agent:read"}),
    )
    authenticated = authenticate_agent_token(db, created.plaintext, touch=False)
    assert authenticated.user_id == owner.id
    assert authenticated.workspace_id == workspace.id

    created.row.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.commit()
    with pytest.raises(AgentTokenError, match="已过期"):
        authenticate_agent_token(db, created.plaintext)

    created.row.expires_at = datetime.now(timezone.utc) + timedelta(days=1)
    db.commit()
    revoke_agent_token(
        db,
        user_id=owner.id,
        workspace_id=workspace.id,
        token_id=created.row.id,
    )
    with pytest.raises(AgentTokenError, match="已撤销"):
        authenticate_agent_token(db, created.plaintext)


def test_pat_rotation_revokes_old_and_returns_new(db: Session) -> None:
    owner, _, workspace = _context(db)
    old = create_agent_token(
        db,
        user_id=owner.id,
        workspace_id=workspace.id,
        label="Cursor",
        scopes=frozenset({"agent:read", "agent:write", "training:create"}),
    )
    new = rotate_agent_token(
        db,
        user_id=owner.id,
        workspace_id=workspace.id,
        token_id=old.row.id,
    )
    assert new.plaintext != old.plaintext
    assert new.row.rotated_from_id == old.row.id
    with pytest.raises(AgentTokenError):
        authenticate_agent_token(db, old.plaintext)
    assert authenticate_agent_token(db, new.plaintext).token_id == new.row.id


def test_pat_workspace_and_scope_validation(db: Session) -> None:
    owner, other, workspace = _context(db)
    with pytest.raises(AgentTokenError, match="工作区不存在"):
        create_agent_token(
            db,
            user_id=other.id,
            workspace_id=workspace.id,
            label="Forbidden",
        )
    with pytest.raises(AgentTokenError, match="agent:write"):
        create_agent_token(
            db,
            user_id=owner.id,
            workspace_id=workspace.id,
            label="Bad scope",
            scopes=frozenset({"training:create"}),
        )


def test_pat_api_requires_jwt_and_returns_plaintext_once(
    client, auth_headers, db: Session
) -> None:
    user = db.execute(select(User).where(User.username == "testuser")).scalar_one()
    workspace = Workspace(slug="api-pat", display_name="API PAT", owner_id=user.id)
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner"))
    db.commit()

    assert client.get("/api/v1/agent/tokens?workspace=api-pat").status_code == 401
    created = client.post(
        "/api/v1/agent/tokens",
        headers=auth_headers,
        json={
            "workspace": "api-pat",
            "label": "Codex",
            "scopes": ["agent:read", "training:read"],
            "expires_in_days": 7,
        },
    )
    assert created.status_code == 200
    raw = created.json()["data"]["token"]
    assert raw.startswith("wave_pat_")

    listed = client.get("/api/v1/agent/tokens?workspace=api-pat", headers=auth_headers)
    assert listed.status_code == 200
    assert "token" not in listed.json()["data"]["items"][0]
    assert raw not in listed.text


def test_pat_database_never_contains_plaintext(db: Session) -> None:
    owner, _, workspace = _context(db)
    created = create_agent_token(
        db, user_id=owner.id, workspace_id=workspace.id, label="Safe"
    )
    row = db.execute(select(AgentToken)).scalar_one()
    serialized = f"{row.token_prefix} {row.token_hash} {row.scopes_json}"
    assert created.plaintext not in serialized

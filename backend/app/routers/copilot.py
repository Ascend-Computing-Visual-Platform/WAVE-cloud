"""Unified WAVE Agent API; /copilot is a compatibility alias."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.db_models import CopilotMessage, CopilotSession, Project, User, Workspace
from app.dependencies import get_current_user
from app.services import copilot_session as sess_service
from app.services.agent_gateway import (
    ALL_AGENT_SCOPES,
    AgentGatewayError,
    AgentPrincipal,
    AgentToolGateway,
)
from app.services.permission_resolver import (
    get_workspace_member,
    perm_at_least,
    resolve_project_permission,
)
from app.vela.llm import (
    VelaLlmClient,
    VelaLlmError,
    llm_model_options,
    llm_status,
    resolve_llm_config,
)
from app.vela.feature import require_vela_enabled
from app.vela.redaction import safe_error_message
from app.vela.runtime import (
    RuntimeContextError,
    WaveAgentRuntime,
    _workspace_for_session,
)
from app.vela.skills import SkillRegistry, SkillRegistryError

router = APIRouter(dependencies=[Depends(require_vela_enabled)])


class SessionCreate(BaseModel):
    goal: str | None = None
    workspace: str | None = None
    project: str | int | None = None
    provider: str | None = None
    model: str | None = None


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=8000)


class ApproveBody(BaseModel):
    action_id: str
    approved: bool
    comment: str | None = Field(default=None, max_length=1000)


class SessionRename(BaseModel):
    goal_text: str


class LlmTestBody(BaseModel):
    provider: str | None = None
    model: str | None = None


def _check_enabled() -> None:
    require_vela_enabled()


def _get_owned_session(db: Session, user: User, session_id: str) -> CopilotSession:
    session = db.get(CopilotSession, session_id)
    if not session or session.owner_id != user.id:
        raise HTTPException(status_code=404, detail="会话不存在")
    return session


def _workspace(db: Session, user: User, ref: str) -> Workspace:
    query = select(Workspace)
    if ref.isdigit():
        query = query.where(Workspace.id == int(ref))
    else:
        query = query.where(Workspace.slug == ref)
    workspace = db.execute(query).scalar_one_or_none()
    member = get_workspace_member(db, workspace.id, user.id) if workspace else None
    if not workspace or (workspace.owner_id != user.id and member is None):
        raise HTTPException(status_code=404, detail="工作区不存在")
    return workspace


def _project(db: Session, user: User, workspace: Workspace, ref: str | int) -> Project:
    query = select(Project).where(Project.workspace_id == workspace.id)
    if isinstance(ref, int) or str(ref).isdigit():
        query = query.where(Project.id == int(ref))
    else:
        query = query.where(Project.slug == str(ref))
    project = db.execute(query).scalar_one_or_none()
    if not project or not perm_at_least(
        resolve_project_permission(db, user.id, project.id), "read"
    ):
        raise HTTPException(status_code=404, detail="项目不存在")
    return project


def _runtime(session: CopilotSession) -> WaveAgentRuntime:
    return WaveAgentRuntime(
        provider=session.llm_provider,
        model=session.llm_model,
    )


def _save_approval_message(
    db: Session,
    session: CopilotSession,
    approved: bool,
    proposal_result: dict,
) -> None:
    execution = dict(proposal_result.get("execution_result") or {})
    plaintext_key = execution.pop("api_key", None)
    if plaintext_key:
        execution["api_key_display"] = "shown_in_approval_response_only"
    if approved and proposal_result.get("status") == "executed":
        if execution.get("job_id"):
            session.job_id = str(execution["job_id"])
        text = f"Proposal `{proposal_result['proposal_id']}` 已执行。" + (
            f" 训练任务：`{execution['job_id']}`，算力会话："
            f"`{execution['compute_session_id']}`。"
            if execution.get("job_id")
            else f" 部署服务：`{execution.get('id')}`。"
        )
    elif approved:
        text = f"Proposal `{proposal_result['proposal_id']}` 执行失败。"
    else:
        text = f"Proposal `{proposal_result['proposal_id']}` 已拒绝。"
    db.add(
        CopilotMessage(
            session_id=session.id,
            role="assistant",
            content_json=json.dumps(
                {
                    "text": text,
                    "skill": session.selected_skill,
                    "proposal_id": proposal_result["proposal_id"],
                    "execution_result": execution,
                },
                ensure_ascii=False,
            ),
        )
    )
    db.commit()


@router.get("/status")
def get_agent_status() -> dict:
    """Safe public status; never returns key or secret-derived metadata."""

    try:
        skills = SkillRegistry().scan()
        skill_status = "ready"
        skill_error = None
    except SkillRegistryError as exc:
        skills = []
        skill_status = "error"
        skill_error = safe_error_message(exc)
    status = llm_status()
    return {
        "ok": True,
        "data": {
            "module": "wave-agent",
            "product_name": "WAVE Agent",
            "api_version": "v1",
            "enabled": get_settings().vela_enabled,
            "skills": {
                "status": skill_status,
                "count": len(skills),
                "names": [item.name for item in skills],
                "error": skill_error,
            },
            "tools": {"total": 16, "generic_executor": "disabled"},
            "llm": {
                "configured": status["configured"],
                "provider": status["provider"],
                "model": status["model"],
            },
        },
    }


@router.get("/llm/status")
def get_llm_status(_: Annotated[User, Depends(get_current_user)]) -> dict:
    _check_enabled()
    return {"ok": True, "data": llm_status()}


@router.post("/chat", deprecated=True)
def legacy_chat(
    _: MessageCreate,
    __: Annotated[User, Depends(get_current_user)],
) -> dict:
    raise HTTPException(
        status_code=410,
        detail="旧 /agent/chat 已停用，请使用 /agent/sessions/{id}/messages。",
    )


@router.get("/llm/models")
def get_llm_models(_: Annotated[User, Depends(get_current_user)]) -> dict:
    _check_enabled()
    return {"ok": True, "data": llm_model_options()}


@router.post("/llm/test")
def post_llm_test(
    body: LlmTestBody,
    _: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    try:
        config = resolve_llm_config(provider=body.provider, model=body.model)
    except VelaLlmError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if not config.configured:
        status = llm_status(provider=body.provider, model=body.model)
        return {
            "ok": False,
            "error": status["reason"] or "系统 LLM 配置不完整",
            "data": {
                **status,
                "ok": False,
            },
        }
    try:
        reply = VelaLlmClient(config).complete(
            [
                {
                    "role": "user",
                    "content": "Reply with exactly WAVE_AGENT_OK.",
                }
            ],
            temperature=0,
            max_tokens=20,
        )
        return {
            "ok": True,
            "data": {
                "ok": True,
                "provider": config.provider,
                "model": config.model,
                "reachable": True,
                "response_ok": "WAVE_AGENT_OK" in reply,
            },
        }
    except VelaLlmError as exc:
        error = safe_error_message(exc)
        return {
            "ok": False,
            "error": error,
            "data": {
                "ok": False,
                "provider": config.provider,
                "model": config.model,
                "reachable": False,
                "error": error,
            },
        }


@router.get("/sessions")
def list_sessions(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    workspace: str | None = Query(default=None),
) -> dict:
    _check_enabled()
    rows = sess_service.list_sessions(db, user)
    if workspace:
        resolved = _workspace(db, user, workspace)
        rows = [item for item in rows if item["workspace_id"] == resolved.id]
    return {"ok": True, "data": rows}


@router.post("/sessions")
def create_session(
    body: SessionCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    workspace = _workspace(db, user, body.workspace) if body.workspace else None
    project = (
        _project(db, user, workspace, body.project)
        if workspace and body.project is not None
        else None
    )
    provider = body.provider.strip().casefold() if body.provider else None
    if provider and provider not in {"deepseek", "pangu", "openai_compatible"}:
        raise HTTPException(status_code=422, detail="不支持的 WAVE Agent LLM Provider")
    model = body.model.strip() if body.model else None
    if provider or model:
        try:
            resolved = resolve_llm_config(provider=provider, model=model)
        except VelaLlmError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        provider = resolved.provider
        model = resolved.model
    session = CopilotSession(
        owner_id=user.id,
        workspace_id=workspace.id if workspace else None,
        project_id=project.id if project else None,
        goal_text=body.goal.strip() if body.goal else None,
        status="active",
        llm_provider=provider,
        llm_model=model,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return {"ok": True, "data": sess_service.session_to_dict(session)}


@router.get("/sessions/{session_id}")
def get_session(
    session_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    return {
        "ok": True,
        "data": sess_service.session_to_dict(_get_owned_session(db, user, session_id)),
    }


@router.post("/sessions/{session_id}/messages")
def post_message(
    session_id: str,
    body: MessageCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    session = _get_owned_session(db, user, session_id)
    if session.status == "waiting_approval":
        raise HTTPException(status_code=409, detail="请先处理待审批 proposal")
    result = _runtime(session).run_turn(db, user, session, body.content)
    return {"ok": True, "data": result.as_dict()}


@router.post("/sessions/{session_id}/messages/stream")
def post_message_stream(
    session_id: str,
    body: MessageCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> StreamingResponse:
    _check_enabled()
    session = _get_owned_session(db, user, session_id)
    if session.status == "waiting_approval":
        raise HTTPException(status_code=409, detail="请先处理待审批 proposal")
    result = _runtime(session).run_turn(db, user, session, body.content)

    async def generate() -> AsyncIterator[str]:
        for event in result.events:
            event_type = str(event.get("type") or "message")
            yield (
                f"event: {event_type}\n"
                f"data: {json.dumps(event, ensure_ascii=False)}\n\n"
            )
        yield (
            "event: done\n"
            f"data: {json.dumps({'status': result.status, 'skill': result.skill}, ensure_ascii=False)}\n\n"
        )

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/sessions/{session_id}/approve")
def approve_action(
    session_id: str,
    body: ApproveBody,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    session = _get_owned_session(db, user, session_id)
    try:
        workspace = _workspace_for_session(db, user, session)
    except RuntimeContextError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    principal = AgentPrincipal(
        user_id=user.id,
        workspace_id=workspace.id,
        project_id=session.project_id,
        session_id=session.id,
        skill_name=session.selected_skill,
        source="builtin",
        scopes=ALL_AGENT_SCOPES,
    )
    try:
        proposal = AgentToolGateway(db).resolve_proposal(
            principal,
            body.action_id,
            decision="approved" if body.approved else "rejected",
            comment=body.comment,
        )
    except AgentGatewayError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    db.refresh(session)
    _save_approval_message(db, session, body.approved, proposal)
    db.refresh(session)
    return {
        "ok": True,
        "data": {
            "proposal": proposal,
            "one_time_api_key": (
                (proposal.get("execution_result") or {}).get("api_key")
            ),
            "session": sess_service.session_to_dict(session),
        },
    }


@router.patch("/sessions/{session_id}")
def rename_session(
    session_id: str,
    body: SessionRename,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    session = _get_owned_session(db, user, session_id)
    session.goal_text = body.goal_text.strip() or None
    db.commit()
    db.refresh(session)
    return {"ok": True, "data": sess_service.session_summary_dict(session)}


@router.delete("/sessions/{session_id}")
def delete_session(
    session_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _check_enabled()
    session = _get_owned_session(db, user, session_id)
    db.delete(session)
    db.commit()
    return {"ok": True, "data": {"deleted": True}}

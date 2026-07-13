"""WAVE Agent REST API 路由。

提供 /api/agent/* 端点：对话、会话管理、审批提案 CRUD。
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import AgentActionProposal, AgentSession, User
from app.dependencies import get_current_user
from app.realtime import emit_agent_proposal

router = APIRouter()


# ---------------------------------------------------------------------------
# 请求/响应模型
# ---------------------------------------------------------------------------


class ChatRequest(BaseModel):
    message: str
    session_id: str | None = None
    compute_target_kind: str | None = None
    compute_target_id: str | None = None


class ProposalAction(BaseModel):
    reason: str | None = None


# ---------------------------------------------------------------------------
# 辅助函数
# ---------------------------------------------------------------------------


def _load_messages(session: AgentSession) -> list[dict]:
    """从 JSON 字段反序列化消息列表。"""
    if not session.messages_json:
        return []
    try:
        data = json.loads(session.messages_json)
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, TypeError):
        return []


def _save_messages(session: AgentSession, messages: list[dict]) -> None:
    """序列化消息列表到 JSON 字段。"""
    session.messages_json = json.dumps(messages, ensure_ascii=False)


def _auto_title(messages: list[dict]) -> str | None:
    """从首条用户消息生成会话标题。"""
    for m in messages:
        if m.get("role") == "user":
            text = str(m.get("content", "")).strip()
            return text[:48] if text else None
    return None


def _session_to_dict(s: AgentSession, include_messages: bool = False) -> dict:
    result: dict = {
        "id": s.id,
        "compute_target_kind": s.compute_target_kind,
        "compute_target_id": s.compute_target_id,
        "title": s.title,
        "created_at": s.created_at.isoformat() if s.created_at else None,
        "updated_at": s.updated_at.isoformat() if s.updated_at else None,
    }
    if include_messages:
        result["messages"] = _load_messages(s)
    return result


# ---------------------------------------------------------------------------
# 对话端点
# ---------------------------------------------------------------------------


@router.post("/chat")
async def agent_chat(
    body: ChatRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """Agent 对话入口。接收用户消息，返回 Agent 回复。"""
    # 获取或创建会话
    session_id = body.session_id
    if session_id:
        session = db.get(AgentSession, session_id)
        if not session or session.user_id != user.id:
            raise HTTPException(status_code=404, detail="会话不存在")
    else:
        session = AgentSession(
            user_id=user.id,
            compute_target_kind=body.compute_target_kind,
            compute_target_id=body.compute_target_id,
        )
        db.add(session)
        db.commit()
        db.refresh(session)
        session_id = session.id

    # 更新算力目标
    if body.compute_target_kind:
        session.compute_target_kind = body.compute_target_kind
    if body.compute_target_id:
        session.compute_target_id = body.compute_target_id

    # 追加用户消息
    messages = _load_messages(session)
    messages.append({"role": "user", "content": body.message})
    if not session.title:
        session.title = _auto_title(messages)

    from app.agent.runner import run_agent_turn

    try:
        reply, pending_ids = await run_agent_turn(
            user_id=user.id,
            session_id=session_id,
            message=body.message,
        )

        # 追加助手消息
        messages.append(
            {
                "role": "assistant",
                "content": reply,
                "proposal_ids": pending_ids,
            }
        )
        _save_messages(session, messages)
        db.commit()

        proposals = []
        for pid in pending_ids:
            proposal = db.get(AgentActionProposal, pid)
            if proposal:
                proposals.append(
                    {
                        "id": proposal.id,
                        "tool_name": proposal.tool_name,
                        "summary": proposal.summary,
                        "status": proposal.status,
                        "created_at": (
                            proposal.created_at.isoformat()
                            if proposal.created_at
                            else None
                        ),
                    }
                )
                await emit_agent_proposal(
                    user.id,
                    {
                        "id": proposal.id,
                        "tool_name": proposal.tool_name,
                        "summary": proposal.summary,
                        "status": proposal.status,
                    },
                )

        return {
            "ok": True,
            "data": {
                "session_id": session_id,
                "reply": reply,
                "proposals": proposals,
            },
        }
    except Exception as e:
        # 仍保存用户消息
        _save_messages(session, messages)
        db.commit()
        return {
            "ok": False,
            "error": f"Agent 执行失败: {str(e)}",
        }


# ---------------------------------------------------------------------------
# 会话管理
# ---------------------------------------------------------------------------


@router.get("/sessions")
def list_sessions(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """列出当前用户的所有 Agent 会话。"""
    sessions = (
        db.execute(
            select(AgentSession)
            .where(AgentSession.user_id == user.id)
            .order_by(AgentSession.updated_at.desc())
        )
        .scalars()
        .all()
    )
    return {
        "ok": True,
        "data": [_session_to_dict(s) for s in sessions],
    }


@router.get("/sessions/{session_id}")
def get_session(
    session_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """获取单个 Agent 会话详情（含消息列表）。"""
    session = db.get(AgentSession, session_id)
    if not session or session.user_id != user.id:
        raise HTTPException(status_code=404, detail="会话不存在")
    return {
        "ok": True,
        "data": _session_to_dict(session, include_messages=True),
    }


# ---------------------------------------------------------------------------
# 审批提案
# ---------------------------------------------------------------------------


@router.get("/proposals")
def list_proposals(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    status: str | None = None,
) -> dict:
    """列出当前用户的审批提案。可按状态过滤。"""
    query = select(AgentActionProposal).where(AgentActionProposal.user_id == user.id)
    if status:
        query = query.where(AgentActionProposal.status == status)
    query = query.order_by(AgentActionProposal.created_at.desc())

    proposals = db.execute(query).scalars().all()
    return {
        "ok": True,
        "data": [
            {
                "id": p.id,
                "session_id": p.session_id,
                "tool_name": p.tool_name,
                "risk_tier": p.risk_tier,
                "target_kind": p.target_kind,
                "target_id": p.target_id,
                "summary": p.summary,
                "status": p.status,
                "created_at": p.created_at.isoformat() if p.created_at else None,
                "resolved_at": p.resolved_at.isoformat() if p.resolved_at else None,
                "resolved_by": p.resolved_by,
            }
            for p in proposals
        ],
    }


@router.get("/proposals/{proposal_id}")
def get_proposal(
    proposal_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """获取审批提案详情（含 payload）。"""
    proposal = db.get(AgentActionProposal, proposal_id)
    if not proposal or proposal.user_id != user.id:
        raise HTTPException(status_code=404, detail="提案不存在")
    return {
        "ok": True,
        "data": {
            "id": proposal.id,
            "session_id": proposal.session_id,
            "tool_name": proposal.tool_name,
            "risk_tier": proposal.risk_tier,
            "target_kind": proposal.target_kind,
            "target_id": proposal.target_id,
            "summary": proposal.summary,
            "payload_json": proposal.payload_json,
            "status": proposal.status,
            "created_at": (
                proposal.created_at.isoformat() if proposal.created_at else None
            ),
            "resolved_at": (
                proposal.resolved_at.isoformat() if proposal.resolved_at else None
            ),
            "resolved_by": proposal.resolved_by,
            "execution_result_json": proposal.execution_result_json,
        },
    }


@router.post("/proposals/{proposal_id}/approve")
async def approve_proposal(
    proposal_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """批准审批提案并触发执行。"""
    proposal = db.get(AgentActionProposal, proposal_id)
    if not proposal or proposal.user_id != user.id:
        raise HTTPException(status_code=404, detail="提案不存在")
    if proposal.status != "pending":
        raise HTTPException(
            status_code=409, detail=f"提案状态为 {proposal.status}，无法批准"
        )

    proposal.status = "approved"
    proposal.resolved_at = datetime.now(timezone.utc)
    proposal.resolved_by = user.id
    db.commit()

    # 执行提案
    from app.agent.executor.dispatch import dispatch_approved_proposal

    result = await dispatch_approved_proposal(db, proposal)

    if result.get("ok"):
        proposal.status = "executed"
        proposal.execution_result_json = json.dumps(
            result.get("data", {}), ensure_ascii=False
        )
    else:
        proposal.status = "failed"
        proposal.execution_result_json = json.dumps(
            {"error": result.get("error", "未知错误")}, ensure_ascii=False
        )

    proposal.resolved_at = datetime.now(timezone.utc)
    db.commit()

    return {
        "ok": True,
        "data": {
            "proposal_id": proposal.id,
            "status": proposal.status,
            "execution_result": result,
        },
    }


@router.post("/proposals/{proposal_id}/reject")
def reject_proposal(
    proposal_id: str,
    body: ProposalAction,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """拒绝审批提案。"""
    proposal = db.get(AgentActionProposal, proposal_id)
    if not proposal or proposal.user_id != user.id:
        raise HTTPException(status_code=404, detail="提案不存在")
    if proposal.status != "pending":
        raise HTTPException(
            status_code=409, detail=f"提案状态为 {proposal.status}，无法拒绝"
        )

    proposal.status = "rejected"
    proposal.resolved_at = datetime.now(timezone.utc)
    proposal.resolved_by = user.id
    if body.reason:
        proposal.execution_result_json = json.dumps(
            {"rejection_reason": body.reason}, ensure_ascii=False
        )
    db.commit()

    return {
        "ok": True,
        "data": {
            "proposal_id": proposal.id,
            "status": "rejected",
        },
    }


# ---------------------------------------------------------------------------
# 健康检查
# ---------------------------------------------------------------------------


@router.get("/status")
def agent_status() -> dict:
    """Agent 模块健康检查。"""
    from app.agent.graph import get_all_tool_names, get_tools_by_tier
    from app.agent.schemas import RiskTier

    return {
        "ok": True,
        "data": {
            "module": "wave-agent",
            "version": "0.1.0",
            "tools": {
                "total": len(get_all_tool_names()),
                "tier0_read": len(get_tools_by_tier(RiskTier.READ)),
                "tier1_low_risk": len(get_tools_by_tier(RiskTier.LOW_RISK)),
                "tier2_sensitive": len(get_tools_by_tier(RiskTier.SENSITIVE)),
            },
        },
    }

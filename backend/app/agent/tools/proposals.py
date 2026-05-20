"""Tier 2 审批提案工具。

所有敏感操作仅生成提案（AgentActionProposal），不直接执行。
LangGraph 在 Tier 2 工具返回后 interrupt，等待用户审批。
"""

from __future__ import annotations

import json

from langchain_core.tools import tool
from sqlalchemy.orm import Session

from app.agent.schemas import (
    JobIdInput,
    ProposeCommitDslInput,
    ProposeInstallDependencyInput,
    ProposeMigrateJobInput,
    ProposePatchCodeInput,
    ProposeRunTrainingInput,
    ProposeWriteFileInput,
    RepoCreateInput,
)
from app.db_models import AgentActionProposal, AgentSession, TrainingJob


def _get_db() -> Session:
    from app.database import SessionLocal
    return SessionLocal()


def _create_proposal(
    db: Session,
    *,
    user_id: int,
    session_id: str,
    tool_name: str,
    summary: str,
    payload: dict,
    target_kind: str | None = None,
    target_id: str | None = None,
) -> str:
    """创建审批提案并返回 JSON 响应。"""
    proposal = AgentActionProposal(
        user_id=user_id,
        session_id=session_id,
        tool_name=tool_name,
        risk_tier=2,
        target_kind=target_kind,
        target_id=target_id,
        summary=summary,
        payload_json=json.dumps(payload, ensure_ascii=False),
        status="pending",
    )
    db.add(proposal)
    db.commit()
    db.refresh(proposal)
    return json.dumps(
        {
            "ok": True,
            "data": {
                "proposal_id": proposal.id,
                "tool_name": tool_name,
                "summary": summary,
                "status": "pending",
                "message": f"操作已提交审批（提案 ID: {proposal.id}）。请在审批面板中批准或拒绝后继续。",
            },
        },
        ensure_ascii=False,
    )


@tool("propose_write_file", args_schema=ProposeWriteFileInput)
def propose_write_file_tool(
    user_id: int,
    session_id: str,
    path: str,
    content: str,
    target_kind: str = "local",
    target_id: str = "",
) -> str:
    """提案：在算力目标上写入或覆盖文件。涉及配置文件和代码的修改需用户审批。"""
    db = _get_db()
    try:
        # 确保 session 存在
        session = db.get(AgentSession, session_id)
        if not session:
            # 自动创建
            session = AgentSession(id=session_id, user_id=user_id)
            db.add(session)
            db.flush()

        summary = f"写入文件: {path} ({len(content)} 字节)"
        payload = {
            "action": "write_file",
            "path": path,
            "content": content,
            "content_length": len(content),
        }
        return _create_proposal(
            db,
            user_id=user_id,
            session_id=session_id,
            tool_name="propose_write_file",
            summary=summary,
            payload=payload,
            target_kind=target_kind,
            target_id=target_id,
        )
    finally:
        db.close()


@tool("propose_patch_code", args_schema=ProposePatchCodeInput)
def propose_patch_code_tool(
    user_id: int,
    session_id: str,
    path: str,
    unified_diff: str,
    target_kind: str = "local",
    target_id: str = "",
) -> str:
    """提案：使用 unified diff 修改代码文件。所有代码修改需用户审批。"""
    db = _get_db()
    try:
        session = db.get(AgentSession, session_id)
        if not session:
            session = AgentSession(id=session_id, user_id=user_id)
            db.add(session)
            db.flush()

        summary = f"修改代码: {path}"
        payload = {
            "action": "patch_code",
            "path": path,
            "unified_diff": unified_diff,
        }
        return _create_proposal(
            db,
            user_id=user_id,
            session_id=session_id,
            tool_name="propose_patch_code",
            summary=summary,
            payload=payload,
            target_kind=target_kind,
            target_id=target_id,
        )
    finally:
        db.close()


@tool("propose_run_training", args_schema=ProposeRunTrainingInput)
def propose_run_training_tool(
    user_id: int,
    session_id: str,
    command: str,
    cwd: str = ".",
    env_summary: str = "",
    target_kind: str = "local",
    target_id: str = "",
) -> str:
    """提案：在算力目标上启动训练脚本。训练命令的执行需用户审批。"""
    db = _get_db()
    try:
        session = db.get(AgentSession, session_id)
        if not session:
            session = AgentSession(id=session_id, user_id=user_id)
            db.add(session)
            db.flush()

        summary = f"启动训练: {command}"
        payload = {
            "action": "run_training",
            "command": command,
            "cwd": cwd,
            "env_summary": env_summary,
        }
        return _create_proposal(
            db,
            user_id=user_id,
            session_id=session_id,
            tool_name="propose_run_training",
            summary=summary,
            payload=payload,
            target_kind=target_kind,
            target_id=target_id,
        )
    finally:
        db.close()


@tool("propose_install_dependency", args_schema=ProposeInstallDependencyInput)
def propose_install_dependency_tool(
    user_id: int,
    session_id: str,
    packages: list[str],
    manager: str = "pip",
    target_kind: str = "local",
    target_id: str = "",
) -> str:
    """提案：安装 Python 包依赖。依赖变更需用户审批。"""
    db = _get_db()
    try:
        session = db.get(AgentSession, session_id)
        if not session:
            session = AgentSession(id=session_id, user_id=user_id)
            db.add(session)
            db.flush()

        pkg_str = " ".join(packages)
        summary = f"安装依赖 ({manager}): {pkg_str}"
        payload = {
            "action": "install_dependency",
            "packages": packages,
            "manager": manager,
        }
        return _create_proposal(
            db,
            user_id=user_id,
            session_id=session_id,
            tool_name="propose_install_dependency",
            summary=summary,
            payload=payload,
            target_kind=target_kind,
            target_id=target_id,
        )
    finally:
        db.close()


@tool("propose_migrate_job_to_cloud", args_schema=JobIdInput)
def propose_migrate_job_to_cloud_tool(
    user_id: int, session_id: str, job_id: str
) -> str:
    """提案：将本地训练任务迁移到云端。迁移操作需用户审批。"""
    db = _get_db()
    try:
        session = db.get(AgentSession, session_id)
        if not session:
            session = AgentSession(id=session_id, user_id=user_id)
            db.add(session)
            db.flush()

        job = db.get(TrainingJob, job_id)
        if not job or job.owner_id != user_id:
            return json.dumps(
                {"ok": False, "error": "任务不存在"}, ensure_ascii=False
            )
        if job.mode == "cloud":
            return json.dumps(
                {"ok": False, "error": "任务已在云端模式"}, ensure_ascii=False
            )

        summary = f"迁移任务到云端: {job.name} (当前模式: {job.mode})"
        payload = {
            "action": "migrate_job_to_cloud",
            "job_id": job.id,
            "job_name": job.name,
            "current_mode": job.mode,
            "current_status": job.status,
            "obs_checkpoint_key": job.obs_checkpoint_key,
        }
        return _create_proposal(
            db,
            user_id=user_id,
            session_id=session_id,
            tool_name="propose_migrate_job_to_cloud",
            summary=summary,
            payload=payload,
        )
    finally:
        db.close()


@tool("propose_create_repo_binding", args_schema=RepoCreateInput)
def propose_create_repo_binding_tool(
    user_id: int,
    session_id: str,
    name: str,
    repo_url: str,
    default_branch: str = "main",
) -> str:
    """提案：绑定新的 CodeArts 训练代码仓库。仓库绑定需用户审批。"""
    db = _get_db()
    try:
        session = db.get(AgentSession, session_id)
        if not session:
            session = AgentSession(id=session_id, user_id=user_id)
            db.add(session)
            db.flush()

        summary = f"绑定训练仓库: {name} ({repo_url})"
        payload = {
            "action": "create_repo_binding",
            "name": name,
            "repo_url": repo_url,
            "default_branch": default_branch,
        }
        return _create_proposal(
            db,
            user_id=user_id,
            session_id=session_id,
            tool_name="propose_create_repo_binding",
            summary=summary,
            payload=payload,
        )
    finally:
        db.close()


@tool("propose_commit_dsl", args_schema=ProposeCommitDslInput)
def propose_commit_dsl_tool(
    user_id: int,
    session_id: str,
    preview_code: str,
    commit_message: str,
) -> str:
    """提案：将画布 DSL 翻译生成的 PyTorch 代码提交到训练仓库。代码提交需用户审批。"""
    db = _get_db()
    try:
        session = db.get(AgentSession, session_id)
        if not session:
            session = AgentSession(id=session_id, user_id=user_id)
            db.add(session)
            db.flush()

        summary = f"提交 DSL 代码: {commit_message}"
        payload = {
            "action": "commit_dsl",
            "preview_code": preview_code,
            "commit_message": commit_message,
        }
        return _create_proposal(
            db,
            user_id=user_id,
            session_id=session_id,
            tool_name="propose_commit_dsl",
            summary=summary,
            payload=payload,
        )
    finally:
        db.close()


# ---------------------------------------------------------------------------
# 所有提案工具列表
# ---------------------------------------------------------------------------

PROPOSAL_TOOLS = [
    propose_write_file_tool,
    propose_patch_code_tool,
    propose_run_training_tool,
    propose_install_dependency_tool,
    propose_migrate_job_to_cloud_tool,
    propose_create_repo_binding_tool,
    propose_commit_dsl_tool,
]

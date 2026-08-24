"""Built-in WAVE Agent runtime using shared Skills and Tool Gateway."""

from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.db_models import (
    CopilotMessage,
    CopilotSession,
    Dataset,
    ModelFile,
    Project,
    ProjectVersion,
    TrainingJob,
    User,
    Workspace,
    WorkspaceMember,
)
from app.services.agent_gateway import (
    ALL_AGENT_SCOPES,
    AgentGatewayError,
    AgentPrincipal,
    AgentToolGateway,
)
from app.services.workflow_assistant import (
    build_workflow_assistant_reply,
    is_workflow_choice_answer,
)
from app.vela.llm import VelaLlmClient, VelaLlmError, resolve_llm_config
from app.vela.redaction import redact, safe_error_message
from app.vela.skills import (
    LoadedSkill,
    SkillMetadata,
    SkillRegistry,
    SkillRegistryError,
)

logger = logging.getLogger(__name__)

_GENERAL_CHAT_SYSTEM_PROMPT = """You are WAVE Agent, a conversational copilot for
computer-vision projects. Respond directly and naturally to greetings, general
questions, conceptual questions, and requests that need clarification.

WAVE can help users understand projects, audit datasets, prepare YOLO training,
monitor training, design editable Workflows, and prepare ONNX deployment. Those
platform operations are routed separately through scoped Skills and tools.

Rules for this conversational fallback:
- Answer in the user's language and keep the response focused.
- Ask one useful clarifying question when the user's goal is ambiguous.
- Never claim that you inspected, changed, trained, deployed, or saved anything.
- Never invent project state, tool results, job status, models, or deployment state.
- Explain capabilities naturally; do not require the user to type a Skill name.
- Do not expose secrets or repeat credentials from conversation history.
"""


@dataclass(frozen=True)
class TurnResult:
    status: str
    skill: str | None
    degraded_mode: bool
    events: list[dict[str, Any]]
    response: dict[str, Any]
    job_id: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "status": self.status,
            "skill": self.skill,
            "degraded_mode": self.degraded_mode,
            "events": self.events,
            "response": self.response,
            "job_id": self.job_id,
        }


class RuntimeContextError(ValueError):
    pass


def _add_message(
    db: Session, session_id: str, role: str, content: dict[str, Any]
) -> CopilotMessage:
    message = CopilotMessage(
        session_id=session_id,
        role=role,
        content_json=json.dumps(content, ensure_ascii=False),
    )
    db.add(message)
    db.flush()
    return message


def _message_history(db: Session, session_id: str) -> list[dict[str, Any]]:
    rows = list(
        db.execute(
            select(CopilotMessage)
            .where(CopilotMessage.session_id == session_id)
            .order_by(CopilotMessage.created_at.asc(), CopilotMessage.id.asc())
        )
        .scalars()
        .all()
    )
    history: list[dict[str, Any]] = []
    for row in rows[-16:]:
        try:
            content = json.loads(row.content_json)
        except (json.JSONDecodeError, TypeError):
            content = {}
        item = {"role": row.role, "content": content.get("text", "")}
        if isinstance(content.get("interaction"), dict):
            item["interaction"] = content["interaction"]
        history.append(item)
    return history


def _general_chat_messages(
    history: list[dict[str, Any]], prompt: str
) -> list[dict[str, str]]:
    """Build a bounded, redacted conversational context for the system LLM."""

    bounded: list[dict[str, str]] = []
    remaining_chars = 12_000
    for item in reversed(history[-16:]):
        role = str(item.get("role", ""))
        if role not in {"user", "assistant"}:
            continue
        content = str(redact(item.get("content", ""))).strip()
        if not content:
            continue
        content = content[-min(2_000, remaining_chars) :]
        bounded.append({"role": role, "content": content})
        remaining_chars -= len(content)
        if remaining_chars <= 0:
            break
    bounded.reverse()
    clean_prompt = str(redact(prompt)).strip()
    if not bounded or bounded[-1] != {"role": "user", "content": clean_prompt}:
        bounded.append({"role": "user", "content": clean_prompt[:2_000]})
    return [{"role": "system", "content": _GENERAL_CHAT_SYSTEM_PROMPT}, *bounded]


def _deterministic_general_reply(prompt: str) -> str:
    normalized = prompt.strip().casefold()
    if re.search(r"(^|\s)(hello|hi|hey)([!.！。\s]|$)", normalized) or any(
        greeting in normalized for greeting in ("你好", "您好", "嗨")
    ):
        return (
            "你好！我是 WAVE Agent。你可以直接和我讨论计算机视觉方案，也可以让我查看项目、"
            "检查数据集、准备训练、查看训练进度、设计 Workflow 或准备 ONNX 部署。"
        )
    if any(term in normalized for term in ("你能做什么", "可以做什么", "help", "能力")):
        return (
            "我可以回答计算机视觉问题，并协助查看 WAVE 项目、审计数据集、准备和监控训练、"
            "设计可编辑 Workflow，以及准备 ONNX 部署。涉及实际操作时，我会展示结果或"
            "Proposal，并保留必要的人工确认。"
        )
    return (
        "我理解你的问题。当前系统模型暂时无法生成完整回答；你可以继续说明目标，"
        "例如想讨论视觉方案，还是查看项目、数据、训练、Workflow 或部署。"
    )


def _visible_workspaces(db: Session, user_id: int) -> list[Workspace]:
    member_ids = select(WorkspaceMember.workspace_id).where(
        WorkspaceMember.user_id == user_id
    )
    return list(
        db.execute(
            select(Workspace)
            .where(or_(Workspace.owner_id == user_id, Workspace.id.in_(member_ids)))
            .order_by(Workspace.updated_at.desc())
        )
        .scalars()
        .all()
    )


def _workspace_for_session(
    db: Session, user: User, session: CopilotSession
) -> Workspace:
    if session.workspace_id is not None:
        workspace = db.get(Workspace, session.workspace_id)
        member = (
            db.execute(
                select(WorkspaceMember).where(
                    WorkspaceMember.workspace_id == session.workspace_id,
                    WorkspaceMember.user_id == user.id,
                )
            ).scalar_one_or_none()
            if workspace
            else None
        )
        if workspace and (workspace.owner_id == user.id or member is not None):
            return workspace
        raise RuntimeContextError("当前会话绑定的工作区不可访问，请新建会话。")
    workspaces = _visible_workspaces(db, user.id)
    if len(workspaces) != 1:
        raise RuntimeContextError("请选择工作区后再继续使用 WAVE Agent。")
    session.workspace_id = workspaces[0].id
    return workspaces[0]


def _project_for_session(
    db: Session,
    user: User,
    session: CopilotSession,
    workspace: Workspace,
    prompt: str,
    *,
    required: bool = True,
) -> Project | None:
    gateway = AgentToolGateway(db)
    base = AgentPrincipal(
        user_id=user.id,
        workspace_id=workspace.id,
        source="builtin",
        session_id=session.id,
        project_id=session.project_id,
    )
    if session.project_id is not None:
        try:
            return gateway._project(base, session.project_id)
        except AgentGatewayError as exc:
            raise RuntimeContextError(
                "当前会话绑定的项目不可访问，请新建会话。"
            ) from exc
    visible = gateway.invoke("projects_list", base)["items"]
    matches = [
        item
        for item in visible
        if item["slug"].casefold() in prompt.casefold()
        or item["name"].casefold() in prompt.casefold()
    ]
    selected = (
        matches[0] if len(matches) == 1 else visible[0] if len(visible) == 1 else None
    )
    if selected:
        session.project_id = int(selected["id"])
        return db.get(Project, int(selected["id"]))
    if required:
        raise RuntimeContextError(
            "当前工作区包含多个项目，请在会话中选择或明确项目名称。"
        )
    return None


def _latest_version(db: Session, project_id: int) -> ProjectVersion | None:
    return (
        db.execute(
            select(ProjectVersion)
            .where(ProjectVersion.project_id == project_id)
            .order_by(ProjectVersion.version_num.desc())
        )
        .scalars()
        .first()
    )


def _resolve_dataset(db: Session, project_id: int, prompt: str) -> Dataset:
    rows = list(
        db.execute(
            select(Dataset)
            .where(Dataset.wave_project_id == project_id)
            .order_by(Dataset.updated_at.desc())
        )
        .scalars()
        .all()
    )
    matches = [
        item
        for item in rows
        if item.id.casefold() in prompt.casefold()
        or item.name.casefold() in prompt.casefold()
    ]
    if len(matches) == 1:
        return matches[0]
    if len(rows) == 1:
        return rows[0]
    if not rows:
        raise RuntimeContextError("当前项目没有可审计的数据集。")
    raise RuntimeContextError("当前项目包含多个数据集，请明确数据集名称。")


def _parse_training_request(prompt: str) -> dict[str, Any]:
    lower = prompt.casefold()
    model_match = re.search(r"\byolo(?:v)?\d+[a-z0-9-]*\b", lower)
    model = (
        model_match.group(0).upper().replace("YOLOV", "YOLO")
        if model_match
        else "YOLO11n"
    )
    epoch_match = re.search(r"(\d+)\s*(?:轮|epochs?|个 epoch)", lower)
    chinese_epoch_match = re.search(
        r"([一二三四五六七八九十])\s*(?:轮|个 epoch)", lower
    )
    chinese_epochs = {
        "一": 1,
        "二": 2,
        "三": 3,
        "四": 4,
        "五": 5,
        "六": 6,
        "七": 7,
        "八": 8,
        "九": 9,
        "十": 10,
    }
    batch_match = re.search(r"batch(?:\s*size)?\s*[=:为]?\s*(\d+)", lower)
    imgsz_match = re.search(r"(?:imgsz|image size|图片尺寸)\s*[=:为]?\s*(\d+)", lower)
    optimizer_match = re.search(
        r"(?:optimizer|优化器)\s*[=:为]?\s*([a-z0-9_-]+)", lower
    )
    if "autodl" in lower:
        provider, sku = "autodl", "autodl-rtx-3090"
    else:
        provider, sku = "huawei_cloud", "huawei-modelarts-v100"
    return {
        "model": model,
        "epochs": (
            int(epoch_match.group(1))
            if epoch_match
            else (
                chinese_epochs[chinese_epoch_match.group(1)]
                if chinese_epoch_match
                else 50
            )
        ),
        "batch": int(batch_match.group(1)) if batch_match else 8,
        "imgsz": int(imgsz_match.group(1)) if imgsz_match else 640,
        "optimizer": optimizer_match.group(1) if optimizer_match else "adamw",
        "provider": provider,
        "sku_id": sku,
        "max_hours": 1.0,
        "defaults_applied": {
            "epochs": epoch_match is None and chinese_epoch_match is None,
            "batch": batch_match is None,
            "imgsz": imgsz_match is None,
            "optimizer": optimizer_match is None,
            "provider": "autodl" not in lower
            and "modelarts" not in lower
            and "华为" not in lower,
        },
    }


def _deterministic_text(skill_name: str, result: dict[str, Any]) -> str:
    if skill_name == "wave-project-overview":
        project = result["project"]
        gaps = result.get("missing_steps") or ["当前主链路没有发现必需缺口"]
        return (
            f"项目“{project['name']}”当前有 {len(result['datasets'])} 个数据集、"
            f"{len(result['versions'])} 个版本、{len(result['training_jobs'])} 个训练任务、"
            f"{len(result['models'])} 个用户模型和 {len(result['deployments'])} 个部署服务。\n\n"
            f"建议下一步：{'；'.join(gaps)}。"
        )
    if skill_name == "wave-dataset-audit":
        findings = result.get("findings") or []
        finding_text = (
            "；".join(item["message"] for item in findings)
            if findings
            else "现有可计算检查未发现阻断性问题"
        )
        return (
            f"数据集共 {result['imageCount']} 张图片，标注完成率 "
            f"{result['annotationCompletionRate']}%，共有 {result['classCount']} 个类别。"
            f"\n\n检查结果：{finding_text}。未测量项："
            f"{'、'.join(result.get('notMeasured') or []) or '无'}。"
        )
    if skill_name == "wave-train-yolo":
        return (
            f"已创建 Tier 2 训练 proposal `{result['proposal_id']}`。\n\n"
            f"{result['summary']}\n\n批准前不会创建 TrainingJob 或 ComputeSession。"
            f"请在 WAVE 审批卡片中批准或拒绝。"
        )
    if skill_name == "wave-monitor-training":
        provider = result.get("provider") or {}
        text = (
            f"任务 `{result['job']['id']}` 的 WAVE 状态为 "
            f"`{result['wave_status']}`，Provider 状态为 "
            f"`{provider.get('status', 'unknown')}`。"
        )
        logs = result.get("logs")
        if logs:
            text += (
                f"\n\n有界日志尾部（{logs['returned_chars']}/"
                f"{logs['available_chars']} 字符"
                f"{'，已截断' if logs['truncated'] else ''}）：\n"
                f"```text\n{logs['tail']}\n```"
            )
        recommendations = result.get("recommendations") or []
        if recommendations:
            text += "\n\n建议：" + "；".join(recommendations)
        return text
    if skill_name == "wave-publish-onnx":
        return (
            f"已创建 Tier 2 ONNX 发布 proposal `{result['proposal_id']}`。\n\n"
            f"{result['summary']}\n\n该服务为单机 ONNX Runtime CPU 服务；批准前不会创建服务或 Key。"
        )
    return "请求已处理。"


class WaveAgentRuntime:
    def __init__(
        self,
        *,
        registry: SkillRegistry | None = None,
        llm_client: VelaLlmClient | None = None,
        provider: str | None = None,
        model: str | None = None,
    ) -> None:
        self.registry = registry or SkillRegistry()
        config = resolve_llm_config(provider=provider, model=model)
        self.llm_client = llm_client or (
            VelaLlmClient(config) if config.configured else None
        )
        self.llm_unavailable_reason = (
            None
            if config.configured
            else ("系统 LLM 未配置，当前使用确定性受控草稿/只读降级模式。")
        )

    def _select(self, prompt: str) -> tuple[SkillMetadata | None, bool, str | None]:
        llm_error: str | None = None

        def selector(text: str, metadata: list[SkillMetadata]) -> str | None:
            nonlocal llm_error
            if self.llm_client is None:
                return None
            try:
                return self.llm_client.select_skill(text, metadata)
            except Exception as exc:
                llm_error = safe_error_message(exc)
                logger.warning(
                    "wave_agent_llm_skill_selection_failed: %s",
                    llm_error,
                )
                return None

        selected, degraded = self.registry.select(
            prompt, llm_selector=selector if self.llm_client else None
        )
        return selected, degraded, llm_error or self.llm_unavailable_reason

    def _general_chat(
        self,
        prompt: str,
        history: list[dict[str, Any]],
        degraded_reason: str | None,
    ) -> tuple[str, bool, str | None]:
        if self.llm_client is not None:
            try:
                reply = self.llm_client.complete(
                    _general_chat_messages(history, prompt),
                    temperature=0.2,
                    max_tokens=800,
                )
                return reply, False, None
            except Exception as exc:
                degraded_reason = safe_error_message(exc)
                logger.warning(
                    "wave_agent_llm_general_chat_failed: %s",
                    degraded_reason,
                )
        return _deterministic_general_reply(prompt), True, degraded_reason

    def run_turn(
        self,
        db: Session,
        user: User,
        session: CopilotSession,
        prompt: str,
    ) -> TurnResult:
        clean_prompt = prompt.strip()
        _add_message(db, session.id, "user", {"text": clean_prompt})
        history = _message_history(db, session.id)
        events: list[dict[str, Any]] = []
        selected_name: str | None = None
        selected_degraded = False
        try:
            if is_workflow_choice_answer(clean_prompt, history):
                selected = self.registry.get_metadata("wave-build-workflow")
                degraded = self.llm_client is None
                degraded_reason = self.llm_unavailable_reason if degraded else None
            else:
                selected, degraded, degraded_reason = self._select(clean_prompt)
            if selected is None:
                text, degraded, degraded_reason = self._general_chat(
                    clean_prompt,
                    history,
                    degraded_reason,
                )
                content = {
                    "text": text,
                    "skill": None,
                    "mode": "chat",
                    "degraded_mode": degraded,
                    "degraded_reason": degraded_reason,
                    "tools": [],
                }
                _add_message(db, session.id, "assistant", content)
                session.selected_skill = None
                session.degraded_mode = degraded
                session.status = "active"
                db.commit()
                events.append({"type": "assistant_message", "content": content})
                return TurnResult("completed", None, degraded, events, content)
            selected_name = selected.name
            selected_degraded = degraded
            loaded = self.registry.load(
                selected.name,
                available_tools={
                    "workflow_create",
                    "project_overview",
                    "dataset_audit",
                    "training_prepare",
                    "proposals_get",
                    "training_status",
                    "training_logs",
                    "models_get",
                    "deployment_prepare",
                    "deployment_status",
                },
            )
            session.selected_skill = selected.name
            session.degraded_mode = degraded
            events.append(
                {
                    "type": "skill_selected",
                    "skill": selected.name,
                    "degraded_mode": degraded,
                }
            )
            workspace = _workspace_for_session(db, user, session)
            project = _project_for_session(
                db,
                user,
                session,
                workspace,
                clean_prompt,
                required=selected.name != "wave-build-workflow",
            )
            if selected.name == "wave-build-workflow":
                return self._run_workflow_turn(
                    db=db,
                    user=user,
                    session=session,
                    workspace=workspace,
                    project=project,
                    prompt=clean_prompt,
                    history=history,
                    degraded=degraded,
                    degraded_reason=degraded_reason,
                    events=events,
                )
            assert project is not None
            principal = AgentPrincipal(
                user_id=user.id,
                workspace_id=workspace.id,
                project_id=project.id,
                session_id=session.id,
                skill_name=selected.name,
                source="builtin",
                scopes=ALL_AGENT_SCOPES,
            )
            gateway = AgentToolGateway(db)
            tool_name, tool_args = self._tool_call(
                db, user.id, selected.name, project, clean_prompt
            )
            events.append({"type": "tool_started", "tool": tool_name})
            result = gateway.invoke(tool_name, principal, **tool_args)
            invoked_tools = [{"name": tool_name, "status": "succeeded"}]
            events.append(
                {
                    "type": (
                        "proposal"
                        if result.get("proposal_id")
                        and result.get("status") == "pending"
                        else "tool_result"
                    ),
                    "tool": tool_name,
                    "result": redact(result),
                }
            )
            if selected.name == "wave-publish-onnx":
                deploy_tool = "deployment_prepare"
                deploy_args = {
                    "model_id": str(result["id"]),
                    "name": f"{project.name} ONNX",
                    "confidence_threshold": 0.25,
                    "idempotency_key": (f"builtin-deploy:{project.id}:{result['id']}"),
                }
                events.append({"type": "tool_started", "tool": deploy_tool})
                result = gateway.invoke(deploy_tool, principal, **deploy_args)
                invoked_tools.append({"name": deploy_tool, "status": "succeeded"})
                events.append(
                    {
                        "type": "proposal",
                        "tool": deploy_tool,
                        "result": redact(result),
                    }
                )
            if (
                selected.name == "wave-monitor-training"
                and self._should_fetch_training_logs(clean_prompt, result)
            ):
                log_tool = "training_logs"
                events.append({"type": "tool_started", "tool": log_tool})
                logs = gateway.invoke(
                    log_tool,
                    principal,
                    job_id=str(result["job"]["id"]),
                    max_chars=4000,
                )
                result["logs"] = logs
                invoked_tools.append({"name": log_tool, "status": "succeeded"})
                events.append(
                    {
                        "type": "tool_result",
                        "tool": log_tool,
                        "result": redact(logs),
                    }
                )
            proposal_pending = bool(
                result.get("proposal_id") and result.get("status") == "pending"
            )
            text = self._render(loaded, clean_prompt, result, degraded)
            content = {
                "text": text,
                "skill": selected.name,
                "degraded_mode": degraded,
                "degraded_reason": degraded_reason if degraded else None,
                "tools": invoked_tools,
                "proposal_id": result.get("proposal_id"),
                "resources": self._resources(selected.name, result),
            }
            _add_message(db, session.id, "assistant", content)
            if proposal_pending:
                session.status = "waiting_approval"
            else:
                session.status = "active"
            db.commit()
            events.append({"type": "assistant_message", "content": content})
            return TurnResult(
                session.status,
                selected.name,
                degraded,
                events,
                content,
                result.get("job_id"),
            )
        except (RuntimeContextError, SkillRegistryError, AgentGatewayError) as exc:
            db.rollback()
            # User message may have been rolled back; persist both messages cleanly.
            if selected_name:
                session.selected_skill = selected_name
                session.degraded_mode = selected_degraded
            _add_message(db, session.id, "user", {"text": clean_prompt})
            content = {
                "text": str(exc),
                "skill": session.selected_skill,
                "degraded_mode": session.degraded_mode,
                "error": getattr(exc, "code", "needs_input"),
                "tools": [],
            }
            _add_message(db, session.id, "assistant", content)
            session.status = "active"
            db.commit()
            return TurnResult(
                "needs_input",
                session.selected_skill,
                session.degraded_mode,
                [{"type": "error", "message": str(exc)}],
                content,
            )

    def _run_workflow_turn(
        self,
        *,
        db: Session,
        user: User,
        session: CopilotSession,
        workspace: Workspace,
        project: Project | None,
        prompt: str,
        history: list[dict[str, Any]],
        degraded: bool,
        degraded_reason: str | None,
        events: list[dict[str, Any]],
    ) -> TurnResult:
        gateway = AgentToolGateway(db)
        principal = AgentPrincipal(
            user_id=user.id,
            workspace_id=workspace.id,
            project_id=project.id if project else None,
            session_id=session.id,
            skill_name="wave-build-workflow",
            source="builtin",
            scopes=ALL_AGENT_SCOPES,
        )
        capabilities: dict[str, Any] = {
            "workspace": {"id": workspace.id, "name": workspace.display_name},
            "project_selected": project is not None,
        }
        invoked_tools: list[dict[str, str]] = []
        if project is not None:
            overview = gateway.invoke(
                "project_overview", principal, project_id=project.id
            )
            capabilities["project"] = {
                "id": project.id,
                "name": project.name,
                "dataset_count": len(overview.get("datasets") or []),
                "model_count": len(overview.get("models") or []),
                "missing_steps": overview.get("missing_steps") or [],
            }
            invoked_tools.append({"name": "project_overview", "status": "succeeded"})
            events.append(
                {
                    "type": "tool_result",
                    "tool": "project_overview",
                    "result": redact(capabilities["project"]),
                }
            )

        assistant_result = build_workflow_assistant_reply(
            prompt,
            history=history,
            capabilities=capabilities,
        )
        interaction = assistant_result.get("interaction")
        if isinstance(interaction, dict):
            content = {
                "text": assistant_result["reply"],
                "skill": "wave-build-workflow",
                "degraded_mode": degraded,
                "degraded_reason": degraded_reason if degraded else None,
                "tools": invoked_tools,
                "interaction": interaction,
                "recommendations": assistant_result.get("recommendations") or [],
            }
            _add_message(db, session.id, "assistant", content)
            session.status = "active"
            db.commit()
            events.extend(
                [
                    {"type": "question", "interaction": interaction},
                    {"type": "assistant_message", "content": content},
                ]
            )
            return TurnResult(
                "needs_input",
                "wave-build-workflow",
                degraded,
                events,
                content,
            )

        spec = assistant_result.get("updatedWorkflow")
        if not isinstance(spec, dict):
            raise RuntimeContextError("工作流助手没有生成有效草稿，请补充使用场景。")
        scenario = str((spec.get("metadata") or {}).get("scenario") or "vision")
        events.append({"type": "tool_started", "tool": "workflow_create"})
        created = gateway.invoke(
            "workflow_create",
            principal,
            spec=spec,
            name=f"Agent {scenario} Workflow",
        )
        invoked_tools.append({"name": "workflow_create", "status": "succeeded"})
        events.append(
            {
                "type": "tool_result",
                "tool": "workflow_create",
                "result": {
                    "id": created["id"],
                    "url_slug": created["url_slug"],
                    "step_count": created["step_count"],
                    "draft": True,
                },
            }
        )
        content = {
            "text": assistant_result["reply"],
            "skill": "wave-build-workflow",
            "degraded_mode": degraded,
            "degraded_reason": degraded_reason if degraded else None,
            "tools": invoked_tools,
            "recommendations": assistant_result.get("recommendations") or [],
            "resources": [
                {
                    "kind": "workflow",
                    "id": str(created["id"]),
                    "label": "打开工作流草稿",
                    "url": created["resource_url"],
                }
            ],
        }
        _add_message(db, session.id, "assistant", content)
        session.status = "active"
        db.commit()
        events.append({"type": "assistant_message", "content": content})
        return TurnResult(
            "completed",
            "wave-build-workflow",
            degraded,
            events,
            content,
        )

    @staticmethod
    def _should_fetch_training_logs(prompt: str, status_result: dict[str, Any]) -> bool:
        normalized = prompt.casefold()
        if any(
            term in normalized for term in ("日志", "log", "报错", "error", "失败原因")
        ):
            return True
        return str(status_result.get("wave_status") or "").casefold() in {
            "failed",
            "error",
        }

    def _tool_call(
        self,
        db: Session,
        user_id: int,
        skill_name: str,
        project: Project,
        prompt: str,
    ) -> tuple[str, dict[str, Any]]:
        if skill_name == "wave-project-overview":
            return "project_overview", {"project_id": project.id}
        if skill_name == "wave-dataset-audit":
            dataset = _resolve_dataset(db, project.id, prompt)
            return "dataset_audit", {"dataset_id": dataset.id}
        if skill_name == "wave-train-yolo":
            version = _latest_version(db, project.id)
            if not version:
                raise RuntimeContextError("当前项目没有可训练的数据集版本。")
            parsed = _parse_training_request(prompt)
            return "training_prepare", {
                "project_id": project.id,
                "version_id": version.id,
                **parsed,
                "idempotency_key": (
                    f"builtin:{project.id}:{version.id}:{json.dumps(parsed, sort_keys=True)}"
                )[:128],
            }
        if skill_name == "wave-monitor-training":
            id_match = re.search(r"\b[0-9a-f]{16,64}\b", prompt.casefold())
            if id_match:
                job_id = id_match.group(0)
            else:
                latest = (
                    db.execute(
                        select(TrainingJob)
                        .where(TrainingJob.wave_project_id == project.id)
                        .order_by(TrainingJob.updated_at.desc())
                    )
                    .scalars()
                    .first()
                )
                if not latest:
                    raise RuntimeContextError("当前项目没有训练任务可监控。")
                job_id = latest.id
            return "training_status", {"job_id": job_id}
        if skill_name == "wave-publish-onnx":
            id_match = re.search(r"\b[0-9a-f]{16,64}\b", prompt.casefold())
            query = select(ModelFile).where(
                ModelFile.owner_id == user_id,
                ModelFile.wave_project_id == project.id,
                ModelFile.filename.ilike("%.onnx"),
            )
            if id_match:
                query = query.where(ModelFile.id == id_match.group(0))
            model = (
                db.execute(query.order_by(ModelFile.created_at.desc()))
                .scalars()
                .first()
            )
            if not model:
                raise RuntimeContextError("当前项目没有已归属、可发布的 ONNX 模型。")
            return "models_get", {"model_id": model.id}
        raise RuntimeContextError(f"Skill 尚未绑定工具：{skill_name}")

    def _render(
        self,
        skill: LoadedSkill,
        prompt: str,
        result: dict[str, Any],
        degraded: bool,
    ) -> str:
        deterministic = _deterministic_text(skill.metadata.name, result)
        if self.llm_client is None or result.get("proposal_id"):
            return deterministic
        references = "\n\n".join(
            f"## Reference: {name}\n{content}"
            for name, content in skill.references.items()
        )
        instructions = skill.body
        if references:
            instructions = f"{instructions}\n\n{references}"
        try:
            rendered = self.llm_client.complete(
                [
                    {
                        "role": "system",
                        "content": (
                            "You are the built-in WAVE Agent. Follow the selected "
                            "Skill. Use only tool facts. Preserve capability labels. "
                            "Answer in the user's language and never expose secrets.\n\n"
                            + instructions[:16_000]
                        ),
                    },
                    {
                        "role": "user",
                        "content": json.dumps(
                            {
                                "request": prompt,
                                "tool_result": redact(result),
                            },
                            ensure_ascii=False,
                        )[:16_000],
                    },
                ]
            )
            return rendered
        except VelaLlmError as exc:
            logger.warning(
                "wave_agent_llm_render_failed: %s",
                safe_error_message(exc),
            )
            return deterministic

    def _resources(
        self, skill_name: str, result: dict[str, Any]
    ) -> list[dict[str, str]]:
        if skill_name == "wave-project-overview":
            project = result["project"]
            return [
                {
                    "kind": "project",
                    "id": str(project["id"]),
                    "label": project["name"],
                    "url": project["resource_url"],
                }
            ]
        if result.get("approval_url"):
            return [
                {
                    "kind": "proposal",
                    "id": str(result["proposal_id"]),
                    "label": "审批 proposal",
                    "url": result["approval_url"],
                }
            ]
        if skill_name == "wave-monitor-training":
            return [
                {
                    "kind": "job",
                    "id": str(result["job"]["id"]),
                    "label": "训练任务",
                    "url": result["resource_url"],
                }
            ]
        return []

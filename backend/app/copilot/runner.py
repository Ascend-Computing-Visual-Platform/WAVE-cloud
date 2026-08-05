"""Run Copilot graph — message turn, approval resume, SSE events."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Callable, Iterator
from datetime import datetime, timezone
from typing import Any

from langgraph.types import Command
from sqlalchemy.orm import Session

from app.config import get_settings
from app.copilot.annotation.context import build_annotation_context_capsule
from app.copilot.annotation.contracts import (
    AnnotationActionDraft,
    AnnotationContextHint,
    AnnotationScope,
)
from app.copilot.context import CopilotRunContext, emit_event, set_run_context
from app.copilot.graph import get_compiled_graph
from app.copilot.state import CopilotGraphState
from app.db_models import CopilotPendingAction, CopilotSession, User
from app.realtime import emit_copilot_event, emit_job_log
from app.services import copilot_session as sess_service
from app.services import copilot_tools
from app.services.pipeline_config import PipelineConfig


def _merge_events(result: dict[str, Any]) -> list[dict[str, Any]]:
    return list(result.get("events") or [])


def _event_cursor(snap: Any) -> int:
    """Return the count of persisted graph events before this turn starts."""
    values = getattr(snap, "values", {}) if snap is not None else {}
    events = values.get("events") if isinstance(values, dict) else None
    return len(events) if isinstance(events, (list, tuple)) else 0


def _extract_interrupts(snap: Any) -> list[Any]:
    """Collect interrupt payloads from LangGraph StateSnapshot.tasks."""
    if snap is None:
        return []
    out: list[Any] = []
    for task in snap.tasks or ():
        for intr in task.interrupts or ():
            out.append(intr)
    return out


def _interrupt_payload(intr: Any) -> dict[str, Any]:
    val = getattr(intr, "value", intr)
    if isinstance(val, dict):
        return val
    return {"summary": str(val)}


def _clarification_payload(snap: Any) -> dict[str, Any] | None:
    for intr in _extract_interrupts(snap):
        payload = _interrupt_payload(intr)
        if payload.get("review_kind") == "clarification":
            return payload
    return None


def _clarification_hint(
    snap: Any,
    answer: str,
    annotation_hint: AnnotationContextHint | None,
    expected_answer_field: str | None,
) -> AnnotationContextHint:
    previous = snap.values.get("annotation_hint") if snap is not None else None
    if isinstance(previous, AnnotationContextHint):
        values = previous.model_dump()
    elif isinstance(previous, dict):
        values = AnnotationContextHint.model_validate(previous).model_dump()
    else:
        values = {}
    if annotation_hint is not None:
        values.update(annotation_hint.model_dump(exclude_none=True))
    if expected_answer_field == "project_slug" and not values.get("project_slug"):
        values["project_slug"] = answer.strip()
    return AnnotationContextHint.model_validate(values)


def _annotation_action_from_pending(
    pending: CopilotPendingAction,
    edited_arguments: dict[str, Any] | None,
    fallback_capsule: Any | None = None,
) -> tuple[AnnotationActionDraft, dict[str, Any]]:
    try:
        envelope = json.loads(pending.arguments_json)
    except json.JSONDecodeError as exc:
        raise ValueError("审批操作格式无效") from exc
    if not isinstance(envelope, dict):
        raise ValueError("审批操作格式无效")
    if envelope.get("review_kind") != "approval":
        if fallback_capsule is None:
            raise ValueError("旧标注审批卡缺少服务器范围")
        action_type = pending.tool_name.removeprefix("annotation:")
        raw_arguments = edited_arguments if edited_arguments is not None else envelope
        if not isinstance(raw_arguments, dict):
            raise ValueError("审批操作参数无效")
        action = AnnotationActionDraft(
            action_type=action_type,
            arguments=raw_arguments,
            before={},
            after={},
            scope=fallback_capsule.scope,
            requires_approval=True,
        )
        return action, {
            "review_kind": "approval",
            "action": {"action_type": action_type, "arguments": raw_arguments},
            "scope": fallback_capsule.scope.model_dump(),
            "preview": {"before": {}, "after": {}},
            "editor": {
                "has_unsaved_changes": fallback_capsule.editor.has_unsaved_changes
            },
        }
    action_value = envelope.get("action")
    if not isinstance(action_value, dict):
        raise ValueError("审批操作缺少 action")
    arguments = edited_arguments if edited_arguments is not None else action_value.get("arguments")
    if not isinstance(arguments, dict):
        raise ValueError("审批操作参数无效")
    action = AnnotationActionDraft(
        action_type=action_value.get("action_type"),
        arguments=arguments,
        before=(envelope.get("preview") or {}).get("before", {}),
        after=(envelope.get("preview") or {}).get("after", {}),
        scope=AnnotationScope.model_validate(envelope.get("scope")),
        requires_approval=True,
    )
    return action, envelope


def _annotation_hint_from_envelope(envelope: dict[str, Any]) -> AnnotationContextHint:
    scope = AnnotationScope.model_validate(envelope.get("scope"))
    editor = envelope.get("editor") if isinstance(envelope.get("editor"), dict) else {}
    return AnnotationContextHint(
        workspace_slug=scope.workspace_slug,
        project_slug=scope.project_slug,
        dataset_id=scope.dataset_id,
        batch_id=scope.batch_id,
        image_id=scope.image_id,
        has_unsaved_changes=bool(editor.get("has_unsaved_changes")),
    )


def _clarification_envelope(pending: CopilotPendingAction) -> dict[str, Any]:
    try:
        envelope = json.loads(pending.arguments_json)
    except json.JSONDecodeError as exc:
        raise ValueError("澄清卡格式无效") from exc
    if not isinstance(envelope, dict) or envelope.get("review_kind") != "clarification":
        raise ValueError("不是标注澄清卡")
    return envelope


def _resume_annotation_clarification(
    db: Session,
    user: User,
    session: CopilotSession,
    pending: CopilotPendingAction,
    response: str,
    *,
    annotation_hint: AnnotationContextHint | None = None,
    collected: list[dict[str, Any]] | None = None,
    persist_user_message: bool = True,
) -> dict[str, Any]:
    """Consume a clarification card without executing an external tool."""

    turn_events = collected if collected is not None else []
    envelope = _clarification_envelope(pending)
    graph = get_compiled_graph()
    config = {"configurable": {"thread_id": session.graph_thread_id}}
    snap = graph.get_state(config)
    event_cursor = _event_cursor(snap)
    clarified_hint = _clarification_hint(
        snap,
        response,
        annotation_hint,
        envelope.get("expected_answer_field"),
    )
    pending.decision = "approved"
    pending.comment = response
    pending.approved_by_user_id = user.id
    pending.decided_at = datetime.now(timezone.utc)
    session.status = "active"
    if persist_user_message:
        sess_service.add_message(db, session.id, "user", {"text": response})
    set_run_context(
        CopilotRunContext(
            db=db,
            user=user,
            session_id=session.id,
            on_event=turn_events.append,
            annotation_hint=clarified_hint,
        )
    )
    graph.update_state(
        config,
        {
            "annotation_hint": clarified_hint,
            "user_message": response,
            "annotation_step_count": 0,
        },
    )
    result = graph.invoke(
        Command(resume={"kind": "clarification", "response": response}),
        config=config,
    )
    snap = graph.get_state(config)
    if _extract_interrupts(snap):
        return _handle_interrupt(db, session, snap, turn_events, response)
    return _finalize_run(
        db,
        session,
        result,
        turn_events,
        response,
        event_cursor=event_cursor,
        merge_result_events=False,
    )


def _persist_pipeline(
    db: Session, session: CopilotSession, cfg_dict: dict[str, Any]
) -> None:
    config = PipelineConfig.model_validate(cfg_dict)
    session.pipeline_config_json = config.to_json()
    db.commit()


async def _execute_approved_tool(
    db: Session,
    user: User,
    session: CopilotSession,
    tool_name: str,
    arguments: dict[str, Any],
) -> dict[str, Any]:
    if tool_name.startswith("annotation:"):
        return {"deferred": True, "tool": tool_name}
    if tool_name in ("create_job", "create_and_start_job"):
        job = copilot_tools.create_job(
            db,
            user,
            name=str(arguments.get("name", "Copilot 训练任务")),
            git_commit=arguments.get("git_commit"),
        )
        session.job_id = job["id"]
        db.commit()
        started = copilot_tools.start_job(db, user, job["id"])
        await emit_job_log(
            job["id"],
            user.id,
            "[copilot] 任务已创建并标记为本地运行",
        )
        return {"job": started}
    if tool_name == "start_job":
        jid = arguments.get("job_id") or session.job_id
        if not jid:
            raise ValueError("缺少 job_id")
        job = copilot_tools.start_job(db, user, str(jid))
        await emit_job_log(jid, user.id, "[copilot] 本地运行已启动")
        return {"job": job}
    if tool_name == "migrate_job":
        jid = arguments.get("job_id") or session.job_id
        if not jid:
            raise ValueError("缺少 job_id")
        job = copilot_tools.migrate_job(db, user, str(jid))
        return {"job": job}
    if tool_name == "create_dataset":
        ds = copilot_tools.create_dataset(
            db, user, str(arguments.get("name", "Copilot 数据集"))
        )
        return {"dataset": ds}
    if tool_name == "run_copilot_script":
        from app.copilot.tools.scripts import run_script

        return run_script(
            str(arguments.get("name", "echo_plan")),
            arguments.get("args"),
        )
    # Workflow tools
    if tool_name == "create_workflow":
        result = copilot_tools.create_workflow(
            db,
            user,
            name=str(arguments.get("name", "Copilot Workflow")),
            spec=arguments.get("spec"),
        )
        return {"workflow": result}
    if tool_name == "update_workflow":
        url_slug = arguments.get("url_slug")
        if not url_slug:
            raise ValueError("缺少 url_slug")
        result = copilot_tools.update_workflow(
            db,
            user,
            str(url_slug),
            spec=arguments.get("spec"),
            name=arguments.get("name"),
        )
        if not result:
            raise ValueError(f"工作流 {url_slug} 不存在")
        return {"workflow": result}
    if tool_name == "run_workflow":
        url_slug = arguments.get("url_slug")
        if not url_slug:
            raise ValueError("缺少 url_slug")
        result = copilot_tools.run_workflow_by_slug(
            db,
            user,
            str(url_slug),
            input_data=arguments.get("input_data"),
        )
        return {"run_result": result}
    raise ValueError(f"未知工具: {tool_name}")


def run_message_turn(
    db: Session,
    user: User,
    session: CopilotSession,
    content: str,
    *,
    annotation_hint: AnnotationContextHint | None = None,
    event_sink: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """Run one user message through the graph (or resume if waiting)."""
    settings = get_settings()
    if not settings.copilot_enabled:
        raise RuntimeError("Copilot 未启用")

    pending = sess_service.get_pending_action(db, session.id)
    if pending and sess_service.pending_review_kind(pending) != "clarification":
        raise RuntimeError("会话有待审批操作，请先批准或拒绝")

    pipeline = PipelineConfig.from_json(session.pipeline_config_json)
    initial: CopilotGraphState = {
        "session_id": session.id,
        "user_id": user.id,
        "user_message": content,
        "goal": session.goal_text or content,
        "pipeline_config": pipeline.model_dump(),
        "job_id": session.job_id,
        "step_index": 0,
        "events": [],
        "annotation_hint": annotation_hint,
    }

    if not session.goal_text:
        session.goal_text = content
        db.commit()

    sess_service.add_message(db, session.id, "user", {"text": content})

    collected: list[dict[str, Any]] = []

    def on_event(ev: dict[str, Any]) -> None:
        collected.append(ev)
        if event_sink:
            event_sink(ev)
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(emit_copilot_event(user.id, session.id, ev))
        except RuntimeError:
            pass

    set_run_context(
        CopilotRunContext(
            db=db,
            user=user,
            session_id=session.id,
            on_event=on_event,
            annotation_hint=annotation_hint,
        )
    )

    graph = get_compiled_graph()
    config = {"configurable": {"thread_id": session.graph_thread_id}}

    if pending:
        return _resume_annotation_clarification(
            db,
            user,
            session,
            pending,
            content,
            annotation_hint=annotation_hint,
            collected=collected,
            persist_user_message=False,
        )

    snap = graph.get_state(config)
    clarification = _clarification_payload(snap)
    if clarification is not None:
        event_cursor = _event_cursor(snap)
        clarified_hint = _clarification_hint(
            snap,
            content,
            annotation_hint,
            clarification.get("expected_answer_field"),
        )
        graph.update_state(
            config,
            {
                "annotation_hint": clarified_hint,
                "user_message": content,
                "annotation_step_count": 0,
            },
        )
        result = graph.invoke(
            Command(resume={"project_slug": clarified_hint.project_slug}), config=config
        )
        snap = graph.get_state(config)
        if _extract_interrupts(snap):
            return _handle_interrupt(db, session, snap, collected, content)
        return _finalize_run(
            db, session, result, collected, content, event_cursor=event_cursor
        )

    event_cursor = _event_cursor(graph.get_state(config))
    result = graph.invoke(initial, config=config)

    snap = graph.get_state(config)
    if _extract_interrupts(snap):
        return _handle_interrupt(db, session, snap, collected, content)

    return _finalize_run(
        db,
        session,
        result,
        collected,
        content,
        event_cursor=event_cursor,
        # The parser sets intent_type for this invoke. Annotation nodes already
        # emitted their current-turn events through the callback; all other
        # turns still merge their result events.
        merge_result_events=result.get("intent_type") != "annotation",
    )


def _handle_interrupt(
    db: Session,
    session: CopilotSession,
    snap: Any,
    collected: list[dict[str, Any]],
    user_content: str,
) -> dict[str, Any]:
    interrupts = _extract_interrupts(snap)
    interrupt_val = _interrupt_payload(interrupts[0]) if interrupts else {}
    tool_name = interrupt_val.get("tool_name", "unknown")
    arguments = interrupt_val.get("arguments") or {}
    risk = interrupt_val.get("risk", "high")
    summary = interrupt_val.get("summary", "需要您的批准")
    review_kind = interrupt_val.get("review_kind")

    def emit_collected(event: dict[str, Any]) -> None:
        count = len(collected)
        emit_event(event)
        if len(collected) == count:
            collected.append(event)

    if review_kind == "clarification":
        question = str(interrupt_val.get("question", summary))
        state_scope = interrupt_val.get("scope") or snap.values.get("annotation_resolved_scope")
        capsule = snap.values.get("annotation_capsule")
        if capsule is not None:
            state_scope = capsule.scope
        scope = (
            state_scope
            if isinstance(state_scope, AnnotationScope)
            else AnnotationScope.model_validate(state_scope or {})
        )
        pa = sess_service.create_annotation_clarification_pending_action(
            db,
            session.id,
            question,
            interrupt_val.get("expected_answer_field"),
            scope,
        )
        ev = {
            "type": "clarification_required",
            "question": question,
            "expected_answer_field": interrupt_val.get("expected_answer_field"),
            "pending_action": sess_service.pending_action_to_dict(pa),
        }
        emit_collected(ev)
        _persist_annotation_assistant_message(
            db,
            session,
            snap.values,
            str(ev["question"]),
            collected,
        )
        return {
            "status": "waiting_approval",
            "events": collected,
            "pending_action": sess_service.pending_action_to_dict(pa),
        }

    state_action = _annotation_content_action(snap.values)
    state_capsule = snap.values.get("annotation_capsule")
    if review_kind == "approval" and state_action is not None and state_capsule is not None:
        pa = sess_service.create_annotation_pending_action(
            db, session.id, state_action, state_capsule
        )
    elif review_kind == "approval" and isinstance(interrupt_val.get("action"), dict):
        raw_action = interrupt_val["action"]
        envelope = {
            "review_kind": "approval",
            "action": {
                "action_type": raw_action.get("action_type"),
                "arguments": raw_action.get("arguments", {}),
            },
            "scope": interrupt_val.get("scope", raw_action.get("scope", {})),
            "preview": interrupt_val.get(
                "preview",
                {
                    "before": raw_action.get("before", {}),
                    "after": raw_action.get("after", {}),
                },
            ),
            "editor": interrupt_val.get("editor", {}),
        }
        pa = sess_service.create_pending_action(
            db, session.id, tool_name, envelope, risk, summary
        )
    else:
        pa = sess_service.create_pending_action(
            db, session.id, tool_name, arguments, risk, summary
        )

    approval_ev = {
        "type": "approval_required",
        "pending_action": sess_service.pending_action_to_dict(pa),
        "summary": summary,
    }
    emit_collected(approval_ev)
    is_annotation = tool_name.startswith("annotation:")
    if not is_annotation:
        emit_collected(
            {
                "type": "interrupt",
                "pending_action": sess_service.pending_action_to_dict(pa),
                "summary": summary,
            }
        )

    _persist_annotation_assistant_message(
        db,
        session,
        snap.values,
        summary,
        collected,
        fallback=None if is_annotation else {"interrupt": True, "pending_action_id": pa.id},
    )

    return {
        "status": "waiting_approval",
        "events": collected,
        "pending_action": sess_service.pending_action_to_dict(pa),
    }


def _annotation_content(
    state: dict[str, Any],
    assistant_text: str,
    collected: list[dict[str, Any]],
    *,
    fallback: dict[str, Any] | None = None,
) -> dict[str, Any]:
    mission = state.get("annotation_mission")
    capsule = state.get("annotation_capsule")
    plan = state.get("annotation_plan")
    if mission is not None and capsule is not None:
        action = plan.proposed_actions[0] if plan and plan.proposed_actions else None
        return sess_service.annotation_assistant_content(
            assistant_text,
            collected,
            mission,
            capsule,
            action=action,
            verification=state.get("annotation_verification"),
        )
    return {"text": assistant_text, "events": collected, **(fallback or {})}


def _annotation_content_action(state: dict[str, Any]) -> AnnotationActionDraft | None:
    plan = state.get("annotation_plan")
    if plan and plan.proposed_actions:
        return plan.proposed_actions[0]
    return None


def _persist_annotation_assistant_message(
    db: Session,
    session: CopilotSession,
    state: dict[str, Any],
    assistant_text: str,
    collected: list[dict[str, Any]],
    *,
    fallback: dict[str, Any] | None = None,
) -> None:
    sess_service.add_message(
        db,
        session.id,
        "assistant",
        _annotation_content(state, assistant_text, collected, fallback=fallback),
    )


def _finalize_run(
    db: Session,
    session: CopilotSession,
    result: dict[str, Any],
    collected: list[dict[str, Any]],
    user_content: str,
    *,
    event_cursor: int = 0,
    merge_result_events: bool = True,
) -> dict[str, Any]:
    cfg = result.get("pipeline_config") or {}
    if cfg:
        _persist_pipeline(db, session, cfg)

    job_id = result.get("job_id") or session.job_id
    if job_id:
        session.job_id = job_id

    status = result.get("status") or "completed"
    if status not in ("failed", "waiting_approval"):
        status = "completed"
    session.status = status
    session.current_step = None
    db.commit()

    if merge_result_events:
        collected.extend(_merge_events(result)[event_cursor:])

    summary = result.get("plan_summary") or "流水线步骤已完成"
    assistant_text = summary
    if result.get("error"):
        assistant_text = f"失败：{result['error']}"

    _persist_annotation_assistant_message(
        db, session, result, assistant_text, collected
    )

    done_ev = {"type": "done", "message": assistant_text, "job_id": session.job_id}
    collected.append(done_ev)

    return {"status": session.status, "events": collected, "job_id": session.job_id}


async def run_approval_resume(
    db: Session,
    user: User,
    session: CopilotSession,
    pending: CopilotPendingAction,
    approved: bool | None,
    comment: str | None = None,
    *,
    edited_arguments: dict[str, Any] | None = None,
    response: str | None = None,
) -> dict[str, Any]:
    if sess_service.pending_review_kind(pending) == "clarification":
        if edited_arguments is not None:
            raise ValueError("澄清卡不接受 edited_arguments")
        if not response:
            raise ValueError("澄清卡需要 response")
        return _resume_annotation_clarification(db, user, session, pending, response)

    is_annotation = pending.tool_name.startswith("annotation:")
    if is_annotation:
        if approved is None:
            raise ValueError("标注审批需要 approved")
        if response is not None:
            raise ValueError("标注审批不接受 clarification response")
        if approved:
            graph = get_compiled_graph()
            config = {"configurable": {"thread_id": session.graph_thread_id}}
            snap = graph.get_state(config)
            action, envelope = _annotation_action_from_pending(
                pending,
                edited_arguments,
                snap.values.get("annotation_capsule"),
            )
            hint = _annotation_hint_from_envelope(envelope)
            capsule = build_annotation_context_capsule(
                db, user, hint, session.goal_text or "标注操作"
            )
            from app.copilot.annotation.actions import validate_annotation_action

            validate_annotation_action(db, user, action, capsule)
            envelope["action"] = {
                "action_type": action.action_type,
                "arguments": action.arguments,
            }
            pending.arguments_json = json.dumps(envelope, ensure_ascii=False)

            plan = snap.values.get("annotation_plan")
            if plan is not None:
                plan = plan.model_copy(update={"proposed_actions": [action]})
            graph.update_state(
                config,
                {"annotation_capsule": capsule, "annotation_plan": plan},
            )

    if is_annotation and not approved:
        pending.decision = "rejected"
        pending.comment = comment
        pending.decided_at = datetime.now(timezone.utc)
        session.status = "active"
        db.commit()
        collected: list[dict[str, Any]] = []
        set_run_context(
            CopilotRunContext(
                db=db, user=user, session_id=session.id, on_event=collected.append
            )
        )
        graph = get_compiled_graph()
        config = {"configurable": {"thread_id": session.graph_thread_id}}
        event_cursor = _event_cursor(graph.get_state(config))
        result = graph.invoke(
            Command(resume={"approved": False, "comment": comment}), config=config
        )
        snap = graph.get_state(config)
        if _extract_interrupts(snap):
            return _handle_interrupt(db, session, snap, collected, "")
        finalized = _finalize_run(
            db,
            session,
            result,
            collected,
            "",
            event_cursor=event_cursor,
            merge_result_events=False,
        )
        session.status = "active"
        db.commit()
        finalized["status"] = "active"
        return finalized

    pending.decision = "approved" if approved else "rejected"
    pending.comment = comment
    pending.approved_by_user_id = user.id if approved else None
    pending.decided_at = datetime.now(timezone.utc)
    session.status = "active" if approved else "failed"
    db.commit()

    if not approved:
        sess_service.add_message(
            db,
            session.id,
            "assistant",
            {"text": comment or "已拒绝操作", "rejected": True},
        )
        graph = get_compiled_graph()
        config = {"configurable": {"thread_id": session.graph_thread_id}}
        graph.invoke(
            Command(resume={"approved": False, "comment": comment}),
            config=config,
        )
        return {"status": "failed", "events": [{"type": "done", "message": "已拒绝"}]}

    # Annotation graph owns typed apply/verification after the reviewed state
    # patch above; legacy tools retain their existing execution path.
    if is_annotation:
        collected: list[dict[str, Any]] = []
        set_run_context(
            CopilotRunContext(
                db=db, user=user, session_id=session.id, on_event=collected.append)
        )
        graph = get_compiled_graph()
        config = {"configurable": {"thread_id": session.graph_thread_id}}
        event_cursor = _event_cursor(graph.get_state(config))
        result = graph.invoke(
            Command(
                resume={
                    "approved": True,
                    "comment": comment,
                    "action": action.model_dump(),
                }
            ),
            config=config,
        )
        snap = graph.get_state(config)
        if _extract_interrupts(snap):
            return _handle_interrupt(db, session, snap, collected, "")
        return _finalize_run(
            db,
            session,
            result,
            collected,
            "",
            event_cursor=event_cursor,
            merge_result_events=False,
        )

    # Execute legacy tool then resume graph.
    try:
        tool_result = await _execute_approved_tool(
            db, user, session, pending.tool_name, json.loads(pending.arguments_json)
        )
    except (ValueError, RuntimeError) as exc:
        session.status = "failed"
        db.commit()
        raise exc

    job = tool_result.get("job")
    if job:
        session.job_id = job.get("id", session.job_id)
        db.commit()

    collected: list[dict[str, Any]] = [
        {"type": "tool", "tool": pending.tool_name, "message": "已执行批准的操作"}
    ]

    set_run_context(CopilotRunContext(db=db, user=user, session_id=session.id))

    graph = get_compiled_graph()
    config = {"configurable": {"thread_id": session.graph_thread_id}}
    resume_val = {"approved": True, "comment": comment, "tool_result": tool_result}

    state_patch: CopilotGraphState = {"job_id": session.job_id}
    graph.update_state(config, state_patch)

    event_cursor = _event_cursor(graph.get_state(config))
    result = graph.invoke(Command(resume=resume_val), config=config)

    snap = graph.get_state(config)
    if _extract_interrupts(snap):
        return _handle_interrupt(db, session, snap, collected, "")

    return _finalize_run(
        db, session, result, collected, "", event_cursor=event_cursor
    )


def stream_sse_events(events: list[dict[str, Any]]) -> Iterator[str]:
    for ev in events:
        payload = json.dumps(ev, ensure_ascii=False)
        yield f"event: {ev.get('type', 'message')}\ndata: {payload}\n\n"

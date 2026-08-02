"""Run Copilot graph — message turn, approval resume, SSE events."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Callable, Iterator
from typing import Any

from langgraph.types import Command
from sqlalchemy.orm import Session

from app.config import get_settings
from app.copilot.context import CopilotRunContext, set_run_context
from app.copilot.graph import get_compiled_graph
from app.copilot.state import CopilotGraphState
from app.db_models import CopilotPendingAction, CopilotSession, User
from app.realtime import emit_copilot_event, emit_job_log
from app.services import copilot_session as sess_service
from app.services import copilot_tools
from app.services.pipeline_config import PipelineConfig


def _merge_events(result: dict[str, Any]) -> list[dict[str, Any]]:
    return list(result.get("events") or [])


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
            "[copilot] 任务已创建",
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
    event_sink: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """Run one user message through the LLM agent graph."""
    settings = get_settings()
    if not settings.copilot_enabled:
        raise RuntimeError("Copilot 未启用")

    pending = sess_service.get_pending_action(db, session.id)
    if pending:
        raise RuntimeError("会话有待审批操作，请先批准或拒绝")

    initial: CopilotGraphState = {
        "session_id": session.id,
        "user_id": user.id,
        "user_message": content,
        "goal": session.goal_text or content,
        "job_id": session.job_id,
        "events": [],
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
        CopilotRunContext(db=db, user=user, session_id=session.id, on_event=on_event)
    )

    graph = get_compiled_graph()
    config = {"configurable": {"thread_id": session.graph_thread_id}}

    result = graph.invoke(initial, config=config)

    snap = graph.get_state(config)
    if _extract_interrupts(snap):
        return _handle_interrupt(db, session, snap, collected, content)

    return _finalize_run(db, session, result, collected, content)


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
    # Use `or` instead of `.get(default)` because the key may be present
    # with an empty-string value, which .get() won't replace.
    summary = interrupt_val.get("summary") or f"批准执行 {tool_name}"
    # Preserve any LLM conversational text emitted before the tool call
    llm_content = interrupt_val.get("content", "")

    pa = sess_service.create_pending_action(
        db, session.id, tool_name, arguments, risk, summary
    )

    ev: dict[str, Any] = {
        "type": "interrupt",
        "pending_action": sess_service.pending_action_to_dict(pa),
        "summary": summary,
    }
    # For ask_human, include question/options directly for the frontend card
    if tool_name == "ask_human":
        ev["question"] = arguments.get("question") or summary
        ev["options"] = arguments.get("options") or []
    collected.append(ev)

    # Use the LLM content as the message text if available; otherwise fall
    # back to the summary so the chat still shows *something*.
    message_text = llm_content.strip() or summary
    sess_service.add_message(
        db,
        session.id,
        "assistant",
        {"text": message_text, "interrupt": True, "pending_action_id": pa.id},
    )

    return {
        "status": "waiting_approval",
        "events": collected,
        "pending_action": sess_service.pending_action_to_dict(pa),
    }


def _generate_summary(result: dict[str, Any]) -> str:
    """Have the LLM generate a user-facing summary of what the pipeline did."""
    from app.copilot.llm import invoke_llm_prompt, llm_available

    events = result.get("events") or []
    cfg = result.get("pipeline_config") or {}
    intent = result.get("intent_type") or "chat"
    steps = result.get("steps") or []

    # Collect structured facts from events
    facts: list[str] = []
    for ev in events:
        t = ev.get("type", "")
        tool = ev.get("tool", "")
        if t == "plan":
            facts.append(
                f"plan: {ev.get('message', '')} (steps: {ev.get('steps', steps)})"
            )
        elif t == "tool" and tool:
            details = {k: v for k, v in ev.items() if k not in ("type", "tool")}
            facts.append(f"executed {tool}: {details}")
        elif t == "done":
            facts.append(f"done: {ev.get('target', ev.get('message', ''))}")
        elif t == "interrupt":
            facts.append(f"interrupt: {ev.get('approved', 'pending')}")

    if not facts and not cfg:
        return ""

    prompt = f"""Summarize in 2-3 concise Chinese sentences what the WAVE platform agent just did for the user.

Intent type: {intent}
Steps executed: {steps}
Facts: {facts}
Pipeline config keys: {list(cfg.keys()) if cfg else 'none'}

Reply only with the summary, no extra text."""

    if llm_available():
        try:
            summary = invoke_llm_prompt(prompt)
            if summary:
                return summary.strip()
        except Exception:
            pass

    # Fallback
    if intent == "workflow":
        wf = cfg.get("workflow") or {}
        action = wf.get("action", "")
        name = wf.get("name", "")
        if action == "created":
            return f"已创建工作流 {name}"
        if action == "run":
            return "已执行工作流"
        return "工作流操作已完成"
    if steps:
        return " → ".join(steps)
    return "操作已完成"


def _finalize_run(
    db: Session,
    session: CopilotSession,
    result: dict[str, Any],
    collected: list[dict[str, Any]],
    user_content: str,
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

    for ev in _merge_events(result):
        if ev not in collected:
            collected.append(ev)

    summary = result.get("plan_summary") or ""
    if not summary and result.get("error"):
        summary = result["error"]
    # For pipeline/workflow runs, generate a proper LLM summary
    intent = result.get("intent_type") or ""
    if intent in ("pipeline", "workflow"):
        generated = _generate_summary(result)
        if generated:
            summary = generated

    sess_service.add_message(
        db, session.id, "assistant", {"text": summary, "events": collected}
    )

    done_ev = {"type": "done", "message": summary, "job_id": session.job_id}
    collected.append(done_ev)

    return {"status": session.status, "events": collected, "job_id": session.job_id}


async def run_approval_resume(
    db: Session,
    user: User,
    session: CopilotSession,
    pending: CopilotPendingAction,
    approved: bool,
    comment: str | None = None,
) -> dict[str, Any]:
    pending.decision = "approved" if approved else "rejected"
    pending.comment = comment
    session.status = "active" if approved else "failed"
    db.commit()

    if not approved:
        sess_service.add_message(
            db,
            session.id,
            "assistant",
            {"text": comment or "操作已拒绝", "rejected": True},
        )
        graph = get_compiled_graph()
        config = {"configurable": {"thread_id": session.graph_thread_id}}
        graph.invoke(
            Command(resume={"approved": False, "comment": comment}),
            config=config,
        )
        return {
            "status": "failed",
            "events": [{"type": "done", "message": "操作已拒绝"}],
        }

    # ask_human: resume the graph with the user's answer
    if pending.tool_name == "ask_human":
        set_run_context(CopilotRunContext(db=db, user=user, session_id=session.id))
        graph = get_compiled_graph()
        config = {"configurable": {"thread_id": session.graph_thread_id}}
        resume_val = {"answer": comment or ""}
        try:
            result = graph.invoke(Command(resume=resume_val), config=config)
        except Exception as exc:
            session.status = "failed"
            db.commit()
            return {
                "status": "failed",
                "events": [{"type": "error", "message": str(exc)}],
            }
        db.refresh(session)
        return _finalize_run(db, session, result, [], "")

    # Execute tool then resume graph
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
        {
            "type": "tool",
            "tool": pending.tool_name,
            "message": f"已执行 {pending.tool_name}",
        }
    ]

    set_run_context(CopilotRunContext(db=db, user=user, session_id=session.id))

    graph = get_compiled_graph()
    config = {"configurable": {"thread_id": session.graph_thread_id}}
    resume_val = {"approved": True, "comment": comment, "tool_result": tool_result}

    state_patch: CopilotGraphState = {"job_id": session.job_id}
    graph.update_state(config, state_patch)

    result = graph.invoke(Command(resume=resume_val), config=config)

    snap = graph.get_state(config)
    if _extract_interrupts(snap):
        return _handle_interrupt(db, session, snap, collected, "")

    return _finalize_run(db, session, result, collected, "")


def stream_sse_events(events: list[dict[str, Any]]) -> Iterator[str]:
    for ev in events:
        payload = json.dumps(ev, ensure_ascii=False)
        yield f"event: {ev.get('type', 'message')}\ndata: {payload}\n\n"

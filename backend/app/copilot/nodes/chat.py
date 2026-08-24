"""General chat — LLM conversation when message is not a pipeline/workflow request."""

from __future__ import annotations

import asyncio
from typing import Any

from app.copilot.context import get_run_context
from app.copilot.llm import (
    astream_llm_prompt,
    llm_available,
    is_balance_error,
    BALANCE_FALLBACK,
)
from app.copilot.state import CopilotGraphState


def chat_agent_node(state: CopilotGraphState) -> dict[str, Any]:
    msg = (state.get("user_message") or "").strip()

    if not llm_available():
        return {
            "status": "failed",
            "error": "LLM not configured",
            "events": [{"type": "error", "message": "LLM not configured"}],
        }

    if not msg:
        return {
            "status": "completed",
            "plan_summary": "",
            "events": [],
        }

    ctx = get_run_context()
    reasoning_parts: list[str] = []

    def _emit(token: str) -> None:
        if ctx.on_event and callable(ctx.on_event):
            ctx.on_event({"type": "token", "token": token})

    def _reasoning(token: str) -> None:
        reasoning_parts.append(token)
        if ctx.on_event and callable(ctx.on_event):
            ctx.on_event({"type": "reasoning", "token": token})

    try:
        reply = asyncio.run(
            astream_llm_prompt(msg, on_token=_emit, on_reasoning=_reasoning)
        )
    except Exception as exc:
        if is_balance_error(exc):
            return {
                "status": "failed",
                "error": "balance",
                "plan_summary": BALANCE_FALLBACK,
                "events": [{"type": "error", "message": BALANCE_FALLBACK}],
            }
        return {
            "status": "failed",
            "error": str(exc),
            "events": [{"type": "error", "message": str(exc)}],
        }

    if not reply:
        return {
            "status": "failed",
            "error": "empty response",
            "events": [{"type": "error", "message": "empty response"}],
        }

    reasoning_text = "".join(reasoning_parts).strip() if reasoning_parts else None

    return {
        "status": "completed",
        "plan_summary": reply,
        "events": [
            {
                "type": "message",
                "message": reply,
                **({"reasoning": reasoning_text} if reasoning_text else {}),
            }
        ],
    }

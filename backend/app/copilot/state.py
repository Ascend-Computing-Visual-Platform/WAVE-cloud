"""LangGraph state for Copilot workflow."""

from __future__ import annotations

import operator
from typing import Annotated, Any, Literal, TypedDict

from langgraph.graph.message import add_messages


class CopilotGraphState(TypedDict, total=False):
    session_id: str
    user_id: int
    user_message: str
    goal: str
    constraints: dict[str, Any]
    steps: list[str]
    step_index: int
    plan_summary: str
    pipeline_config: dict[str, Any]
    messages: Annotated[list[Any], add_messages]
    events: Annotated[list[dict[str, Any]], operator.add]
    status: Literal["active", "waiting_approval", "completed", "failed"]
    job_id: str | None
    pending_tool: str | None
    pending_arguments: dict[str, Any] | None
    error: str | None
    wants_cloud: bool
    wants_compression: bool
    intent_type: Literal["chat", "pipeline", "workflow"]

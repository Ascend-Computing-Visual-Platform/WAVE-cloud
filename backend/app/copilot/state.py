"""LangGraph state for Copilot workflow."""

from __future__ import annotations

import operator
from typing import Annotated, Any, Literal, TypedDict

from langgraph.graph.message import add_messages

from app.copilot.annotation.contracts import (
    AnnotationContextCapsule,
    AnnotationContextHint,
    AnnotationMission,
    AnnotationPlan,
    AnnotationScope,
    ApplyResult,
    VerificationResult,
)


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
    intent_type: Literal["chat", "pipeline", "workflow", "annotation"]
    annotation_hint: AnnotationContextHint | None
    annotation_resolved_scope: AnnotationScope | None
    annotation_capsule: AnnotationContextCapsule | None
    annotation_mission: AnnotationMission | None
    annotation_plan: AnnotationPlan | None
    annotation_step_count: int
    annotation_apply_result: ApplyResult | None
    annotation_verification: VerificationResult | None
    annotation_route: Literal[
        "scope", "context", "readiness", "planner", "policy", "review", "apply", "verify", "coach"
    ] | None
    annotation_review_kind: Literal["approval", "clarification"] | None
    annotation_review_outcome: Literal[
        "approved", "rejected", "clarified", "cancelled"
    ] | None

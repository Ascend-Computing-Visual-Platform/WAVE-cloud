"""Bounded annotation subgraph embedded in the existing Copilot graph."""

from __future__ import annotations

from typing import Literal

from langgraph.graph import END, StateGraph

from app.copilot.annotation.nodes import (
    MAX_ANNOTATION_STEPS,
    annotation_apply,
    annotation_coach,
    annotation_context,
    annotation_planner,
    annotation_policy,
    annotation_readiness,
    annotation_review,
    annotation_scope,
    annotation_verify,
)
from app.copilot.state import CopilotGraphState


def _next_route(
    state: CopilotGraphState, default: str
) -> Literal[
    "scope", "context", "readiness", "planner", "policy", "review", "apply", "verify", "coach"
]:
    if int(state.get("annotation_step_count") or 0) >= MAX_ANNOTATION_STEPS:
        return "coach"
    return default  # type: ignore[return-value]


def _policy_route(state: CopilotGraphState) -> Literal["review", "coach"]:
    if int(state.get("annotation_step_count") or 0) >= MAX_ANNOTATION_STEPS:
        return "coach"
    return "review" if state.get("annotation_route") == "review" else "coach"


def _review_route(state: CopilotGraphState) -> Literal["scope", "apply", "coach"]:
    if int(state.get("annotation_step_count") or 0) >= MAX_ANNOTATION_STEPS:
        return "coach"
    outcome = state.get("annotation_review_outcome")
    if outcome == "clarified":
        return "scope"
    return "apply" if outcome == "approved" else "coach"


def build_annotation_subgraph():
    """Compile without a checkpointer; the root graph owns the thread checkpoint."""
    graph = StateGraph(CopilotGraphState)
    graph.add_node("annotation_scope", annotation_scope)
    graph.add_node("annotation_context", annotation_context)
    graph.add_node("annotation_readiness", annotation_readiness)
    graph.add_node("annotation_planner", annotation_planner)
    graph.add_node("annotation_policy", annotation_policy)
    graph.add_node("annotation_review", annotation_review)
    graph.add_node("annotation_apply", annotation_apply)
    graph.add_node("annotation_verify", annotation_verify)
    graph.add_node("annotation_coach", annotation_coach)
    graph.set_entry_point("annotation_scope")
    graph.add_conditional_edges(
        "annotation_scope", lambda state: _next_route(state, "context"),
        {"context": "annotation_context", "coach": "annotation_coach"},
    )
    graph.add_conditional_edges(
        "annotation_context", lambda state: _next_route(state, "readiness"),
        {"readiness": "annotation_readiness", "coach": "annotation_coach"},
    )
    graph.add_conditional_edges(
        "annotation_readiness", lambda state: _next_route(state, "planner"),
        {"planner": "annotation_planner", "coach": "annotation_coach"},
    )
    graph.add_conditional_edges(
        "annotation_planner", lambda state: _next_route(state, "policy"),
        {"policy": "annotation_policy", "coach": "annotation_coach"},
    )
    graph.add_conditional_edges(
        "annotation_policy", _policy_route,
        {"review": "annotation_review", "coach": "annotation_coach"},
    )
    graph.add_conditional_edges(
        "annotation_review", _review_route,
        {
            "scope": "annotation_scope",
            "apply": "annotation_apply",
            "coach": "annotation_coach",
        },
    )
    graph.add_conditional_edges(
        "annotation_apply", lambda state: _next_route(state, "verify"),
        {"verify": "annotation_verify", "coach": "annotation_coach"},
    )
    graph.add_conditional_edges(
        "annotation_verify", lambda state: _next_route(state, "coach"),
        {"coach": "annotation_coach"},
    )
    graph.add_edge("annotation_coach", END)
    return graph.compile()


__all__ = ["MAX_ANNOTATION_STEPS", "build_annotation_subgraph"]

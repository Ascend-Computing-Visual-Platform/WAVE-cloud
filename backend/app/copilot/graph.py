"""LangGraph workflow definition."""

from __future__ import annotations

from typing import Any, Literal

from langgraph.graph import END, StateGraph

from app.copilot import checkpointer as _checkpoint_mod
from app.copilot.annotation.graph import build_annotation_subgraph
from app.copilot.context import get_run_context
from app.copilot.nodes.chat import chat_agent_node
from app.copilot.nodes.compression import compression_agent_node
from app.copilot.nodes.dataset import dataset_agent_node as _dataset_impl
from app.copilot.nodes.deploy import deploy_agent_node
from app.copilot.nodes.intent import intent_parser_node
from app.copilot.nodes.model_config import model_config_agent_node
from app.copilot.nodes.planner import planner_node
from app.copilot.nodes.train import train_agent_node
from app.copilot.nodes.workflow import workflow_agent_node
from app.copilot.state import CopilotGraphState

_PIPELINE_STEPS = frozenset(
    {"dataset", "model_config", "compression", "train", "deploy", "workflow", "annotation"}
)

RouteTarget = Literal[
    "dataset",
    "model_config",
    "compression",
    "train",
    "deploy",
    "workflow",
    "annotation",
    "chat",
    "finish",
]


def _dataset_node(state: CopilotGraphState) -> dict[str, Any]:
    ctx = get_run_context()
    return _dataset_impl(state, db=ctx.db, user=ctx.user)


def _resolve_step_route(
    state: CopilotGraphState,
    *,
    default_when_empty: str = "dataset",
) -> RouteTarget:
    """Return the next graph node from steps/step_index, or finish when done."""
    steps = state.get("steps") or []
    if not steps:
        return default_when_empty  # type: ignore[return-value]
    idx = int(state.get("step_index") or 0)
    if idx >= len(steps):
        return "finish"
    step = steps[idx]
    if step in _PIPELINE_STEPS:
        return step  # type: ignore[return-value]
    return "finish"


def _detect_intent_type(state: CopilotGraphState) -> RouteTarget:
    """在 planner 之后按 intent_type 路由：对话 / 工作流 / 训练流水线。"""
    intent_type = state.get("intent_type") or "chat"
    if intent_type == "chat":
        return "chat"
    if intent_type == "workflow":
        return "workflow"
    if intent_type == "annotation":
        return "annotation"
    return _resolve_step_route(state)


def build_copilot_graph() -> StateGraph:
    g = StateGraph(CopilotGraphState)
    g.add_node("intent_parser", intent_parser_node)
    g.add_node("planner", planner_node)
    g.add_node("dataset", _dataset_node)
    g.add_node("model_config", model_config_agent_node)
    g.add_node("compression", compression_agent_node)
    g.add_node("train", train_agent_node)
    g.add_node("deploy", deploy_agent_node)
    g.add_node("workflow", workflow_agent_node)
    g.add_node("chat", chat_agent_node)
    g.add_node("annotation", build_annotation_subgraph())

    g.set_entry_point("intent_parser")
    g.add_edge("intent_parser", "planner")
    g.add_conditional_edges(
        "planner",
        _detect_intent_type,
        {
            "chat": "chat",
            "dataset": "dataset",
            "model_config": "model_config",
            "compression": "compression",
            "train": "train",
            "deploy": "deploy",
            "workflow": "workflow",
            "annotation": "annotation",
            "finish": END,
        },
    )

    for node in ("dataset", "model_config", "compression", "train"):
        g.add_conditional_edges(
            node,
            _resolve_step_route,
            {
                "dataset": "dataset",
                "model_config": "model_config",
                "compression": "compression",
                "train": "train",
                "deploy": "deploy",
                "workflow": "workflow",
                "finish": END,
            },
        )

    g.add_edge("deploy", END)
    g.add_edge("workflow", END)
    g.add_edge("chat", END)
    g.add_edge("annotation", END)
    return g


_compiled_graph = None


def get_compiled_graph():
    global _compiled_graph
    if _compiled_graph is None:
        graph = build_copilot_graph()
        _compiled_graph = graph.compile(checkpointer=_checkpoint_mod.get_checkpointer())
    return _compiled_graph

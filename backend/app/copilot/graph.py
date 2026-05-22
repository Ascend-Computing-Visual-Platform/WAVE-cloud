"""LangGraph workflow definition."""

from __future__ import annotations

from typing import Any, Literal

from langgraph.graph import END, StateGraph

from app.copilot import checkpointer as _checkpoint_mod
from app.copilot.context import get_run_context
from app.copilot.nodes.compression import compression_agent_node
from app.copilot.nodes.dataset import dataset_agent_node as _dataset_impl
from app.copilot.nodes.deploy import deploy_agent_node
from app.copilot.nodes.intent import intent_parser_node
from app.copilot.nodes.model_config import model_config_agent_node
from app.copilot.nodes.planner import planner_node
from app.copilot.nodes.train import train_agent_node
from app.copilot.state import CopilotGraphState


def _dataset_node(state: CopilotGraphState) -> dict[str, Any]:
    ctx = get_run_context()
    return _dataset_impl(state, db=ctx.db, user=ctx.user)


def _route_after_planner(state: CopilotGraphState) -> str:
    steps = state.get("steps") or []
    if not steps:
        return "dataset"
    idx = int(state.get("step_index") or 0)
    if idx >= len(steps):
        return "finish"
    return steps[idx]


def _route_next_step(
    state: CopilotGraphState,
) -> Literal["dataset", "model_config", "compression", "train", "deploy", "finish"]:
    steps = state.get("steps") or []
    idx = int(state.get("step_index") or 0)
    if idx >= len(steps):
        return "finish"
    step = steps[idx]
    if step in ("dataset", "model_config", "compression", "train", "deploy"):
        return step  # type: ignore[return-value]
    return "finish"


def build_copilot_graph() -> StateGraph:
    g = StateGraph(CopilotGraphState)
    g.add_node("intent_parser", intent_parser_node)
    g.add_node("planner", planner_node)
    g.add_node("dataset", _dataset_node)
    g.add_node("model_config", model_config_agent_node)
    g.add_node("compression", compression_agent_node)
    g.add_node("train", train_agent_node)
    g.add_node("deploy", deploy_agent_node)

    g.set_entry_point("intent_parser")
    g.add_edge("intent_parser", "planner")
    g.add_conditional_edges(
        "planner",
        _route_after_planner,
        {
            "dataset": "dataset",
            "model_config": "model_config",
            "compression": "compression",
            "train": "train",
            "deploy": "deploy",
            "finish": END,
        },
    )

    for node in ("dataset", "model_config", "compression", "train"):
        g.add_conditional_edges(
            node,
            _route_next_step,
            {
                "dataset": "dataset",
                "model_config": "model_config",
                "compression": "compression",
                "train": "train",
                "deploy": "deploy",
                "finish": END,
            },
        )

    g.add_edge("deploy", END)
    return g


_compiled_graph = None


def get_compiled_graph():
    global _compiled_graph
    if _compiled_graph is None:
        graph = build_copilot_graph()
        _compiled_graph = graph.compile(checkpointer=_checkpoint_mod.get_checkpointer())
    return _compiled_graph

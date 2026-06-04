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
from app.copilot.nodes.workflow import workflow_agent_node
from app.copilot.state import CopilotGraphState


def _dataset_node(state: CopilotGraphState) -> dict[str, Any]:
    ctx = get_run_context()
    return _dataset_impl(state, db=ctx.db, user=ctx.user)


def _workflow_node(state: CopilotGraphState) -> dict[str, Any]:
    return workflow_agent_node(state)


def _detect_intent_type(state: CopilotGraphState) -> str:
    """在 planner 之后检测意图类型，决定路由到工作流节点还是训练流水线。"""
    cfg = dict(state.get("pipeline_config") or {})
    workflow = cfg.get("workflow") or {}
    msg = (state.get("user_message") or state.get("goal") or "").lower()

    # 如果 planner 已经分配了步骤，走正常流水线
    steps = state.get("steps") or []
    if steps:
        return _route_after_planner(state)

    # 检测工作流相关意图
    workflow_keywords = ("工作流", "workflow", "流程", "pipeline")
    action_keywords = (
        "创建",
        "新建",
        "建立",
        "create",
        "make",
        "build",
        "列出",
        "查看",
        "显示",
        "list",
        "show",
        "运行",
        "执行",
        "跑",
        "run",
        "execute",
    )

    is_workflow = any(k in msg for k in workflow_keywords) and any(
        k in msg for k in action_keywords
    )

    if is_workflow or workflow.get("action"):
        return "workflow"

    return _route_after_planner(state)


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
) -> Literal[
    "dataset", "model_config", "compression", "train", "deploy", "workflow", "finish"
]:
    steps = state.get("steps") or []
    idx = int(state.get("step_index") or 0)
    if idx >= len(steps):
        return "finish"
    step = steps[idx]
    if step in (
        "dataset",
        "model_config",
        "compression",
        "train",
        "deploy",
        "workflow",
    ):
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
    g.add_node("workflow", _workflow_node)

    g.set_entry_point("intent_parser")
    g.add_edge("intent_parser", "planner")
    g.add_conditional_edges(
        "planner",
        _detect_intent_type,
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
                "workflow": "workflow",
                "finish": END,
            },
        )

    g.add_edge("deploy", END)
    g.add_edge("workflow", END)
    return g


_compiled_graph = None


def get_compiled_graph():
    global _compiled_graph
    if _compiled_graph is None:
        graph = build_copilot_graph()
        _compiled_graph = graph.compile(checkpointer=_checkpoint_mod.get_checkpointer())
    return _compiled_graph

"""Tests for Copilot intent routing and graph helpers."""

from __future__ import annotations

from app.copilot.graph import _detect_intent_type, _resolve_step_route
from app.copilot.intent_keywords import parse_workflow_intent
from app.copilot.nodes.intent import classify_intent
from app.copilot.nodes.planner import planner_node


def test_classify_greeting_as_chat() -> None:
    assert classify_intent("你好") == "chat"
    assert classify_intent("Hello") == "chat"
    assert classify_intent("你能做什么？") == "chat"


def test_classify_empty_as_chat() -> None:
    assert classify_intent("") == "chat"
    assert classify_intent("   ") == "chat"


def test_classify_training_as_pipeline() -> None:
    assert classify_intent("用最新数据集训 10 epoch") == "pipeline"
    assert classify_intent("训练一个小模型") == "pipeline"


def test_classify_annotation_goal_without_regressing_training() -> None:
    assert classify_intent("我要做安全帽检测") == "annotation"
    assert classify_intent("请帮我配置多边形标注") == "annotation"
    assert classify_intent("训练安全帽检测模型") == "pipeline"


def test_classify_workflow_intent() -> None:
    assert classify_intent("创建一个目标检测工作流") == "workflow"
    assert classify_intent("列出我的工作流") == "workflow"


def test_pipeline_vs_workflow_without_action() -> None:
    assert classify_intent("训练工作流") == "pipeline"


def test_parse_workflow_intent_create() -> None:
    intent = parse_workflow_intent("创建一个名为「检测流」的工作流")
    assert intent["wants_create"] is True
    assert intent["wants_list"] is False


def test_planner_strips_optional_steps() -> None:
    result = planner_node(
        {
            "intent_type": "pipeline",
            "wants_compression": False,
            "wants_cloud": False,
        }
    )
    assert result["steps"] == ["dataset", "model_config", "train"]


def test_planner_workflow_single_step() -> None:
    result = planner_node({"intent_type": "workflow"})
    assert result["steps"] == ["workflow"]


def test_detect_intent_type_routes_chat() -> None:
    assert _detect_intent_type({"intent_type": "chat"}) == "chat"


def test_detect_intent_type_routes_annotation_subgraph() -> None:
    assert _detect_intent_type({"intent_type": "annotation"}) == "annotation"


def test_resolve_step_route_finish_when_done() -> None:
    assert _resolve_step_route({"steps": ["dataset"], "step_index": 1}) == "finish"


def test_resolve_step_route_next_dataset() -> None:
    assert (
        _resolve_step_route({"steps": ["dataset", "train"], "step_index": 0})
        == "dataset"
    )

"""Tool registry with risk levels."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

RiskLevel = Literal["low", "medium", "high"]

RISK_LEVELS: frozenset[str] = frozenset({"low", "medium", "high"})


@dataclass(frozen=True)
class ToolSpec:
    name: str
    risk: RiskLevel
    description: str
    requires_approval: bool = False


_TOOLS: dict[str, ToolSpec] = {
    "list_datasets": ToolSpec("list_datasets", "low", "列出用户数据集"),
    "list_jobs": ToolSpec("list_jobs", "low", "列出训练任务"),
    "list_train_repos": ToolSpec("list_train_repos", "low", "列出 CodeArts 绑定"),
    "validate_workflow": ToolSpec("validate_workflow", "low", "校验工作流图"),
    "translate_dsl": ToolSpec("translate_dsl", "low", "DSL 转 PyTorch 预览（stub）"),
    "create_dataset": ToolSpec(
        "create_dataset", "medium", "创建数据集", requires_approval=True
    ),
    "create_job": ToolSpec(
        "create_job", "high", "创建训练任务", requires_approval=True
    ),
    "create_and_start_job": ToolSpec(
        "create_and_start_job",
        "high",
        "创建并启动训练任务",
        requires_approval=True,
    ),
    "start_job": ToolSpec("start_job", "high", "启动本地训练", requires_approval=True),
    "migrate_job": ToolSpec(
        "migrate_job", "high", "迁移任务到云端", requires_approval=True
    ),
    "run_copilot_script": ToolSpec(
        "run_copilot_script", "high", "运行白名单脚本", requires_approval=True
    ),
    # Workflow tools
    "list_workflows": ToolSpec("list_workflows", "low", "列出用户工作流"),
    "get_workflow": ToolSpec("get_workflow", "low", "获取工作流详情"),
    "create_workflow": ToolSpec(
        "create_workflow", "medium", "创建新工作流", requires_approval=True
    ),
    "update_workflow": ToolSpec(
        "update_workflow", "medium", "更新工作流定义", requires_approval=True
    ),
    "run_workflow": ToolSpec(
        "run_workflow", "high", "执行工作流", requires_approval=True
    ),
}


def list_tools() -> list[ToolSpec]:
    return list(_TOOLS.values())


def get_tool(name: str) -> ToolSpec | None:
    return _TOOLS.get(name)


def needs_approval(tool_name: str, *, force: bool) -> bool:
    spec = get_tool(tool_name)
    if not spec:
        return force
    if spec.risk == "high":
        return True
    if force and spec.risk in ("medium", "high"):
        return True
    return spec.requires_approval and force

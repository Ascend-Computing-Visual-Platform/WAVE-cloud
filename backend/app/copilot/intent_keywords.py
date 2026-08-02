"""Shared intent keyword tables for Copilot classification and workflow parsing."""

from __future__ import annotations

from typing import Any

WORKFLOW_KEYWORDS = ("工作流", "workflow", "流程", "pipeline")

WORKFLOW_ACTION_KEYWORDS = (
    "创建",
    "新建",
    "建立",
    "生成",
    "create",
    "make",
    "build",
    "generate",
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

CREATE_KEYWORDS = (
    "创建",
    "新建",
    "建立",
    "生成",
    "create",
    "make",
    "build",
    "generate",
)
LIST_KEYWORDS = ("列出", "查看", "显示", "list", "show", "get")
RUN_KEYWORDS = ("运行", "执行", "跑", "run", "execute", "start")

PIPELINE_KEYWORDS = (
    "训练",
    "train",
    "epoch",
    "数据集",
    "dataset",
    "模型",
    "model",
    "量化",
    "蒸馏",
    "剪枝",
    "压缩",
    "部署",
    "迁移",
    "云端",
    "cloud",
    "deploy",
    "微调",
    "fine-tune",
    "finetune",
    "标注",
    "annotation",
    "任务",
    "job",
    "distill",
    "prune",
    "quant",
)


def _contains_any(text: str, keywords: tuple[str, ...]) -> bool:
    return any(k in text for k in keywords)


def is_workflow_intent(text: str) -> bool:
    t = text.lower()
    return _contains_any(t, WORKFLOW_KEYWORDS) and _contains_any(
        t, WORKFLOW_ACTION_KEYWORDS
    )


def is_pipeline_intent(text: str) -> bool:
    return _contains_any(text.lower(), PIPELINE_KEYWORDS)


def parse_workflow_intent(text: str) -> dict[str, Any]:
    """Parse create / list / run workflow intent from user message."""
    t = text.lower()

    wants_create = _contains_any(t, CREATE_KEYWORDS) and _contains_any(
        t, WORKFLOW_KEYWORDS
    )
    wants_list = _contains_any(t, LIST_KEYWORDS) and _contains_any(
        t, WORKFLOW_KEYWORDS[:3]
    )
    wants_run = _contains_any(t, RUN_KEYWORDS) and _contains_any(
        t, WORKFLOW_KEYWORDS[:3]
    )

    name = None
    for prefix in ("叫做", "名为", "名称", "叫", "named", "called", "name"):
        if prefix in t:
            idx = t.index(prefix) + len(prefix)
            rest = text[idx:].strip()
            for quote in ('"', "'", '"', "'", "「"):
                if quote in rest:
                    after_q = rest.split(quote, 1)[1]
                    for close_q in ('"', "'", '"', "'", "」"):
                        if close_q in after_q:
                            name = after_q.split(close_q)[0].strip()
                            break
                    break
            if not name:
                name = (
                    rest.split("。")[0]
                    .split("，")[0]
                    .split(",")[0]
                    .split(".")[0]
                    .strip()[:50]
                )
            break

    # Fallback: extract meaningful phrase by stripping action + workflow keywords
    if not name and wants_create:
        raw = text
        # Remove common prefixes
        for kw in (
            "生成一个",
            "创建一个",
            "新建一个",
            "建立一个",
            "生成",
            "创建",
            "新建",
            "建立",
            "generate a",
            "create a",
            "build a",
            "make a",
            "generate",
            "create",
            "build",
            "make",
        ):
            if raw.lower().startswith(kw):
                raw = raw[len(kw) :].strip()
                break
        # Remove workflow keywords at end
        for kw in ("workflow", "工作流", "的流程", "流程"):
            kw_lower = kw.lower()
            idx = raw.lower().rfind(kw_lower)
            if idx >= 0:
                before = raw[:idx].strip()
                if before:
                    raw = before
                break
        raw = raw.strip().strip("。，,.的").strip()
        if raw and len(raw) >= 2:
            name = raw[:50]

    return {
        "wants_create": wants_create,
        "wants_list": wants_list,
        "wants_run": wants_run,
        "name": name or "My Workflow",
    }

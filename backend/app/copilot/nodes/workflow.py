"""Workflow management step — 创建 / 查询 / 执行用户工作流。

职责：
- 解析用户意图中的工作流相关需求
- 调用 copilot_tools 创建或查询工作流
- 可选：使用 LLM 生成工作流定义
"""

from __future__ import annotations

import json
from typing import Any

from app.copilot.state import CopilotGraphState
from app.copilot.context import get_run_context


def _parse_workflow_intent(text: str) -> dict[str, Any]:
    """解析用户消息中的工作流意图。"""
    t = text.lower()

    wants_create = any(
        k in t for k in ("创建", "新建", "建立", "create", "make", "build")
    ) and any(k in t for k in ("工作流", "workflow", "流程", "pipeline"))

    wants_list = any(k in t for k in ("列出", "查看", "显示", "list", "show", "get")) and any(
        k in t for k in ("工作流", "workflow", "流程")
    )

    wants_run = any(
        k in t for k in ("运行", "执行", "跑", "run", "execute", "start")
    ) and any(k in t for k in ("工作流", "workflow", "流程"))

    # 提取工作流名称
    name = None
    for prefix in ("叫", "名为", "名称", "name", "called", "named"):
        if prefix in t:
            idx = t.index(prefix) + len(prefix)
            rest = text[idx:].strip()
            # 取引号内容或到句尾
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

    return {
        "wants_create": wants_create,
        "wants_list": wants_list,
        "wants_run": wants_run,
        "name": name or "My Workflow",
    }


def workflow_agent_node(state: CopilotGraphState) -> dict[str, Any]:
    """处理工作流相关意图：创建、查询、执行工作流。"""
    ctx = get_run_context()
    msg = (state.get("user_message") or state.get("goal") or "").strip()
    intent = _parse_workflow_intent(msg)
    events: list[dict[str, Any]] = []
    cfg = dict(state.get("pipeline_config") or {})
    workflow_info = cfg.get("workflow") or {}

    # 查询工作流列表
    if intent["wants_list"]:
        from app.services.copilot_tools import list_workflows

        workflows = list_workflows(ctx.db, ctx.user)
        if workflows:
            names = [f"「{w['name']}」({w['step_count']}步)" for w in workflows[:5]]
            msg_text = f"你有 {len(workflows)} 个工作流：\n" + "\n".join(names)
        else:
            msg_text = "你还没有创建任何工作流。"
        events.append(
            {
                "type": "tool",
                "tool": "list_workflows",
                "message": msg_text,
                "workflows": workflows,
            }
        )
        workflow_info["action"] = "listed"
        workflow_info["count"] = len(workflows)

    # 创建工作流
    elif intent["wants_create"]:
        from app.services.copilot_tools import create_workflow

        name = intent["name"]

        # 尝试使用 LLM 生成工作流定义
        spec = _generate_workflow_spec_with_llm(msg)

        result = create_workflow(ctx.db, ctx.user, name, spec)
        events.append(
            {
                "type": "tool",
                "tool": "create_workflow",
                "message": f"已创建工作流「{result['name']}」(url_slug={result['url_slug']})",
                "workflow": result,
            }
        )
        workflow_info["action"] = "created"
        workflow_info["url_slug"] = result["url_slug"]
        workflow_info["name"] = result["name"]

    # 执行工作流
    elif intent["wants_run"]:
        from app.services.copilot_tools import list_workflows, run_workflow_by_slug

        # 找到最近的工作流
        workflows = list_workflows(ctx.db, ctx.user)
        if workflows:
            target = workflows[0]
            result = run_workflow_by_slug(ctx.db, ctx.user, target["url_slug"])
            events.append(
                {
                    "type": "tool",
                    "tool": "run_workflow",
                    "message": f"已执行工作流「{target['name']}」，状态: {result.get('status', 'unknown')}",
                    "run_result": result,
                }
            )
            workflow_info["action"] = "run"
            workflow_info["run_result"] = result
        else:
            events.append(
                {
                    "type": "tool",
                    "tool": "run_workflow",
                    "message": "没有找到可执行的工作流，请先创建一个。",
                }
            )

    else:
        events.append(
            {
                "type": "plan",
                "message": "未识别到工作流相关操作。",
            }
        )

    cfg["workflow"] = workflow_info
    idx = int(state.get("step_index") or 0) + 1

    return {
        "pipeline_config": cfg,
        "step_index": idx,
        "events": events,
    }


def _generate_workflow_spec_with_llm(description: str) -> dict[str, Any] | None:
    """尝试使用 LLM 根据描述生成工作流定义。"""
    try:
        from app.copilot.llm import get_chat_model
        from langchain_core.messages import HumanMessage

        llm = get_chat_model()
        if llm is None:
            return None

        prompt = f"""根据以下描述生成一个工作流定义（JSON格式）：

描述：{description}

要求：
1. 返回标准的 WorkflowSpec 格式
2. version: "1.0"
3. inputs: 输入定义数组
4. steps: 步骤数组，每个步骤包含 type, name, inputs
5. outputs: 输出定义数组

可用的步骤类型：
- wave/dataset_import@v1 (数据集导入)
- wave/bounding_box_annotation@v1 (BoundingBox标注)
- wave/training_config@v1 (训练配置)
- wave/model_export@v1 (模型导出)
- wave/api_deploy@v1 (API部署)
- roboflow_core/object_detection@v1 (目标检测)
- roboflow_core/filter@v1 (过滤)

只返回 JSON，不要包含其他内容。"""

        response = llm.invoke([HumanMessage(content=prompt)])
        content = response.content.strip()

        if "```json" in content:
            content = content.split("```json")[1].split("```")[0].strip()
        elif "```" in content:
            content = content.split("```")[1].split("```")[0].strip()

        spec = json.loads(content)
        if "version" not in spec:
            spec["version"] = "1.0"
        if "inputs" not in spec:
            spec["inputs"] = [{"type": "WorkflowImage", "name": "image"}]
        if "steps" not in spec:
            spec["steps"] = []
        if "outputs" not in spec:
            spec["outputs"] = []
        return spec
    except Exception:
        return None

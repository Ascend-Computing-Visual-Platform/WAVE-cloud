"""Agent 对话执行器。

未配置 LLM 时使用规则路由直接调用工具；配置 LLM 后可切换 LangGraph。
"""

from __future__ import annotations

import json
import re
from typing import Any

from langchain_core.messages import AIMessage, HumanMessage

from app.config import get_settings


def _tool_result_text(raw: str) -> tuple[bool, Any]:
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return False, raw
    return bool(data.get("ok")), data.get("data", data.get("error", data))


def _pick_tool(message: str) -> tuple[str, dict[str, Any]]:
    """简单意图路由（无 LLM）。"""
    if re.search(r"总览|概况|overview|平台.*状态|全部资源", message, re.I):
        return "get_full_status", {}
    if re.search(r"算力|gpu|executor|本地客户端|云端", message, re.I):
        return "list_compute_targets", {}
    if re.search(r"数据集|dataset", message, re.I):
        return "list_datasets", {}
    if re.search(r"训练任务|任务列表|jobs?", message, re.I):
        return "list_jobs", {}
    if re.search(r"模型文件|models?", message, re.I):
        return "list_models", {}
    if re.search(r"仓库|repo|codearts", message, re.I):
        return "list_repos", {}
    if re.search(r"搜索|查找|search", message, re.I):
        q = (
            re.sub(r".*(搜索|查找|search)\s*", "", message, flags=re.I).strip()
            or message
        )
        return "search_resources", {"query": q}
    if re.search(r"我是谁|个人资料|profile|用户信息", message, re.I):
        return "get_user_profile", {}

    return "", {}


def _format_tool_reply(tool_name: str, raw: str) -> str:
    ok, payload = _tool_result_text(raw)
    if not ok:
        return f"查询失败：{payload}"

    labels = {
        "get_full_status": "平台资源总览",
        "list_datasets": "数据集列表",
        "list_jobs": "训练任务列表",
        "list_models": "模型文件列表",
        "list_repos": "代码仓库绑定",
        "list_compute_targets": "可用算力目标",
        "get_platform_overview": "平台概览",
        "get_user_profile": "用户信息",
        "search_resources": "搜索结果",
    }
    title = labels.get(tool_name, tool_name)
    body = json.dumps(payload, ensure_ascii=False, indent=2)
    if len(body) > 4000:
        body = body[:4000] + "\n... (结果已截断)"
    return f"**{title}**\n\n```json\n{body}\n```"


def _invoke_tool(name: str, user_id: int, session_id: str, **kwargs: Any) -> str:
    """直接调用工具函数。"""
    from app.agent.tools import compute as compute_tools
    from app.agent.tools import platform as platform_tools

    mapping: dict[str, Any] = {
        "get_user_profile": platform_tools.get_user_profile_tool,
        "get_platform_overview": platform_tools.get_platform_overview_tool,
        "list_datasets": platform_tools.list_datasets_tool,
        "list_jobs": platform_tools.list_jobs_tool,
        "list_models": platform_tools.list_models_tool,
        "list_repos": platform_tools.list_repos_tool,
        "get_full_status": platform_tools.get_full_status_tool,
        "list_compute_targets": compute_tools.list_compute_targets_tool,
        "search_resources": platform_tools.search_resources_tool,
        "list_dataset_images": platform_tools.list_dataset_images_tool,
        "get_job_detail": platform_tools.get_job_detail_tool,
    }
    fn = mapping.get(name)
    if not fn:
        return json.dumps(
            {"ok": False, "error": f"未知工具: {name}"}, ensure_ascii=False
        )

    args: dict[str, Any] = {"user_id": user_id}
    if name == "search_resources":
        args["query"] = kwargs.get("query", "")
    elif name == "list_dataset_images":
        args["dataset_id"] = kwargs.get("dataset_id", "")
    elif name == "get_job_detail":
        args["job_id"] = kwargs.get("job_id", "")
    elif name.startswith("propose_"):
        args["session_id"] = session_id

    if hasattr(fn, "invoke"):
        return fn.invoke(args)
    return fn(**args)


async def run_agent_turn(
    *,
    user_id: int,
    session_id: str,
    message: str,
) -> tuple[str, list[str]]:
    """执行一轮对话，返回 (回复文本, pending_proposal_ids)。"""
    settings = get_settings()
    pending: list[str] = []

    if settings.agent_llm_api_key or settings.openai_api_key:
        try:
            from app.agent.graph import build_agent_graph

            graph = build_agent_graph()
            initial_state = {
                "messages": [HumanMessage(content=message)],
                "user_id": user_id,
                "session_id": session_id,
                "compute_target_kind": None,
                "compute_target_id": None,
                "pending_proposal_ids": [],
            }
            result = await graph.ainvoke(initial_state)
            reply = ""
            for msg in reversed(result.get("messages", [])):
                if isinstance(msg, AIMessage) and msg.content:
                    reply = str(msg.content)
                    break
            pending = list(result.get("pending_proposal_ids", []))
            if reply:
                return reply, pending
        except Exception:
            pass

    tool_name, kwargs = _pick_tool(message)
    if not tool_name:
        return (
            "我是 WAVE Agent，可以帮你查看平台资源。\n\n"
            "试试这些指令：\n"
            "- 「平台总览」— 数据集、任务、模型、仓库统计\n"
            "- 「列出数据集」\n"
            "- 「训练任务」\n"
            "- 「模型文件」\n"
            "- 「算力目标」\n"
            "- 「搜索 xxx」\n\n"
            "涉及修改代码、配置文件或启动训练的操作，我会生成**审批提案**，"
            "请在右侧审批面板确认后再执行。",
            pending,
        )

    raw = _invoke_tool(tool_name, user_id, session_id, **kwargs)
    return _format_tool_reply(tool_name, raw), pending

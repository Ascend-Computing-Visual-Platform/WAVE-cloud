"""WAVE Agent LangGraph 编排。

实现 WAVE Agent 闭环：gate → agent → tools → reflect → interrupt(审批)。

gate 节点：廉价探测，判断是否需要 LLM 推理。
agent 节点：LLM 决策。
tools 节点：执行工具。
reflect 节点：校验结果，决定是否重试或完成。
interrupt：Tier 2 操作暂停等待用户审批。
"""

from __future__ import annotations

import json
from typing import Annotated, Any, Literal, TypedDict

from langchain_core.messages import (
    AIMessage,
    BaseMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
)
from langchain_core.tools import BaseTool
from langgraph.graph import END, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode

from app.agent.policy import get_tool_risk_tier
from app.agent.schemas import RiskTier
from app.agent.tools.compute import COMPUTE_TOOLS
from app.agent.tools.platform import PLATFORM_TOOLS
from app.agent.tools.proposals import PROPOSAL_TOOLS

# ---------------------------------------------------------------------------
# 系统提示词
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = """你是 WAVE-cloud 的 AI Agent 助手。

## 能力
你可以帮助用户管理在 WAVE 平台上的所有资源：
- 数据集（查看、创建、标注进度、导出）
- 训练任务（查看、创建、启动、监控、迁移）
- 模型文件（查看、下载链接）
- 代码仓库（查看、绑定）
- 模型画布（DSL 翻译、工作流验证）
- 算力平台（本地客户端、云端 CodeArts）

## 行为准则
1. **先感知再行动**：优先使用只读工具了解当前状态，再决定是否需要写入操作。
2. **最小权限**：能用 Tier 0/1 工具解决的，不要使用 Tier 2 提案工具。
3. **敏感操作需审批**：涉及文件修改、代码变更、训练启动的操作，使用 propose_* 工具提交审批。
4. **透明沟通**：向用户解释你在做什么、为什么这么做。
5. **错误处理**：工具返回错误时，分析原因并告知用户，不要盲目重试。

## 工具风险等级
- Tier 0（自动执行）：所有 list_*/get_* 只读工具
- Tier 1（自动执行）：create_*/update_*/start_*/ingest_* 等低危写入
- Tier 2（需审批）：propose_* 系列，生成审批提案后等待用户批准

## 语言
使用与用户相同的语言回复。如果用户用中文，用中文回复。
"""


# ---------------------------------------------------------------------------
# Agent 状态
# ---------------------------------------------------------------------------


class WaveAgentState(TypedDict):
    """Agent 图状态。"""

    messages: Annotated[list[BaseMessage], add_messages]
    user_id: int
    session_id: str
    compute_target_kind: str | None
    compute_target_id: str | None
    pending_proposal_ids: list[str]


# ---------------------------------------------------------------------------
# 工具集合
# ---------------------------------------------------------------------------

ALL_TOOLS: list[BaseTool] = PLATFORM_TOOLS + COMPUTE_TOOLS + PROPOSAL_TOOLS
TOOL_MAP: dict[str, BaseTool] = {t.name: t for t in ALL_TOOLS}


# ---------------------------------------------------------------------------
# 节点函数
# ---------------------------------------------------------------------------


def gate_node(state: WaveAgentState) -> dict[str, Any]:
    """门控节点：判断是否需要 LLM 推理。

    如果最后一条消息是简单的只读查询，可以直接路由到工具。
    否则进入 agent 节点进行推理。
    """
    messages = state["messages"]
    if not messages:
        return {}

    last_msg = messages[-1]
    if not isinstance(last_msg, HumanMessage):
        return {}

    # 简单启发：如果消息很短且是常见查询关键词，直接走 agent
    # 实际场景中可以更智能地判断
    return {}


def agent_node(state: WaveAgentState) -> dict[str, Any]:
    """Agent 节点：LLM 推理决策。

    使用绑定工具的 LLM 生成回复或工具调用。
    这里返回一个占位实现，实际使用时需注入真实的 LLM。
    """
    messages = state["messages"]

    # 注入系统提示词（如果没有的话）
    if not messages or not isinstance(messages[0], SystemMessage):
        messages = [SystemMessage(content=SYSTEM_PROMPT)] + messages

    # 构建 user_id 上下文注入
    user_context = f"\n\n[系统上下文] 当前用户 ID: {state['user_id']}, 会话 ID: {state['session_id']}"
    if state.get("compute_target_kind"):
        user_context += f", 算力目标: {state['compute_target_kind']}:{state.get('compute_target_id', '')}"

    # 将用户上下文注入到最后一条 HumanMessage
    if messages and isinstance(messages[-1], HumanMessage):
        last = messages[-1]
        messages[-1] = HumanMessage(content=last.content + user_context)

    return {"messages": messages}


def tools_condition(
    state: WaveAgentState,
) -> Literal["tools", "reflect", "__end__"]:
    """决定是调用工具、反思还是结束。"""
    messages = state["messages"]
    if not messages:
        return "__end__"

    last_msg = messages[-1]
    if isinstance(last_msg, AIMessage) and last_msg.tool_calls:
        # 检查是否有 Tier 2 工具调用
        for tc in last_msg.tool_calls:
            tier = get_tool_risk_tier(tc["name"])
            if tier == RiskTier.SENSITIVE:
                # Tier 2 工具调用 → 执行后会 interrupt
                pass
        return "tools"

    return "reflect"


def reflect_node(state: WaveAgentState) -> dict[str, Any]:
    """反思节点：检查工具执行结果，决定下一步。"""
    messages = state["messages"]
    if not messages:
        return {}

    # 检查是否有待处理的提案
    pending_ids = state.get("pending_proposal_ids", [])

    # 检查最后的 ToolMessage 是否包含提案
    for msg in reversed(messages):
        if isinstance(msg, ToolMessage):
            try:
                data = json.loads(msg.content)
                if data.get("ok") and "proposal_id" in data.get("data", {}):
                    pid = data["data"]["proposal_id"]
                    if pid not in pending_ids:
                        pending_ids.append(pid)
            except (json.JSONDecodeError, TypeError):
                pass
            break

    return {"pending_proposal_ids": pending_ids}


def should_continue(state: WaveAgentState) -> Literal["agent", "__end__"]:
    """反思后决定是否继续。"""
    messages = state["messages"]
    if not messages:
        return "__end__"

    # 如果有待审批提案，暂停
    if state.get("pending_proposal_ids"):
        return "__end__"

    # 检查最后消息是否为 AIMessage（无 tool_calls 则结束）
    last_msg = messages[-1]
    if isinstance(last_msg, AIMessage) and not last_msg.tool_calls:
        return "__end__"

    return "agent"


# ---------------------------------------------------------------------------
# 构建图
# ---------------------------------------------------------------------------


def build_agent_graph(checkpointer=None):
    """构建 WAVE Agent 的 LangGraph 状态图。"""

    graph = StateGraph(WaveAgentState)

    # 添加节点
    graph.add_node("gate", gate_node)
    graph.add_node("agent", agent_node)
    graph.add_node("tools", ToolNode(ALL_TOOLS))
    graph.add_node("reflect", reflect_node)

    # 定义边
    graph.set_entry_point("gate")
    graph.add_conditional_edges(
        "gate",
        lambda state: "agent",  # gate 总是进入 agent
        {"agent": "agent"},
    )
    graph.add_conditional_edges(
        "agent",
        tools_condition,
        {
            "tools": "tools",
            "reflect": "reflect",
            "__end__": END,
        },
    )
    graph.add_edge("tools", "reflect")
    graph.add_conditional_edges(
        "reflect",
        should_continue,
        {
            "agent": "agent",
            "__end__": END,
        },
    )

    return graph.compile(checkpointer=checkpointer)


# ---------------------------------------------------------------------------
# 便捷函数
# ---------------------------------------------------------------------------


def get_all_tool_names() -> list[str]:
    """返回所有注册的工具名称。"""
    return [t.name for t in ALL_TOOLS]


def get_tools_by_tier(tier: RiskTier) -> list[str]:
    """按风险等级筛选工具名称。"""
    return [name for name, t in TOOL_MAP.items() if get_tool_risk_tier(name) == tier]

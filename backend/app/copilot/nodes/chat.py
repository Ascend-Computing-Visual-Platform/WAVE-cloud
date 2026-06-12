"""General chat — LLM conversation when message is not a pipeline/workflow request."""

from __future__ import annotations

from typing import Any

from app.copilot.llm import invoke_llm_prompt, llm_available
from app.copilot.state import CopilotGraphState

_CHAT_SYSTEM = """你是 WAVE 平台的 AI 助手 Copilot。你可以帮助用户：
- 配置和管理训练流水线（数据集、模型、训练、压缩、部署）
- 创建与运行工作流
- 回答平台使用问题

请用简洁、友好的中文回复。若用户想训练模型，可引导他们说明例如：数据集、epoch 数、是否量化/部署云端。"""

_FALLBACK_REPLY = (
    "你好！我是 WAVE Copilot，可以帮你配置训练流水线或创建工作流。"
    "例如：「用最新数据集训 10 epoch 然后迁移云端」，或「创建一个目标检测工作流」。"
)


def _build_chat_prompt(user_message: str) -> str:
    return f"{_CHAT_SYSTEM}\n\n用户：{user_message.strip()}\n\n助手："


def chat_agent_node(state: CopilotGraphState) -> dict[str, Any]:
    msg = (state.get("user_message") or "").strip()
    reply = _FALLBACK_REPLY

    if llm_available() and msg:
        try:
            llm_reply = invoke_llm_prompt(_build_chat_prompt(msg))
            if llm_reply:
                reply = llm_reply
        except Exception:
            pass

    return {
        "status": "completed",
        "plan_summary": reply,
        "events": [{"type": "message", "message": reply}],
    }

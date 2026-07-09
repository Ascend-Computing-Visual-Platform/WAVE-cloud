"""Agent 运行时上下文（user_id / session_id）。

工具函数通过 ContextVar 获取当前请求的用户与会话，避免 LLM 传入 user_id。
"""

from __future__ import annotations

from contextvars import ContextVar

_user_id: ContextVar[int | None] = ContextVar("agent_user_id", default=None)
_session_id: ContextVar[str | None] = ContextVar("agent_session_id", default=None)


def set_agent_context(*, user_id: int, session_id: str) -> None:
    _user_id.set(user_id)
    _session_id.set(session_id)


def get_user_id() -> int:
    uid = _user_id.get()
    if uid is None:
        raise RuntimeError("Agent 上下文未设置 user_id")
    return uid


def get_session_id() -> str:
    sid = _session_id.get()
    if sid is None:
        raise RuntimeError("Agent 上下文未设置 session_id")
    return sid


def try_get_session_id() -> str | None:
    return _session_id.get()

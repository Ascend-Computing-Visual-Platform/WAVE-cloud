"""LLM factory — OpenAI-compatible; returns None when not configured."""

from __future__ import annotations

from functools import lru_cache

from langchain_core.language_models.chat_models import BaseChatModel

from app.config import get_settings


@lru_cache
def get_chat_model() -> BaseChatModel | None:
    settings = get_settings()
    key = (settings.openai_api_key or "").strip()
    if not key:
        return None
    from langchain_openai import ChatOpenAI

    kwargs: dict = {
        "model": settings.copilot_model,
        "api_key": key,
        "temperature": 0.2,
    }
    if settings.openai_base_url:
        kwargs["base_url"] = settings.openai_base_url
    return ChatOpenAI(**kwargs)


def llm_available() -> bool:
    return get_chat_model() is not None

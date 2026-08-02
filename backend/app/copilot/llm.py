"""Unified LLM interface for all Copilot features — OpenAI-compatible providers."""

from __future__ import annotations

import json
from collections.abc import Callable
from dataclasses import dataclass
from functools import lru_cache
from typing import Any

from langchain_core.language_models.chat_models import BaseChatModel

from app.config import Settings, get_settings
from app.copilot.llm_providers import (
    DEFAULT_PROVIDER_ID,
    get_provider_preset,
    list_provider_presets,
)


@dataclass(frozen=True)
class LlmResolvedConfig:
    provider_id: str
    provider_name: str
    model: str
    base_url: str
    api_key: str
    temperature: float

    def cache_key(self) -> tuple[str, str, str, float]:
        return (self.provider_id, self.model, self.base_url, self.temperature)

    def public_dict(self) -> dict[str, Any]:
        return {
            "provider_id": self.provider_id,
            "provider_name": self.provider_name,
            "model": self.model,
            "base_url": self.base_url,
            "temperature": self.temperature,
            "configured": True,
        }


def resolve_llm_config(
    settings: Settings | None = None,
    *,
    provider: str | None = None,
    model: str | None = None,
    temperature: float | None = None,
) -> LlmResolvedConfig | None:
    """Resolve provider preset + env settings into a concrete LLM config."""
    s = settings or get_settings()
    api_key = (s.openai_api_key or "").strip()
    if not api_key:
        return None

    preset = get_provider_preset(
        provider or s.copilot_llm_provider or DEFAULT_PROVIDER_ID
    )
    base_url = preset.base_url or (s.openai_base_url or "").strip()
    if not base_url:
        return None

    resolved_model = (model or s.copilot_model or preset.default_model).strip()
    temp = 0.2 if temperature is None else temperature

    return LlmResolvedConfig(
        provider_id=preset.id,
        provider_name=preset.name,
        model=resolved_model,
        base_url=base_url.rstrip("/"),
        api_key=api_key,
        temperature=temp,
    )


@lru_cache
def _build_chat_model(
    provider_id: str,
    model: str,
    base_url: str,
    temperature: float,
    api_key: str,
) -> BaseChatModel:
    from langchain_openai import ChatOpenAI

    return ChatOpenAI(
        model=model,
        api_key=api_key,
        base_url=base_url,
        temperature=temperature,
    )


def clear_llm_cache() -> None:
    _build_chat_model.cache_clear()


def get_chat_model(
    *,
    provider: str | None = None,
    model: str | None = None,
    temperature: float | None = None,
) -> BaseChatModel | None:
    """Return a LangChain chat model, or None when API key / base URL is missing."""
    cfg = resolve_llm_config(provider=provider, model=model, temperature=temperature)
    if cfg is None:
        return None
    key = cfg.cache_key()
    return _build_chat_model(key[0], key[1], key[2], key[3], cfg.api_key)


def llm_available(
    *,
    provider: str | None = None,
    model: str | None = None,
) -> bool:
    return resolve_llm_config(provider=provider, model=model) is not None


def llm_status() -> dict[str, Any]:
    """Current LLM configuration (no secrets)."""
    cfg = resolve_llm_config()
    active_provider = get_settings().copilot_llm_provider or DEFAULT_PROVIDER_ID
    return {
        "available": cfg is not None,
        "active_provider": active_provider,
        "config": cfg.public_dict() if cfg else None,
        "providers": list_provider_presets(),
    }


def extract_json_from_llm_content(content: str) -> str:
    """Strip markdown fences from LLM JSON output."""
    text = content.strip()
    if "```json" in text:
        return text.split("```json", 1)[1].split("```", 1)[0].strip()
    if "```" in text:
        return text.split("```", 1)[1].split("```", 1)[0].strip()
    return text


def invoke_llm_prompt(
    prompt: str,
    *,
    provider: str | None = None,
    model: str | None = None,
    temperature: float | None = None,
) -> str | None:
    """Synchronous single-turn prompt → text. Returns None when LLM is unavailable."""
    llm = get_chat_model(provider=provider, model=model, temperature=temperature)
    if llm is None:
        return None
    from langchain_core.messages import HumanMessage

    response = llm.invoke([HumanMessage(content=prompt)])
    content = response.content
    if isinstance(content, str):
        return content.strip()
    return str(content).strip() if content is not None else None


async def ainvoke_llm_prompt(
    prompt: str,
    *,
    provider: str | None = None,
    model: str | None = None,
    temperature: float | None = None,
) -> str | None:
    """Async single-turn prompt → text."""
    llm = get_chat_model(provider=provider, model=model, temperature=temperature)
    if llm is None:
        return None
    from langchain_core.messages import HumanMessage

    response = await llm.ainvoke([HumanMessage(content=prompt)])
    content = response.content
    if isinstance(content, str):
        return content.strip()
    return str(content).strip() if content is not None else None


async def astream_llm_prompt(
    prompt: str,
    *,
    provider: str | None = None,
    model: str | None = None,
    temperature: float | None = None,
    on_token: Callable[[str], None] | None = None,
    on_reasoning: Callable[[str], None] | None = None,
) -> str | None:
    """Async streaming prompt → collected text. Calls on_token / on_reasoning per chunk."""
    llm = get_chat_model(provider=provider, model=model, temperature=temperature)
    if llm is None:
        return None
    from langchain_core.messages import HumanMessage

    full: list[str] = []
    reasoning_parts: list[str] = []
    async for chunk in llm.astream([HumanMessage(content=prompt)]):
        # DeepSeek-style reasoning_content
        reasoning = getattr(chunk, "reasoning_content", None)
        if reasoning and on_reasoning:
            reasoning_parts.append(reasoning)
            on_reasoning(reasoning)
        content = chunk.content
        if isinstance(content, str) and content:
            full.append(content)
            if on_token:
                on_token(content)
    return "".join(full).strip() or None


def invoke_llm_json(
    prompt: str,
    *,
    provider: str | None = None,
    model: str | None = None,
    temperature: float | None = None,
) -> dict[str, Any] | None:
    """Prompt LLM and parse JSON response. Returns None on failure."""
    raw = invoke_llm_prompt(
        prompt, provider=provider, model=model, temperature=temperature
    )
    if not raw:
        return None
    try:
        return json.loads(extract_json_from_llm_content(raw))
    except (json.JSONDecodeError, TypeError):
        return None


async def ainvoke_llm_json(
    prompt: str,
    *,
    provider: str | None = None,
    model: str | None = None,
    temperature: float | None = None,
) -> dict[str, Any] | None:
    raw = await ainvoke_llm_prompt(
        prompt, provider=provider, model=model, temperature=temperature
    )
    if not raw:
        return None
    try:
        return json.loads(extract_json_from_llm_content(raw))
    except (json.JSONDecodeError, TypeError):
        return None


def is_balance_error(exc: Exception) -> bool:
    """Check if an exception from the LLM provider is a balance/quota issue."""
    msg = str(exc).lower()
    indicators = (
        "insufficient",
        "balance",
        "quota",
        "billing",
        "余额",
        "欠费",
        "exceeded",
        "402",
        "429",
        "rate limit",
        "too many requests",
    )
    return any(k in msg for k in indicators)


BALANCE_FALLBACK = (
    "API 余额不足或请求受限，请检查 API Key 的额度。"
    "当前无法使用 AI 助手，请充值或更换 API Key 后重试。"
)


async def test_llm_connection(
    *,
    provider: str | None = None,
    model: str | None = None,
) -> dict[str, Any]:
    """Send a minimal prompt to verify third-party API connectivity."""
    cfg = resolve_llm_config(provider=provider, model=model)
    if cfg is None:
        return {
            "ok": False,
            "error": "LLM 未配置：请设置 OPENAI_API_KEY 与 COPILOT_LLM_PROVIDER / OPENAI_BASE_URL",
            "config": None,
        }
    try:
        reply = await ainvoke_llm_prompt(
            "Reply with exactly: ok",
            provider=provider,
            model=model,
        )
        return {
            "ok": True,
            "reply": reply,
            "config": cfg.public_dict(),
        }
    except Exception as exc:
        return {
            "ok": False,
            "error": str(exc),
            "config": cfg.public_dict(),
        }

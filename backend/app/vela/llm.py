"""Unified system-level LLM configuration for the built-in WAVE Agent."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any

import httpx

from app.config import Settings, get_settings
from app.vela.redaction import safe_error_message
from app.vela.skills import SkillMetadata

MODEL_OPTIONS: dict[str, list[dict[str, str]]] = {
    "deepseek": [
        {
            "id": "deepseek-v4-pro",
            "label": "DeepSeek V4 Pro",
            "provider": "deepseek",
        },
        {
            "id": "deepseek-v4-flash",
            "label": "DeepSeek V4 Flash",
            "provider": "deepseek",
        },
    ],
    "pangu": [
        {
            "id": "pangu-nlp-n1-32k",
            "label": "华为盘古 NLP N1 32K",
            "provider": "pangu",
        },
        {
            "id": "pangu-nlp-n2-reasoner-32k",
            "label": "华为盘古 NLP N2 Reasoner 32K",
            "provider": "pangu",
        },
    ],
}


@dataclass(frozen=True)
class VelaLlmConfig:
    enabled: bool
    provider: str
    base_url: str | None
    api_key: str | None
    model: str
    timeout_seconds: float
    source: str

    @property
    def configured(self) -> bool:
        return bool(self.enabled and self.base_url and self.api_key and self.model)

    @property
    def endpoint(self) -> str | None:
        if not self.base_url:
            return None
        base = self.base_url.rstrip("/")
        if base.endswith("/chat/completions"):
            return base
        return f"{base}/chat/completions"


def resolve_llm_config(
    *,
    provider: str | None = None,
    model: str | None = None,
    settings: Settings | None = None,
) -> VelaLlmConfig:
    settings = settings or get_settings()
    selected_provider = (
        (provider or settings.vela_llm_provider or settings.copilot_llm_provider)
        .strip()
        .casefold()
    )
    key = settings.vela_llm_api_key
    base = settings.vela_llm_base_url
    source = "VELA_*"
    if not key:
        key = settings.agent_llm_api_key or settings.openai_api_key
        source = "AGENT_LLM_API_KEY/OPENAI_API_KEY compatibility"
    if not base:
        base = settings.openai_base_url
    if selected_provider == "deepseek":
        base = base or "https://api.deepseek.com"
        selected_model = model or settings.vela_llm_model or "deepseek-v4-flash"
    elif selected_provider == "pangu":
        selected_model = model or settings.vela_llm_model or "pangu-nlp-n1-32k"
    else:
        selected_model = (
            model or settings.vela_llm_model or settings.copilot_model or "gpt-4o-mini"
        )
    return VelaLlmConfig(
        enabled=bool(settings.vela_enabled),
        provider=selected_provider,
        base_url=base,
        api_key=key,
        model=selected_model,
        timeout_seconds=float(settings.vela_llm_timeout_seconds),
        source=source,
    )


def llm_status(
    *, provider: str | None = None, model: str | None = None
) -> dict[str, Any]:
    config = resolve_llm_config(provider=provider, model=model)
    reason = None
    if not config.enabled:
        reason = "WAVE Agent 已禁用"
    elif not config.api_key:
        reason = "系统 LLM API Key 未配置"
    elif not config.base_url:
        reason = "系统 LLM Base URL 未配置"
    return {
        "enabled": config.enabled,
        "configured": config.configured,
        "available": config.configured,
        "provider": config.provider,
        "model": config.model,
        "reason": reason,
        "degraded_readonly_available": True,
        "models": MODEL_OPTIONS,
        "providers": [
            {
                "id": "deepseek",
                "label": "DeepSeek",
                "models": MODEL_OPTIONS["deepseek"],
            },
            {
                "id": "pangu",
                "label": "华为盘古",
                "models": MODEL_OPTIONS["pangu"],
            },
            {
                "id": "openai_compatible",
                "label": "OpenAI-compatible",
                "models": [],
            },
        ],
        "config_source": config.source,
    }


class VelaLlmError(RuntimeError):
    pass


class VelaLlmClient:
    def __init__(self, config: VelaLlmConfig) -> None:
        self.config = config

    def complete(
        self,
        messages: list[dict[str, str]],
        *,
        temperature: float = 0.1,
        max_tokens: int = 1200,
    ) -> str:
        if not self.config.configured or not self.config.endpoint:
            raise VelaLlmError(llm_status()["reason"] or "系统 LLM 未配置")
        try:
            response = httpx.post(
                self.config.endpoint,
                headers={
                    "Authorization": f"Bearer {self.config.api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": self.config.model,
                    "messages": messages,
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                },
                timeout=self.config.timeout_seconds,
            )
            response.raise_for_status()
            payload = response.json()
            content = payload["choices"][0]["message"]["content"]
            if not isinstance(content, str) or not content.strip():
                raise VelaLlmError("系统 LLM 返回空内容")
            return content.strip()
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
            raise VelaLlmError(f"系统 LLM 调用失败：{safe_error_message(exc)}") from exc

    def select_skill(self, prompt: str, metadata: list[SkillMetadata]) -> str | None:
        catalog = [
            {"name": item.name, "description": item.description} for item in metadata
        ]
        reply = self.complete(
            [
                {
                    "role": "system",
                    "content": (
                        "Select at most one WAVE Skill. Return JSON only as "
                        '{"skill":"name"} or {"skill":null}. Never invent a name.'
                    ),
                },
                {
                    "role": "user",
                    "content": json.dumps(
                        {"request": prompt, "skills": catalog}, ensure_ascii=False
                    ),
                },
            ],
            temperature=0,
            max_tokens=80,
        )
        try:
            parsed = json.loads(
                reply.removeprefix("```json").removesuffix("```").strip()
            )
        except json.JSONDecodeError as exc:
            raise VelaLlmError("系统 LLM Skill 选择结果不是有效 JSON") from exc
        selected = parsed.get("skill") if isinstance(parsed, dict) else None
        return str(selected) if selected else None

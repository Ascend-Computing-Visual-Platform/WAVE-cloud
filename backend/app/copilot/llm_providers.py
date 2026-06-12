"""Built-in LLM provider presets — OpenAI-compatible third-party endpoints."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class LlmProviderPreset:
    id: str
    name: str
    base_url: str | None
    default_model: str
    description: str = ""


DEFAULT_PROVIDER_ID = "custom"

PRESETS: dict[str, LlmProviderPreset] = {
    "openai": LlmProviderPreset(
        id="openai",
        name="OpenAI",
        base_url="https://api.openai.com/v1",
        default_model="gpt-4o-mini",
        description="OpenAI 官方 API",
    ),
    "mimo": LlmProviderPreset(
        id="mimo",
        name="MiMo API",
        base_url="https://api.xiaomimimo.com/v1",
        default_model="mimo-v2.5-pro",
        description="小米 MiMo 按量付费 OpenAI 兼容 API",
    ),
    "mimo_cn": LlmProviderPreset(
        id="mimo_cn",
        name="MiMo Token Plan (CN)",
        base_url="https://token-plan-cn.xiaomimimo.com/v1",
        default_model="mimo-v2.5-pro",
        description="小米 MiMo Token Plan 中国区 OpenAI 兼容端点",
    ),
    "custom": LlmProviderPreset(
        id="custom",
        name="Custom",
        base_url=None,
        default_model="gpt-4o-mini",
        description="使用 OPENAI_BASE_URL / COPILOT_MODEL 自定义端点",
    ),
}


def list_provider_presets() -> list[dict[str, str]]:
    return [
        {
            "id": p.id,
            "name": p.name,
            "default_model": p.default_model,
            "base_url": p.base_url or "",
            "description": p.description,
        }
        for p in PRESETS.values()
    ]


def get_provider_preset(provider_id: str) -> LlmProviderPreset:
    key = (provider_id or DEFAULT_PROVIDER_ID).strip().lower()
    return PRESETS.get(key, PRESETS[DEFAULT_PROVIDER_ID])

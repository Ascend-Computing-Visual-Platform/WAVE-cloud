"""Provider-isolated LLM configuration for the built-in WAVE Agent."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any

import httpx

from app.config import Settings, get_settings
from app.vela.redaction import safe_error_message
from app.vela.skills import SkillMetadata

SUPPORTED_PROVIDERS = frozenset({"deepseek", "pangu", "openai_compatible"})
DEEPSEEK_MODELS: tuple[dict[str, str], ...] = (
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
)
PANGU_MODELS: tuple[dict[str, str], ...] = (
    {
        "id": "openpangu-2.0-pro",
        "label": "openPangu 2.0 Pro",
        "provider": "pangu",
    },
    {
        "id": "openpangu-2.0-flash",
        "label": "openPangu 2.0 Flash",
        "provider": "pangu",
    },
)
MODEL_OPTIONS: dict[str, list[dict[str, str]]] = {
    "deepseek": [dict(item) for item in DEEPSEEK_MODELS],
    "pangu": [dict(item) for item in PANGU_MODELS],
    "openai_compatible": [],
}
_HEADER_NAME = re.compile(r"^[A-Za-z0-9-]+$")


class VelaLlmError(RuntimeError):
    pass


@dataclass(frozen=True)
class VelaLlmConfig:
    enabled: bool
    provider: str
    endpoint: str | None
    api_key: str | None
    model: str
    timeout_seconds: float
    source: str
    auth_header: str = "Authorization"
    auth_scheme: str = "Bearer"

    @property
    def configured(self) -> bool:
        return bool(self.enabled and self.endpoint and self.api_key and self.model)

    @property
    def authorization_value(self) -> str | None:
        if not self.api_key:
            return None
        return " ".join(
            part for part in (self.auth_scheme.strip(), self.api_key) if part
        )


def _chat_completions_endpoint(base_url: str | None) -> str | None:
    if not base_url or not base_url.strip():
        return None
    base = base_url.strip().rstrip("/")
    if base.endswith("/chat/completions"):
        return base
    return f"{base}/chat/completions"


def _provider(value: str | None, settings: Settings) -> str:
    selected = (value or settings.vela_llm_provider).strip().casefold()
    if selected not in SUPPORTED_PROVIDERS:
        raise VelaLlmError(f"不支持的 WAVE Agent LLM Provider：{selected}")
    return selected


def _require_configured_model(
    *,
    requested: str | None,
    configured: str | None,
    provider: str,
) -> str:
    configured_model = (configured or "").strip()
    requested_model = (requested or "").strip()
    if requested_model and configured_model and requested_model != configured_model:
        raise VelaLlmError(
            f"{provider} 只能使用服务端配置的模型或部署 ID：{configured_model}"
        )
    return requested_model or configured_model


def resolve_llm_config(
    *,
    provider: str | None = None,
    model: str | None = None,
    settings: Settings | None = None,
) -> VelaLlmConfig:
    settings = settings or get_settings()
    selected_provider = _provider(provider, settings)
    timeout = float(settings.vela_llm_timeout_seconds)

    if selected_provider == "deepseek":
        selected_model = (model or settings.vela_deepseek_model).strip()
        allowed = {item["id"] for item in DEEPSEEK_MODELS}
        if selected_model not in allowed:
            raise VelaLlmError("DeepSeek 仅允许官方 V4 Pro/Flash 模型 ID")
        return VelaLlmConfig(
            enabled=bool(settings.vela_enabled),
            provider=selected_provider,
            endpoint=_chat_completions_endpoint(
                settings.vela_deepseek_base_url or "https://api.deepseek.com"
            ),
            api_key=settings.vela_deepseek_api_key,
            model=selected_model,
            timeout_seconds=timeout,
            source="VELA_DEEPSEEK_*",
        )

    if selected_provider == "pangu":
        selected_model = (
            model or settings.vela_pangu_model or "openpangu-2.0-flash"
        ).strip()
        allowed = {item["id"] for item in PANGU_MODELS}
        if selected_model not in allowed:
            raise VelaLlmError("盘古仅允许 MaaS V2 的 openPangu 2.0 Pro/Flash 模型 ID")
        header = settings.vela_pangu_auth_header.strip()
        if not _HEADER_NAME.fullmatch(header):
            raise VelaLlmError("VELA_PANGU_AUTH_HEADER 不是安全的 HTTP Header 名")
        endpoint = (
            settings.vela_pangu_endpoint or ""
        ).strip() or _chat_completions_endpoint(
            settings.vela_pangu_base_url or "https://api.modelarts-maas.com/v2"
        )
        return VelaLlmConfig(
            enabled=bool(settings.vela_enabled),
            provider=selected_provider,
            endpoint=endpoint,
            api_key=settings.vela_pangu_api_key,
            model=selected_model,
            timeout_seconds=timeout,
            source="VELA_PANGU_*",
            auth_header=header,
            auth_scheme=settings.vela_pangu_auth_scheme,
        )

    selected_model = _require_configured_model(
        requested=model,
        configured=(
            settings.vela_openai_compatible_model
            or settings.vela_llm_model
            or settings.copilot_model
        ),
        provider="OpenAI-compatible",
    )
    return VelaLlmConfig(
        enabled=bool(settings.vela_enabled),
        provider=selected_provider,
        endpoint=_chat_completions_endpoint(
            settings.vela_openai_compatible_base_url
            or settings.vela_llm_base_url
            or settings.openai_base_url
        ),
        api_key=(
            settings.vela_openai_compatible_api_key
            or settings.vela_llm_api_key
            or settings.agent_llm_api_key
            or settings.openai_api_key
        ),
        model=selected_model,
        timeout_seconds=timeout,
        source="VELA_OPENAI_COMPATIBLE_* or legacy OpenAI-compatible settings",
    )


def llm_model_options(
    settings: Settings | None = None,
) -> dict[str, list[dict[str, str]]]:
    settings = settings or get_settings()
    options = {
        "deepseek": [dict(item) for item in DEEPSEEK_MODELS],
        "pangu": [dict(item) for item in PANGU_MODELS],
        "openai_compatible": [],
    }
    openai_model = (
        settings.vela_openai_compatible_model
        or settings.vela_llm_model
        or settings.copilot_model
    )
    if openai_model and openai_model.strip():
        model = openai_model.strip()
        options["openai_compatible"] = [
            {"id": model, "label": model, "provider": "openai_compatible"}
        ]
    return options


def llm_status(
    *, provider: str | None = None, model: str | None = None
) -> dict[str, Any]:
    config = resolve_llm_config(provider=provider, model=model)

    def reason_for(item: VelaLlmConfig) -> str | None:
        if not item.enabled:
            return "WAVE Agent 已禁用"
        if not item.api_key:
            return f"{item.provider} 凭据未配置"
        if not item.endpoint:
            return f"{item.provider} Endpoint 未配置"
        if not item.model:
            return f"{item.provider} 模型或部署 ID 未配置"
        return None

    reason = reason_for(config)
    models = llm_model_options()
    provider_rows = []
    for provider_id, label in (
        ("deepseek", "DeepSeek"),
        ("pangu", "华为盘古 MaaS"),
        ("openai_compatible", "OpenAI-compatible"),
    ):
        provider_config = resolve_llm_config(provider=provider_id)
        provider_rows.append(
            {
                "id": provider_id,
                "label": label,
                "models": models[provider_id],
                "configured": provider_config.configured,
                "configuration_state": (
                    "configured" if provider_config.configured else "incomplete"
                ),
                "connectivity": "not_tested",
                "reason": reason_for(provider_config),
            }
        )
    return {
        "enabled": config.enabled,
        "configured": config.configured,
        "configuration_state": "configured" if config.configured else "incomplete",
        "connectivity": "not_tested",
        "provider": config.provider,
        "model": config.model,
        "reason": reason,
        "degraded_readonly_available": True,
        "models": models,
        "providers": provider_rows,
        "config_source": config.source,
    }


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
            raise VelaLlmError(
                llm_status(provider=self.config.provider)["reason"] or "系统 LLM 未配置"
            )
        authorization = self.config.authorization_value
        assert authorization is not None
        request_payload: dict[str, Any] = {
            "model": self.config.model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if self.config.provider == "deepseek":
            # DeepSeek V4 enables thinking by default. WAVE's system-agent
            # calls expect concise structured content, so keep reasoning from
            # consuming the entire output budget before `message.content`.
            request_payload["thinking"] = {"type": "disabled"}
        try:
            response = httpx.post(
                self.config.endpoint,
                headers={
                    self.config.auth_header: authorization,
                    "Content-Type": "application/json",
                },
                json=request_payload,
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
                        "Route the request to at most one WAVE Skill. Select a Skill "
                        "only when the user clearly and specifically needs WAVE "
                        "platform data or an operation. Require high confidence; a "
                        "computer-vision topic alone is not a Skill request. Greetings, "
                        "general questions, capability questions, unrelated conversation, "
                        "and ambiguous goals must use null so the conversational Agent "
                        "can answer or clarify naturally. In particular, requests like "
                        "'I want to make a vision project' are ambiguous and must use "
                        "null. Select wave-build-workflow only when the user explicitly "
                        "asks for a Workflow, DAG, pipeline, or describes a multi-step "
                        "vision flow to construct. Return JSON only as "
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

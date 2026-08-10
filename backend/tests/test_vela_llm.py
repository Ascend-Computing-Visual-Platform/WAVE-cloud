from __future__ import annotations

import httpx
import pytest

from app.config import Settings
from app.vela.llm import (
    VelaLlmClient,
    VelaLlmError,
    llm_status,
    resolve_llm_config,
)


def _settings(**changes) -> Settings:
    values = {
        "vela_enabled": True,
        "vela_llm_provider": "openai_compatible",
        "vela_deepseek_api_key": None,
        "vela_pangu_endpoint": None,
        "vela_pangu_api_key": None,
        "vela_pangu_model": None,
        "vela_openai_compatible_base_url": None,
        "vela_openai_compatible_api_key": None,
        "vela_openai_compatible_model": None,
        "vela_llm_base_url": None,
        "vela_llm_api_key": None,
        "vela_llm_model": None,
        "agent_llm_api_key": None,
        "openai_api_key": None,
        "openai_base_url": None,
    }
    values.update(changes)
    return Settings(**values)


def test_deepseek_never_inherits_openai_or_generic_key() -> None:
    config = resolve_llm_config(
        provider="deepseek",
        settings=_settings(
            vela_llm_api_key="generic-secret",
            agent_llm_api_key="agent-secret",
            openai_api_key="openai-secret",
        ),
    )
    assert config.api_key is None
    assert config.endpoint == "https://api.deepseek.com/chat/completions"
    assert config.configured is False


def test_pangu_never_inherits_openai_or_generic_key() -> None:
    config = resolve_llm_config(
        provider="pangu",
        settings=_settings(
            vela_pangu_endpoint=(
                "https://example.maas/v1/project/deployments/deployment/"
                "chat/completions"
            ),
            vela_pangu_model="deployment-2026-07-29",
            vela_llm_api_key="generic-secret",
            openai_api_key="openai-secret",
        ),
    )
    assert config.api_key is None
    assert config.model == "deployment-2026-07-29"
    assert config.configured is False


def test_openai_compatible_can_use_legacy_openai_compatibility_settings() -> None:
    config = resolve_llm_config(
        provider="openai_compatible",
        settings=_settings(
            vela_llm_base_url="https://llm.example/v1",
            vela_llm_api_key="generic-secret",
            vela_llm_model="custom-model",
        ),
    )
    assert config.api_key == "generic-secret"
    assert config.endpoint == "https://llm.example/v1/chat/completions"
    assert config.model == "custom-model"
    assert config.configured is True


def test_pangu_accepts_configured_real_endpoint_and_deployment_id() -> None:
    endpoint = (
        "https://pangu.example/v1/project-id/deployments/"
        "deployment-id/chat/completions"
    )
    config = resolve_llm_config(
        provider="pangu",
        model="deployment-id",
        settings=_settings(
            vela_pangu_endpoint=endpoint,
            vela_pangu_api_key="pangu-secret",
            vela_pangu_model="deployment-id",
            vela_pangu_auth_header="X-Auth-Token",
            vela_pangu_auth_scheme="",
        ),
    )
    assert config.endpoint == endpoint
    assert config.authorization_value == "pangu-secret"
    assert config.configured is True

    with pytest.raises(VelaLlmError, match="服务端配置"):
        resolve_llm_config(
            provider="pangu",
            model="unconfigured-short-name",
            settings=_settings(
                vela_pangu_endpoint=endpoint,
                vela_pangu_api_key="pangu-secret",
                vela_pangu_model="deployment-id",
            ),
        )


def test_llm_client_sends_only_selected_provider_credential(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict = {}

    def fake_post(url, *, headers, json, timeout):
        captured.update(
            {"url": url, "headers": headers, "json": json, "timeout": timeout}
        )
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": "WAVE_AGENT_OK"}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(httpx, "post", fake_post)
    config = resolve_llm_config(
        provider="deepseek",
        settings=_settings(
            vela_deepseek_api_key="deepseek-only",
            openai_api_key="must-not-leak",
        ),
    )
    assert VelaLlmClient(config).complete([{"role": "user", "content": "ping"}])
    assert captured["url"] == "https://api.deepseek.com/chat/completions"
    assert captured["headers"]["Authorization"] == "Bearer deepseek-only"
    assert captured["json"]["thinking"] == {"type": "disabled"}
    assert "must-not-leak" not in str(captured)


def test_skill_router_prompt_requires_clarification_for_ambiguous_goals(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict = {}

    def fake_post(url, *, headers, json, timeout):
        captured.update({"url": url, "headers": headers, "json": json})
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": '{"skill":null}'}}]},
            request=httpx.Request("POST", url),
        )

    monkeypatch.setattr(httpx, "post", fake_post)
    config = resolve_llm_config(
        provider="deepseek",
        settings=_settings(vela_deepseek_api_key="deepseek-only"),
    )
    selected = VelaLlmClient(config).select_skill(
        "我想做一个视觉项目",
        [],
    )

    assert selected is None
    system_prompt = captured["json"]["messages"][0]["content"]
    assert "Require high confidence" in system_prompt
    assert "I want to make a vision project" in system_prompt
    assert "Select wave-build-workflow only" in system_prompt


def test_llm_status_is_configuration_only(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.config import get_settings

    monkeypatch.setenv("VELA_LLM_PROVIDER", "deepseek")
    monkeypatch.setenv("VELA_DEEPSEEK_API_KEY", "configured-only")
    get_settings.cache_clear()
    try:
        status = llm_status()
        assert status["configured"] is True
        assert status["connectivity"] == "not_tested"
        assert "reachable" not in status
        providers = {item["id"]: item for item in status["providers"]}
        assert providers["deepseek"]["configured"] is True
        assert providers["pangu"]["configured"] is False
        assert providers["openai_compatible"]["configured"] is False
    finally:
        get_settings.cache_clear()

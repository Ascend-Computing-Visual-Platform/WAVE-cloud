"""Tests for unified Copilot LLM interface."""

from __future__ import annotations

import asyncio

import pytest

from app.config import Settings, get_settings
from app.copilot.llm import (
    clear_llm_cache,
    extract_json_from_llm_content,
    llm_available,
    llm_status,
    resolve_llm_config,
)
from app.copilot.llm_providers import PRESETS, list_provider_presets


@pytest.fixture(autouse=True)
def _clear_llm_caches(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("OPENAI_BASE_URL", raising=False)
    monkeypatch.setenv("COPILOT_LLM_PROVIDER", "custom")
    get_settings.cache_clear()
    clear_llm_cache()
    yield
    clear_llm_cache()
    get_settings.cache_clear()


@pytest.fixture
def isolated_llm_settings(monkeypatch: pytest.MonkeyPatch):
    """Inject settings so configuration-state tests never read a developer .env."""

    def install(**overrides) -> Settings:
        values = {
            "copilot_llm_provider": "custom",
            "openai_api_key": None,
            "openai_base_url": None,
            "copilot_model": "gpt-4o-mini",
        }
        values.update(overrides)
        settings = Settings(**values)
        monkeypatch.setattr("app.copilot.llm.get_settings", lambda: settings)
        return settings

    return install


def test_list_provider_presets() -> None:
    presets = list_provider_presets()
    ids = {p["id"] for p in presets}
    assert "openai" in ids
    assert "mimo_cn" in ids
    assert "custom" in ids


def test_resolve_mimo_cn_preset(isolated_llm_settings) -> None:
    cfg = resolve_llm_config(
        isolated_llm_settings(
            copilot_llm_provider="mimo_cn",
            openai_api_key="tp-test-key",
            copilot_model="mimo-v2.5-pro",
        )
    )
    assert cfg is not None
    assert cfg.provider_id == "mimo_cn"
    assert cfg.base_url == "https://token-plan-cn.xiaomimimo.com/v1"
    assert cfg.model == "mimo-v2.5-pro"
    assert cfg.api_key == "tp-test-key"


def test_resolve_custom_requires_base_url(isolated_llm_settings) -> None:
    assert resolve_llm_config(isolated_llm_settings(openai_api_key="sk-test")) is None

    cfg = resolve_llm_config(
        isolated_llm_settings(
            openai_api_key="sk-test", openai_base_url="https://example.com/v1"
        )
    )
    assert cfg is not None
    assert cfg.base_url == "https://example.com/v1"


def test_llm_unavailable_without_key(isolated_llm_settings) -> None:
    isolated_llm_settings()
    assert llm_available() is False
    status = llm_status()
    assert status["available"] is False
    assert len(status["providers"]) == len(PRESETS)


def test_extract_json_from_llm_content() -> None:
    raw = 'Here is JSON:\n```json\n{"reply": "hi"}\n```'
    assert extract_json_from_llm_content(raw) == '{"reply": "hi"}'

    fenced = '```\n{"steps": []}\n```'
    assert extract_json_from_llm_content(fenced) == '{"steps": []}'

    plain = '{"ok": true}'
    assert extract_json_from_llm_content(plain) == '{"ok": true}'


def test_test_llm_connection_without_config(isolated_llm_settings) -> None:
    from app.copilot.llm import test_llm_connection

    isolated_llm_settings()
    result = asyncio.run(test_llm_connection())
    assert result["ok"] is False
    assert "未配置" in result["error"]


def test_test_llm_connection_success(
    monkeypatch: pytest.MonkeyPatch,
    isolated_llm_settings,
) -> None:
    from app.copilot.llm import test_llm_connection

    async def _fake_prompt(*_args, **_kwargs) -> str:
        return "ok"

    isolated_llm_settings(
        openai_api_key="sk-test", openai_base_url="https://example.com/v1"
    )
    monkeypatch.setattr(
        "app.copilot.llm.ainvoke_llm_prompt",
        _fake_prompt,
    )

    result = asyncio.run(test_llm_connection())
    assert result["ok"] is True
    assert result["reply"] == "ok"
    assert result["config"]["base_url"] == "https://example.com/v1"

"""Opt-in, read-only smoke check for a configured OpenAI-compatible provider."""

from __future__ import annotations

import asyncio
import os

import pytest

if os.getenv("RUN_LIVE_COPILOT_TESTS") != "1":
    pytest.skip("set RUN_LIVE_COPILOT_TESTS=1 for provider smoke", allow_module_level=True)

from app.copilot.llm import ainvoke_llm_prompt, llm_available


def test_live_provider_returns_read_only_annotation_guidance_without_tools() -> None:
    assert llm_available(), "provider configuration is incomplete"
    reply = asyncio.run(
        ainvoke_llm_prompt(
            "Give one concise, read-only Chinese instruction for reviewing a safety-helmet annotation. "
            "Do not call tools, propose writes, create records, or approve actions."
        )
    )
    assert isinstance(reply, str) and reply.strip()
    assert "tool" not in reply.lower()

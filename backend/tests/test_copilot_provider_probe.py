from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import subprocess
import sys

import httpx
import pytest


def _probe_module():
    path = Path(__file__).resolve().parents[1] / "scripts" / "probe_copilot_provider.py"
    spec = importlib.util.spec_from_file_location("probe_copilot_provider", path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_probe_only_tries_configured_base_and_normalized_v1_variant() -> None:
    probe = _probe_module()
    assert probe.candidate_base_urls("https://provider.example/api") == [
        "https://provider.example/api",
        "https://provider.example/api/v1",
    ]
    assert probe.candidate_base_urls("https://provider.example/api/v1/") == [
        "https://provider.example/api/v1",
        "https://provider.example/api",
    ]


def test_probe_filters_deepseek_ids_without_exposing_provider_payload() -> None:
    probe = _probe_module()
    assert probe.deepseek_model_ids(
        {"data": [{"id": "DeepSeek-V4-Flash"}, {"id": "other"}, {"id": 9}]}
    ) == ["DeepSeek-V4-Flash"]


def test_probe_uses_httpx_get_with_timeout_and_raises_for_error_status() -> None:
    probe = _probe_module()
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(503, json={"data": []}, request=request)

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(httpx.HTTPStatusError):
            probe._fetch_models("https://provider.example/v1", "test-key", client=client)

    assert len(requests) == 1
    assert requests[0].method == "GET"
    assert requests[0].url == "https://provider.example/v1/models"


def test_probe_runs_from_repository_root_without_requiring_pythonpath() -> None:
    root = Path(__file__).resolve().parents[2]
    env = {**os.environ, "OPENAI_API_KEY": "", "OPENAI_BASE_URL": ""}
    result = subprocess.run(
        [sys.executable, "backend/scripts/probe_copilot_provider.py"],
        cwd=root,
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 2
    assert result.stdout == "provider is not configured: OPENAI_API_KEY and OPENAI_BASE_URL are required\n"
    assert result.stderr == ""

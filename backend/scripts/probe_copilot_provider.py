"""Discover DeepSeek models on a configured OpenAI-compatible provider safely."""

from __future__ import annotations

import argparse
import asyncio
import json
import os
from pathlib import Path
import sys
from typing import Any

import httpx

_BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))


def candidate_base_urls(configured_url: str) -> list[str]:
    """Return only the configured endpoint and its normalized /v1 counterpart."""

    configured = configured_url.strip().rstrip("/")
    if not configured:
        return []
    root = configured[:-3] if configured.endswith("/v1") else configured
    candidates = [configured, f"{root}/v1"] if configured == root else [configured, root]
    return list(dict.fromkeys(candidates))


def deepseek_model_ids(payload: Any) -> list[str]:
    """Extract printable DeepSeek ids without exposing an arbitrary response payload."""

    rows = payload.get("data") if isinstance(payload, dict) else None
    if not isinstance(rows, list):
        return []
    return [
        model_id
        for row in rows
        if isinstance(row, dict)
        and isinstance((model_id := row.get("id")), str)
        and model_id.isprintable()
        and "deepseek" in model_id.lower()
    ]


def _safe_error(error: Exception) -> str:
    if isinstance(error, httpx.HTTPStatusError):
        return f"HTTP {error.response.status_code}"
    if isinstance(error, httpx.RequestError):
        return "network unavailable"
    if isinstance(error, (TimeoutError, json.JSONDecodeError)):
        return type(error).__name__
    return type(error).__name__


def _fetch_models(base_url: str, api_key: str, *, client: httpx.Client) -> dict[str, Any]:
    response = client.get(
        f"{base_url}/models",
        headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
        timeout=15.0,
    )
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, dict):
        raise ValueError("models payload is not an object")
    return payload


async def _verify_model(base_url: str, model: str) -> bool:
    """Use the existing strict connection helper without persisting environment changes."""

    from app.config import get_settings
    from app.copilot.llm import test_llm_connection

    original = os.environ.get("OPENAI_BASE_URL")
    os.environ["OPENAI_BASE_URL"] = base_url
    get_settings.cache_clear()
    try:
        return bool((await test_llm_connection(provider="custom", model=model)).get("ok"))
    finally:
        if original is None:
            os.environ.pop("OPENAI_BASE_URL", None)
        else:
            os.environ["OPENAI_BASE_URL"] = original
        get_settings.cache_clear()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--verify-model",
        metavar="MODEL",
        help="optionally run the existing connection check for this discovered model",
    )
    args = parser.parse_args()

    from app.config import get_settings

    settings = get_settings()
    api_key = (settings.openai_api_key or "").strip()
    configured_url = (settings.openai_base_url or "").strip()
    if not api_key or not configured_url:
        print("provider is not configured: OPENAI_API_KEY and OPENAI_BASE_URL are required")
        return 2

    discovered: list[tuple[str, str]] = []
    with httpx.Client(timeout=15.0) as client:
        for base_url in candidate_base_urls(configured_url):
            try:
                models = deepseek_model_ids(_fetch_models(base_url, api_key, client=client))
            except Exception as exc:  # never stringify provider exceptions/request objects/bodies
                print(f"provider probe failed for {base_url}: {_safe_error(exc)}")
                continue
            if models:
                for model in models:
                    print(f"candidate base_url={base_url} model={model}")
                    discovered.append((base_url, model))
            else:
                print(f"provider probe found no DeepSeek model ids for {base_url}")

    if args.verify_model:
        selected = next((item for item in discovered if item[1] == args.verify_model), None)
        if selected is None:
            print("requested model was not discovered; verification skipped")
            return 3
        try:
            verified = asyncio.run(_verify_model(*selected))
        except Exception as exc:  # do not leak helper exception strings
            print(f"provider verification failed: {_safe_error(exc)}")
            return 4
        print("provider verification passed" if verified else "provider verification failed")
        return 0 if verified else 4
    return 0 if discovered else 3


if __name__ == "__main__":
    raise SystemExit(main())

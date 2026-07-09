#!/usr/bin/env python3
"""CLI: test Copilot LLM provider connectivity (OpenAI-compatible)."""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[2]
if str(_BACKEND) not in sys.path:
    sys.path.insert(0, str(_BACKEND))


async def _main() -> int:
    parser = argparse.ArgumentParser(description="Test Copilot LLM provider")
    parser.add_argument(
        "--provider",
        default=None,
        help="Provider preset: openai | mimo | mimo_cn | custom",
    )
    parser.add_argument("--model", default=None, help="Override model name")
    args = parser.parse_args()

    from app.config import get_settings
    from app.copilot.llm import llm_status, test_llm_connection

    get_settings.cache_clear()
    status = llm_status()
    print("=== LLM Status ===")
    print(json.dumps(status, ensure_ascii=False, indent=2))

    result = await test_llm_connection(provider=args.provider, model=args.model)
    print("\n=== Connection Test ===")
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(_main()))

"""Compression configuration step (distill / prune / quantize placeholders)."""

from __future__ import annotations

from typing import Any

from app.copilot.state import CopilotGraphState


def compression_agent_node(state: CopilotGraphState) -> dict[str, Any]:
    cfg = dict(state.get("pipeline_config") or {})
    text = (state.get("user_message") or "").lower()
    compression = {
        "distill": "蒸馏" in text or "distill" in text,
        "prune": "剪枝" in text or "prune" in text,
        "quantize": "量化" in text or "quant" in text,
        "quantize_bits": 8,
        "notes": "占位配置；真实压缩流水线尚未接入",
    }
    if not any((compression["distill"], compression["prune"], compression["quantize"])):
        compression["quantize"] = True
        compression["notes"] = "默认启用 INT8 量化占位（未执行）"

    cfg["compression"] = compression
    idx = int(state.get("step_index") or 0) + 1
    flags = [k for k in ("distill", "prune", "quantize") if compression.get(k)]
    return {
        "pipeline_config": cfg,
        "step_index": idx,
        "events": [
            {
                "type": "tool",
                "tool": "compression_config",
                "message": f"压缩配置：{', '.join(flags) or '无'}",
            }
        ],
    }

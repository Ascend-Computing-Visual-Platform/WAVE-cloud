"""Single server-side feature gate for every WAVE Agent surface."""

from __future__ import annotations

from fastapi import HTTPException

from app.config import Settings, get_settings


def is_vela_enabled(settings: Settings | None = None) -> bool:
    return bool((settings or get_settings()).vela_enabled)


def require_vela_enabled() -> None:
    if not is_vela_enabled():
        raise HTTPException(status_code=503, detail="WAVE Agent 未启用")

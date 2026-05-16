from __future__ import annotations

import logging
from typing import Any

import httpx

from app.config import get_settings

log = logging.getLogger(__name__)


def list_repo_branches_stub(repo_url: str) -> list[dict[str, Any]]:
    """When CodeArts API is not configured, return placeholder branches."""
    return [
        {"name": "main", "commit_sha": "0000000", "stub": True},
        {"name": "dev", "commit_sha": "0000001", "stub": True},
    ]


async def fetch_repo_metadata(repo_url: str) -> dict[str, Any]:
    """Best-effort: if CODEARTS_TOKEN + base URL set, call DevCloud API; else stub."""
    settings = get_settings()
    if not settings.codearts_token or not settings.codearts_base_url:
        return {"repo_url": repo_url, "branches": list_repo_branches_stub(repo_url)}
    # Real CodeArts/DevCloud endpoints vary by product; keep generic GET example
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                f"{settings.codearts_base_url.rstrip('/')}/v4/repos",
                headers={"PRIVATE-TOKEN": settings.codearts_token},
            )
            if r.status_code >= 300:
                log.warning(
                    "codearts list repos failed: %s %s", r.status_code, r.text[:200]
                )
                return {
                    "repo_url": repo_url,
                    "branches": list_repo_branches_stub(repo_url),
                    "api_error": r.text[:200],
                }
            return {"repo_url": repo_url, "raw": r.json()}
    except Exception as e:  # noqa: BLE001
        log.warning("codearts request error: %s", e)
        return {
            "repo_url": repo_url,
            "branches": list_repo_branches_stub(repo_url),
            "error": str(e),
        }

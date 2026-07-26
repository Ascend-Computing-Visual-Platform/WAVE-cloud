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


async def fetch_repo_branches(repo_url: str) -> list[dict[str, Any]]:
    """获取仓库的分支列表（真实或 stub）。"""
    settings = get_settings()
    if not settings.codearts_token or not settings.codearts_base_url:
        return list_repo_branches_stub(repo_url)

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                f"{settings.codearts_base_url.rstrip('/')}/v4/repos/branches",
                headers={"PRIVATE-TOKEN": settings.codearts_token},
                params={"repo_url": repo_url},
            )
            if r.status_code >= 300:
                return list_repo_branches_stub(repo_url)
            data = r.json()
            if isinstance(data, list):
                return data
            return list_repo_branches_stub(repo_url)
    except Exception:
        return list_repo_branches_stub(repo_url)


async def commit_version_transaction(
    *,
    repo_url: str,
    branch: str,
    commit_message: str,
    files: list[dict[str, Any]],
    obs_checkpoint_key: str | None = None,
) -> dict[str, Any]:
    """执行三位一体的版本提交事务 (CodeArts + OBS + DB)。

    步骤:
      1. 向 CodeArts 推送训练配置/代码变更
      2. 记录 OBS checkpoint 路径关联
      3. 返回事务 ID 供 DB 记录

    Args:
        repo_url: CodeArts 仓库 URL
        branch: 目标分支
        commit_message: 提交信息
        files: 要提交的文件列表 [{path, content, encoding}]
        obs_checkpoint_key: OBS checkpoint 路径

    Returns:
        {"transaction_id", "commit_sha", "branch", "obs_checkpoint_key"}
    """
    settings = get_settings()
    transaction_id = f"tx-{_short_id(commit_message)}"

    result: dict[str, Any] = {
        "transaction_id": transaction_id,
        "branch": branch,
        "commit_sha": None,
        "commit_message": commit_message,
        "obs_checkpoint_key": obs_checkpoint_key,
        "files_committed": [f.get("path") for f in files],
        "mode": "local_stub",
    }

    if not settings.codearts_token or not settings.codearts_base_url:
        result["commit_sha"] = _short_id(commit_message + branch)[:8]
        result["stub"] = True
        return result

    # 真实 CodeArts API commit
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            payload = {
                "branch": branch,
                "commit_message": commit_message,
                "actions": [
                    {
                        "action": "create" if f.get("action") == "create" else "update",
                        "file_path": f["path"],
                        "content": f.get("content", ""),
                        "encoding": f.get("encoding", "text"),
                    }
                    for f in files
                ],
            }
            r = await client.post(
                f"{settings.codearts_base_url.rstrip('/')}/v4/repos/commits",
                headers={"PRIVATE-TOKEN": settings.codearts_token},
                params={"repo_url": repo_url},
                json=payload,
            )
            if r.status_code < 300:
                data = r.json()
                result["commit_sha"] = data.get("id") or data.get("sha")
                result["mode"] = "live"
            else:
                result["commit_sha"] = _short_id(commit_message + branch)[:8]
                result["stub"] = True
                result["api_error"] = r.text[:200]
    except Exception as exc:
        result["commit_sha"] = _short_id(commit_message + branch)[:8]
        result["stub"] = True
        result["error"] = str(exc)

    return result


async def list_commits(
    repo_url: str, branch: str = "main", per_page: int = 20
) -> list[dict[str, Any]]:
    """列出仓库分支的最近提交。"""
    settings = get_settings()
    if not settings.codearts_token or not settings.codearts_base_url:
        return [
            {
                "id": "0000000",
                "short_id": "0000000",
                "title": "stub commit",
                "author_name": "WAVE",
                "created_at": "",
                "stub": True,
            }
        ]

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                f"{settings.codearts_base_url.rstrip('/')}/v4/repos/commits",
                headers={"PRIVATE-TOKEN": settings.codearts_token},
                params={
                    "repo_url": repo_url,
                    "ref_name": branch,
                    "per_page": per_page,
                },
            )
            if r.status_code >= 300:
                return []
            return r.json() if isinstance(r.json(), list) else []
    except Exception:
        return []


async def compare_versions(
    repo_url: str,
    from_version: str,
    to_version: str,
) -> dict[str, Any]:
    """比较两个版本之间的差异。

    用于训练任务记录 git commit diff + OBS checkpoint 差异。
    """
    settings = get_settings()
    result = {
        "from": from_version,
        "to": to_version,
        "diffs": [],
        "mode": "local_stub",
    }

    if not settings.codearts_token or not settings.codearts_base_url:
        return result

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                f"{settings.codearts_base_url.rstrip('/')}/v4/repos/compare",
                headers={"PRIVATE-TOKEN": settings.codearts_token},
                params={
                    "repo_url": repo_url,
                    "from": from_version,
                    "to": to_version,
                },
            )
            if r.status_code < 300:
                data = r.json()
                result["diffs"] = data.get("diffs", [])
                result["mode"] = "live"
                return result
    except Exception:
        pass

    return result


def _short_id(base: str, length: int = 8) -> str:
    import hashlib

    return hashlib.sha256(base.encode()).hexdigest()[:length]

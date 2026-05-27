"""GitHub OAuth 2.0 service.

Docs: https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
"""

from __future__ import annotations

from urllib.parse import urlencode

import httpx

GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_USERINFO_URL = "https://api.github.com/user"


def build_authorize_url(client_id: str, redirect_uri: str, state: str = "") -> str:
    """Build GitHub OAuth authorization URL."""
    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "scope": "read:user user:email",
        "state": state,
    }
    return f"{GITHUB_AUTHORIZE_URL}?{urlencode(params)}"


async def exchange_code(
    client: httpx.AsyncClient,
    code: str,
    client_id: str,
    client_secret: str,
) -> dict:
    """Exchange authorization code for access token.

    Returns dict with 'access_token' on success, or 'error' on failure.
    """
    resp = await client.post(
        GITHUB_TOKEN_URL,
        data={
            "client_id": client_id,
            "client_secret": client_secret,
            "code": code,
        },
        headers={"Accept": "application/json"},
    )
    if resp.status_code >= 400:
        return {
            "error": f"GitHub token exchange failed: {resp.status_code} {resp.text[:200]}"
        }
    data = resp.json()
    if "error" in data:
        return {
            "error": f"GitHub error: {data.get('error_description', data['error'])}"
        }
    return data


async def fetch_user_info(
    client: httpx.AsyncClient,
    access_token: str,
) -> dict | None:
    """Fetch GitHub user profile. Returns None on failure."""
    resp = await client.get(
        GITHUB_USERINFO_URL,
        headers={
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/json",
        },
    )
    if resp.status_code >= 400:
        return None
    return resp.json()


async def fetch_user_email(
    client: httpx.AsyncClient,
    access_token: str,
) -> str | None:
    """Fetch primary email from GitHub (may be private)."""
    resp = await client.get(
        "https://api.github.com/user/emails",
        headers={
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/json",
        },
    )
    if resp.status_code >= 400:
        return None
    emails = resp.json()
    for entry in emails:
        if entry.get("primary") and entry.get("verified"):
            return entry["email"]
    return None

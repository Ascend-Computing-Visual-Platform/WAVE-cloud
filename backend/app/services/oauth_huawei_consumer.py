"""Huawei Consumer Account OAuth 2.0 service.

Docs: https://developer.huawei.com/consumer/cn/doc/HMSCore-Guides-V5/open-platform-oauth-0000001053629189-V5
"""

from __future__ import annotations

from urllib.parse import urlencode

import httpx

HUAWEI_AUTHORIZE_URL = "https://account.huawei.com/oauth2/v3/authorize"
HUAWEI_TOKEN_URL = "https://account.huawei.com/oauth2/v3/token"
HUAWEI_USERINFO_URL = "https://account.huawei.com/rest.php"


def build_authorize_url(client_id: str, redirect_uri: str, state: str = "") -> str:
    """Build Huawei consumer account OAuth authorization URL."""
    params = {
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "openid profile email",
        "state": state,
        "access_type": "offline",
    }
    return f"{HUAWEI_AUTHORIZE_URL}?{urlencode(params)}"


async def exchange_code(
    client: httpx.AsyncClient,
    code: str,
    client_id: str,
    client_secret: str,
    redirect_uri: str,
) -> dict:
    """Exchange authorization code for access_token + id_token.

    Returns dict with tokens on success, or 'error' on failure.
    """
    data = {
        "grant_type": "authorization_code",
        "code": code,
        "client_id": client_id,
        "client_secret": client_secret,
        "redirect_uri": redirect_uri,
    }
    resp = await client.post(
        HUAWEI_TOKEN_URL,
        data=data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    if resp.status_code >= 400:
        return {
            "error": f"Huawei token exchange failed: {resp.status_code} {resp.text[:200]}"
        }
    result = resp.json()
    if "error" in result:
        return {
            "error": f"Huawei error: {result.get('error_description', result['error'])}"
        }
    return result


async def fetch_user_info(
    client: httpx.AsyncClient,
    access_token: str,
) -> dict | None:
    """Fetch Huawei user profile using access_token."""
    params = {
        "nsp_svc": "GOpen.User.getInfo",
        "access_token": access_token,
    }
    resp = await client.get(HUAWEI_USERINFO_URL, params=params)
    if resp.status_code >= 400:
        return None
    data = resp.json()
    # Huawei returns error in 'error' field or NSP_STATUS
    if "error" in data or data.get("NSP_STATUS"):
        return None
    return data


async def decode_id_token_simple(id_token: str) -> dict | None:
    """Decode Huawei id_token payload without signature verification (for extracting sub).

    NOTE: For production, verify the token signature using Huawei's public keys.
    This is acceptable here because we already have the access_token from a trusted
    token exchange with Huawei's server.
    """
    import base64
    import json

    parts = id_token.split(".")
    if len(parts) != 3:
        return None
    try:
        payload = parts[1]
        # Add padding if needed
        padding = 4 - len(payload) % 4
        if padding != 4:
            payload += "=" * padding
        decoded = base64.urlsafe_b64decode(payload)
        return json.loads(decoded)
    except Exception:
        return None

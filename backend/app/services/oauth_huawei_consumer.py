"""Huawei Consumer Account OAuth 2.0 service.

Docs: https://developer.huawei.com/consumer/cn/doc/HMSCore-Guides-V5/open-platform-oauth-0000001053629189-V5
"""

from __future__ import annotations

from urllib.parse import urlencode

import httpx

HUAWEI_AUTHORIZE_URL = "https://oauth-login.cloud.huawei.com/oauth2/v2/authorize"
HUAWEI_TOKEN_URL = "https://oauth-login.cloud.huawei.com/oauth2/v3/token"
HUAWEI_USERINFO_URL = (
    "https://account.cloud.huawei.com/rest.php?nsp_svc=GOpen.User.getInfo"
)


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
    try:
        result = resp.json()
    except ValueError:
        return {"error": "Huawei token exchange returned invalid JSON"}
    if not isinstance(result, dict):
        return {"error": "Huawei token exchange returned an invalid payload"}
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
    resp = await client.post(
        HUAWEI_USERINFO_URL,
        data={"access_token": access_token, "getNickName": "1"},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    if resp.status_code >= 400:
        return None
    try:
        data = resp.json()
    except ValueError:
        return None
    if not isinstance(data, dict):
        return None
    # Huawei reports business errors in NSP_STATUS response header.
    if "error" in data or resp.headers.get("NSP_STATUS"):
        return None
    return data

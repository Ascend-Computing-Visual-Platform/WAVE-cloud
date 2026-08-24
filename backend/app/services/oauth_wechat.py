"""WeChat Open Platform OAuth 2.0 service (PC QR code login).

Docs: https://developers.weixin.qq.com/doc/oplatform/Website_App/WeChat_Login/Wechat_Login.html
"""

from __future__ import annotations

from urllib.parse import urlencode

import httpx

WECHAT_AUTHORIZE_URL = "https://open.weixin.qq.com/connect/qrconnect"
WECHAT_TOKEN_URL = "https://api.weixin.qq.com/sns/oauth2/access_token"
WECHAT_REFRESH_URL = "https://api.weixin.qq.com/sns/oauth2/refresh_token"
WECHAT_USERINFO_URL = "https://api.weixin.qq.com/sns/userinfo"


def build_authorize_url(app_id: str, redirect_uri: str, state: str = "") -> str:
    """Build WeChat OAuth authorization URL for PC web login."""
    params = {
        "appid": app_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "snsapi_login",
        "state": state,
    }
    return f"{WECHAT_AUTHORIZE_URL}?{urlencode(params)}#wechat_redirect"


async def exchange_code(
    client: httpx.AsyncClient,
    code: str,
    app_id: str,
    app_secret: str,
) -> dict:
    """Exchange authorization code for access_token + openid.

    Returns dict with 'access_token', 'openid', 'unionid' on success, or 'errcode'/'errmsg' on failure.
    """
    params = {
        "appid": app_id,
        "secret": app_secret,
        "code": code,
        "grant_type": "authorization_code",
    }
    resp = await client.get(WECHAT_TOKEN_URL, params=params)
    if resp.status_code >= 400:
        return {"error": f"WeChat token exchange failed: HTTP {resp.status_code}"}
    try:
        data = resp.json()
    except ValueError:
        return {"error": "WeChat token exchange returned invalid JSON"}
    if not isinstance(data, dict):
        return {"error": "WeChat token exchange returned an invalid payload"}
    if "errcode" in data and data["errcode"] != 0:
        return {
            "error": f"WeChat error {data['errcode']}: {data.get('errmsg', 'unknown')}"
        }
    return data


async def fetch_user_info(
    client: httpx.AsyncClient,
    access_token: str,
    openid: str,
) -> dict | None:
    """Fetch WeChat user profile (requires snsapi_login scope)."""
    params = {
        "access_token": access_token,
        "openid": openid,
        "lang": "zh_CN",
    }
    resp = await client.get(WECHAT_USERINFO_URL, params=params)
    if resp.status_code >= 400:
        return None
    try:
        data = resp.json()
    except ValueError:
        return None
    if not isinstance(data, dict):
        return None
    if "errcode" in data and data["errcode"] != 0:
        return None
    return data

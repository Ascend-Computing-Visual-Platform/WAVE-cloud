"""Provider-neutral OAuth authorization-code orchestration.

All client secrets and provider access tokens remain on the WAVE backend.
"""

from __future__ import annotations

import base64
from dataclasses import dataclass
from hashlib import sha256
import secrets
from typing import Literal

import httpx

from app.config import Settings
from app.services import oauth_github, oauth_huawei_consumer, oauth_wechat

OAuthProvider = Literal["github", "wechat", "huawei-consumer"]
OAuthClientType = Literal["web", "app"]
SUPPORTED_PROVIDERS: tuple[OAuthProvider, ...] = (
    "github",
    "wechat",
    "huawei-consumer",
)


@dataclass(frozen=True)
class OAuthIdentity:
    provider: OAuthProvider
    provider_user_id: str
    display_name: str | None
    email: str | None
    avatar_url: str | None


def provider_configured(settings: Settings, provider: OAuthProvider) -> bool:
    if provider == "github":
        return bool(
            settings.github_client_id
            and settings.github_client_secret
            and settings.github_redirect_uri
        )
    if provider == "wechat":
        return bool(
            settings.wechat_app_id
            and settings.wechat_app_secret
            and settings.wechat_redirect_uri
        )
    return bool(
        settings.huawei_consumer_client_id
        and settings.huawei_consumer_client_secret
        and settings.huawei_consumer_redirect_uri
    )


def new_pkce_pair() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(48)
    digest = sha256(verifier.encode("ascii")).digest()
    challenge = base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")
    return verifier, challenge


def build_provider_authorize_url(
    settings: Settings,
    provider: OAuthProvider,
    state: str,
    code_challenge: str | None = None,
) -> str:
    if provider == "github":
        return oauth_github.build_authorize_url(
            str(settings.github_client_id),
            str(settings.github_redirect_uri),
            state,
            code_challenge,
        )
    if provider == "wechat":
        return oauth_wechat.build_authorize_url(
            str(settings.wechat_app_id), str(settings.wechat_redirect_uri), state
        )
    return oauth_huawei_consumer.build_authorize_url(
        str(settings.huawei_consumer_client_id),
        str(settings.huawei_consumer_redirect_uri),
        state,
    )


async def exchange_provider_identity(
    client: httpx.AsyncClient,
    settings: Settings,
    provider: OAuthProvider,
    code: str,
    code_verifier: str | None = None,
) -> OAuthIdentity:
    if provider == "github":
        tokens = await oauth_github.exchange_code(
            client,
            code,
            str(settings.github_client_id),
            str(settings.github_client_secret),
            str(settings.github_redirect_uri),
            code_verifier,
        )
        _raise_provider_error(tokens)
        access_token = _required_string(tokens, "access_token", "GitHub")
        profile = await oauth_github.fetch_user_info(client, access_token)
        if not profile or profile.get("id") is None:
            raise ValueError("无法获取 GitHub 用户信息")
        email = await oauth_github.fetch_user_email(client, access_token)
        provider_id = str(profile["id"])
        login = _optional_string(profile, "login") or provider_id
        return OAuthIdentity(
            provider=provider,
            provider_user_id=provider_id,
            display_name=_optional_string(profile, "name") or login,
            email=email,
            avatar_url=_optional_string(profile, "avatar_url"),
        )

    if provider == "wechat":
        return await exchange_wechat_identity(
            client,
            str(settings.wechat_app_id),
            str(settings.wechat_app_secret),
            code,
        )

    tokens = await oauth_huawei_consumer.exchange_code(
        client,
        code,
        str(settings.huawei_consumer_client_id),
        str(settings.huawei_consumer_client_secret),
        str(settings.huawei_consumer_redirect_uri),
    )
    _raise_provider_error(tokens)
    access_token = _required_string(tokens, "access_token", "华为账号")
    profile = await oauth_huawei_consumer.fetch_user_info(client, access_token)
    if not profile:
        raise ValueError("无法获取华为账号用户信息")
    openid = _optional_string(profile, "openID") or _optional_string(profile, "openid")
    unionid = _optional_string(profile, "unionID") or _optional_string(
        profile, "unionid"
    )
    provider_id = unionid or openid
    if not provider_id:
        raise ValueError("华为账号未返回 OpenID 或 UnionID")
    return OAuthIdentity(
        provider=provider,
        provider_user_id=provider_id,
        display_name=_optional_string(profile, "displayName"),
        email=_optional_string(profile, "email"),
        avatar_url=_optional_string(profile, "headPictureURL"),
    )


async def exchange_wechat_identity(
    client: httpx.AsyncClient,
    app_id: str,
    app_secret: str,
    code: str,
) -> OAuthIdentity:
    """Exchange a website or native OpenSDK code using backend-only secrets."""
    tokens = await oauth_wechat.exchange_code(
        client,
        code,
        app_id,
        app_secret,
    )
    _raise_provider_error(tokens)
    access_token = _required_string(tokens, "access_token", "微信")
    openid = _required_string(tokens, "openid", "微信")
    unionid = _optional_string(tokens, "unionid")
    profile = await oauth_wechat.fetch_user_info(client, access_token, openid)
    if not profile:
        raise ValueError("无法获取微信用户信息")
    return OAuthIdentity(
        provider="wechat",
        provider_user_id=unionid or openid,
        display_name=_optional_string(profile, "nickname"),
        email=None,
        avatar_url=_optional_string(profile, "headimgurl"),
    )


def _raise_provider_error(data: dict) -> None:
    error = data.get("error")
    if error:
        raise ValueError(str(error))


def _required_string(data: dict, key: str, provider_label: str) -> str:
    value = _optional_string(data, key)
    if not value:
        raise ValueError(f"{provider_label} 未返回 {key}")
    return value


def _optional_string(data: dict | None, key: str) -> str | None:
    if not data:
        return None
    value = data.get(key)
    if isinstance(value, str) and value.strip():
        return value.strip()
    return None

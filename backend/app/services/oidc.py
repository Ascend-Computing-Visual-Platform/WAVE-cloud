"""OIDC discovery, JWKS fetch, and id_token verification for Huawei IAM / generic IdPs."""

from __future__ import annotations

import time
from typing import Any

import httpx
import jwt
from jwt.exceptions import InvalidKeyError, InvalidTokenError

from app.config import Settings

_DISCOVERY_TTL_SEC = 120.0
_JWKS_TTL_SEC = 120.0
_discovery_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_jwks_cache: dict[str, tuple[float, dict[str, Any]]] = {}

_ALLOWED_ALGS = frozenset(
    {"RS256", "RS384", "RS512", "ES256", "ES384", "ES512", "PS256", "PS384", "PS512"}
)


async def _http_get_json(client: httpx.AsyncClient, url: str) -> dict[str, Any] | None:
    try:
        r = await client.get(url, follow_redirects=True)
    except httpx.RequestError:
        return None
    if r.status_code >= 300:
        return None
    try:
        data = r.json()
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


async def fetch_discovery(
    issuer: str, client: httpx.AsyncClient
) -> dict[str, Any] | None:
    """Return OpenID Provider Metadata or None if unavailable."""
    issuer_n = issuer.rstrip("/")
    now = time.monotonic()
    hit = _discovery_cache.get(issuer_n)
    if hit and now < hit[0]:
        return hit[1]
    url = f"{issuer_n}/.well-known/openid-configuration"
    meta = await _http_get_json(client, url)
    if meta:
        _discovery_cache[issuer_n] = (now + _DISCOVERY_TTL_SEC, meta)
    return meta


def merge_oidc_endpoints(
    settings: Settings,
    issuer: str,
    discovered: dict[str, Any] | None,
) -> dict[str, Any]:
    """Resolve authorization/token/userinfo/jwks URLs and issuer identifier for JWT iss."""
    issuer_n = issuer.rstrip("/")
    d = discovered or {}
    issuer_identifier = d.get("issuer")
    if not isinstance(issuer_identifier, str) or not issuer_identifier.strip():
        issuer_identifier = issuer_n
    auth_ep = (
        settings.oidc_authorization_endpoint
        or d.get("authorization_endpoint")
        or f"{issuer_n}/oauth2/authorize"
    )
    token_ep = (
        settings.oidc_token_endpoint
        or d.get("token_endpoint")
        or f"{issuer_n}/oauth2/token"
    )
    userinfo_ep = (
        settings.oidc_userinfo_endpoint
        or d.get("userinfo_endpoint")
        or f"{issuer_n}/oauth2/userinfo"
    )
    jwks_uri = settings.oidc_jwks_uri or d.get("jwks_uri") or f"{issuer_n}/oauth2/jwks"
    return {
        "issuer": issuer_n,
        "issuer_identifier": str(issuer_identifier).rstrip("/"),
        "authorization_endpoint": str(auth_ep),
        "token_endpoint": str(token_ep),
        "userinfo_endpoint": str(userinfo_ep),
        "jwks_uri": str(jwks_uri),
    }


async def load_oidc_endpoints(
    settings: Settings, client: httpx.AsyncClient
) -> dict[str, Any]:
    if not settings.oidc_issuer:
        raise ValueError("OIDC_ISSUER 未配置")
    issuer = settings.oidc_issuer.strip()
    discovered = await fetch_discovery(issuer, client)
    return merge_oidc_endpoints(settings, issuer, discovered)


async def fetch_jwks(jwks_uri: str, client: httpx.AsyncClient) -> dict[str, Any]:
    now = time.monotonic()
    hit = _jwks_cache.get(jwks_uri)
    if hit and now < hit[0]:
        return hit[1]
    data = await _http_get_json(client, jwks_uri)
    if not data or "keys" not in data:
        raise ValueError(f"无法拉取 JWKS: {jwks_uri}")
    _jwks_cache[jwks_uri] = (now + _JWKS_TTL_SEC, data)
    return data


def verify_id_token(
    id_token: str,
    jwks: dict[str, Any],
    issuer_identifier: str,
    audience: str,
) -> dict[str, Any]:
    """Validate id_token signature and claims (iss, aud, exp)."""
    header = jwt.get_unverified_header(id_token)
    kid = header.get("kid")
    alg = header.get("alg") or "RS256"
    if alg not in _ALLOWED_ALGS:
        raise ValueError(f"不支持的 id_token 算法: {alg}")
    keys = jwks.get("keys")
    if not isinstance(keys, list) or not keys:
        raise ValueError("JWKS keys 为空")
    key_data: dict[str, Any] | None = None
    if kid:
        for k in keys:
            if isinstance(k, dict) and k.get("kid") == kid:
                key_data = k
                break
    if key_data is None:
        key_data = next((k for k in keys if isinstance(k, dict)), None)
    if not key_data:
        raise ValueError("JWKS 中无有效密钥")
    try:
        signing_key = jwt.PyJWK(key_data).key
    except (InvalidKeyError, KeyError, ValueError) as e:
        # PyJWT raises InvalidKeyError for a bad JWK, but a JWK missing "alg" can
        # surface as KeyError before it gets that far - both mean the same thing here.
        raise ValueError(f"解析 JWK 失败: {e}") from e
    try:
        claims = jwt.decode(
            id_token,
            signing_key,
            algorithms=[alg],
            audience=audience,
            options={"verify_iss": False},
        )
    except InvalidTokenError as e:
        raise ValueError(f"id_token 签名校验失败: {e}") from e
    if not isinstance(claims, dict):
        raise ValueError("id_token payload 无效")
    token_iss = str(claims.get("iss", "")).rstrip("/")
    expected_iss = issuer_identifier.rstrip("/")
    if token_iss != expected_iss:
        raise ValueError("id_token iss 与预期 Issuer 不一致")
    return claims


async def fetch_userinfo(
    userinfo_url: str, access_token: str, client: httpx.AsyncClient
) -> dict[str, Any]:
    r = await client.get(
        userinfo_url,
        headers={"Authorization": f"Bearer {access_token}"},
    )
    if r.status_code >= 300:
        return {}
    try:
        data = r.json()
    except ValueError:
        return {}
    return data if isinstance(data, dict) else {}

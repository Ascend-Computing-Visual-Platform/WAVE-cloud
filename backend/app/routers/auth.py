from __future__ import annotations

from typing import Annotated
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, Form
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth_utils import create_access_token, hash_password, verify_password
from app.config import Settings, get_settings
from app.database import get_db
<<<<<<< Updated upstream
from app.db_models import User
=======
from app.db_models import OAuthAccount, User
from app.dependencies import get_current_user
>>>>>>> Stashed changes
from app.services.oidc import (
    fetch_jwks,
    fetch_userinfo,
    load_oidc_endpoints,
    verify_id_token,
)

router = APIRouter()


class RegisterBody(BaseModel):
    username: str
    password: str
    display_name: str | None = None


def _user_dict(u: User) -> dict:
    return {
        "id": u.id,
        "username": u.username,
        "display_name": u.display_name,
        "created_at": u.created_at.isoformat() if u.created_at else None,
    }


@router.get("/me")
def get_me(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    """获取当前登录用户信息（含关联的 OAuth 账户）。"""
    accounts = (
        db.execute(
            select(OAuthAccount).where(OAuthAccount.user_id == user.id)
        )
        .scalars()
        .all()
    )
    return {
        "ok": True,
        "data": {
            **_user_dict(user),
            "oauth_accounts": [
                {
                    "provider": a.provider,
                    "provider_user_id": a.provider_user_id,
                    "email": a.email,
                    "display_name": a.display_name,
                }
                for a in accounts
            ],
        },
    }


@router.post("/login")
def login(
    username: str = Form(),
    password: str = Form(),
    db: Session = Depends(get_db),
) -> dict:
    row = db.execute(select(User).where(User.username == username)).scalar_one_or_none()
    if not row or not verify_password(password, row.password_hash):
        return {"ok": False, "error": "用户名或密码错误"}
    token = create_access_token(str(row.id), {"username": row.username})
    return {"ok": True, "data": {"access_token": token, "user": _user_dict(row)}}


@router.post("/register")
def register(body: RegisterBody, db: Session = Depends(get_db)) -> dict:
    if len(body.username) < 3 or len(body.password) < 6:
        return {"ok": False, "error": "用户名或密码过短"}
    exists = db.execute(
        select(User).where(User.username == body.username)
    ).scalar_one_or_none()
    if exists:
        return {"ok": False, "error": "用户名已存在"}
    u = User(
        username=body.username,
        password_hash=hash_password(body.password),
        display_name=body.display_name or body.username,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return {"ok": True, "data": _user_dict(u)}


@router.get("/huawei/authorize")
async def huawei_authorize() -> dict:
    """Return OIDC authorization URL for SPA redirect, or demo hint."""
    s = get_settings()
    if s.huawei_iam_demo:
        return {
            "ok": True,
            "data": {
                "mode": "demo",
                "message": "已开启 HUAWEI_IAM_DEMO：请使用 POST /api/auth/huawei/demo 获取演示令牌（仅开发）",
            },
        }
    if not (s.oidc_issuer and s.oidc_client_id and s.oidc_redirect_uri):
        return {
            "ok": False,
            "error": "未配置 OIDC（OIDC_ISSUER / OIDC_CLIENT_ID / OIDC_REDIRECT_URI）或 HUAWEI_IAM_DEMO",
        }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            endpoints = await load_oidc_endpoints(s, client)
    except ValueError as e:
        return {"ok": False, "error": str(e)}
    q = urlencode(
        {
            "client_id": s.oidc_client_id,
            "response_type": "code",
            "scope": "openid profile",
            "redirect_uri": s.oidc_redirect_uri,
        }
    )
    auth_url = f"{endpoints['authorization_endpoint']}?{q}"
    return {"ok": True, "data": {"mode": "oidc", "url": auth_url}}


class HuaweiTokenBody(BaseModel):
    code: str | None = None


def _pick_display_name(userinfo: dict, verified_claims: dict | None) -> str | None:
    for k in ("name", "preferred_username", "nickname"):
        v = userinfo.get(k)
        if isinstance(v, str) and v.strip():
            return v.strip()
    if verified_claims:
        for k in ("name", "preferred_username", "nickname"):
            v = verified_claims.get(k)
            if isinstance(v, str) and v.strip():
                return v.strip()
    return None


async def _resolve_oidc_subject(
    settings: Settings,
    id_token: str | None,
    access_token: str | None,
    client: httpx.AsyncClient,
    endpoints: dict,
) -> tuple[str | None, str | None, str | None]:
    """Returns (sub, display_name, error_message)."""
    verified: dict | None = None
    if id_token:
        try:
            jwks = await fetch_jwks(endpoints["jwks_uri"], client)
            verified = verify_id_token(
                id_token,
                jwks,
                endpoints["issuer_identifier"],
                str(settings.oidc_client_id),
            )
        except ValueError as e:
            return None, None, str(e)
    userinfo: dict = {}
    if access_token:
        userinfo = await fetch_userinfo(
            endpoints["userinfo_endpoint"], access_token, client
        )
    id_sub = verified.get("sub") if verified else None
    ui_sub = userinfo.get("sub")
    if id_sub is not None and ui_sub is not None and str(id_sub) != str(ui_sub):
        return None, None, "userinfo 与 id_token 的 sub 不一致"
    sub = ui_sub or id_sub
    if not sub:
        return None, None, "无法解析 OIDC sub（需要 id_token 或 access_token+userinfo）"
    name = _pick_display_name(userinfo, verified)
    return str(sub), name, None


def _ensure_iam_user(db: Session, sub: str, name: str | None) -> User:
    user = db.execute(select(User).where(User.iam_sub == sub)).scalar_one_or_none()
    if user:
        if name and user.display_name != name:
            user.display_name = name
            db.add(user)
            db.commit()
            db.refresh(user)
        return user
    uname = (name or sub)[:120]
    base = uname
    i = 0
    while db.execute(select(User).where(User.username == uname)).scalar_one_or_none():
        i += 1
        uname = f"{base}_{i}"
    user = User(username=uname, password_hash=None, iam_sub=sub, display_name=name)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/huawei/token")
async def huawei_token(body: HuaweiTokenBody, db: Session = Depends(get_db)) -> dict:
    """Exchange authorization code for app JWT (OIDC), or fail with guidance."""
    s = get_settings()
    if s.huawei_iam_demo:
        return {"ok": False, "error": "演示模式请使用 /api/auth/huawei/demo"}
    if not body.code:
        return {"ok": False, "error": "缺少 code"}
    if not (
        s.oidc_issuer
        and s.oidc_client_id
        and s.oidc_client_secret
        and s.oidc_redirect_uri
    ):
        return {"ok": False, "error": "OIDC 未完整配置"}
    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            endpoints = await load_oidc_endpoints(s, client)
        except ValueError as e:
            return {"ok": False, "error": str(e)}
        r = await client.post(
            endpoints["token_endpoint"],
            data={
                "grant_type": "authorization_code",
                "code": body.code,
                "redirect_uri": s.oidc_redirect_uri,
                "client_id": s.oidc_client_id,
                "client_secret": s.oidc_client_secret,
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"},
        )
        if r.status_code >= 300:
            return {
                "ok": False,
                "error": f"OIDC token 交换失败: {r.status_code} {r.text[:300]}",
            }
        tokens = r.json()
        id_token = tokens.get("id_token")
        access = tokens.get("access_token")
        if not id_token and not access:
            return {"ok": False, "error": "令牌响应中无 id_token 与 access_token"}
        sub, name, err = await _resolve_oidc_subject(
            s, id_token, access, client, endpoints
        )
    if err:
        return {"ok": False, "error": err}
    if not sub:
        return {"ok": False, "error": "无法确定登录用户（sub）"}
    user = _ensure_iam_user(db, sub, name)
    token = create_access_token(str(user.id), {"username": user.username, "iam": True})
    return {"ok": True, "data": {"access_token": token, "user": _user_dict(user)}}


@router.post("/huawei/demo")
def huawei_demo(db: Session = Depends(get_db)) -> dict:
    """Development-only: create/find demo IAM user and return JWT."""
    s = get_settings()
    if not s.huawei_iam_demo:
        return {"ok": False, "error": "未开启 HUAWEI_IAM_DEMO"}
    sub = "huawei-iam-demo-sub"
    user = db.execute(select(User).where(User.iam_sub == sub)).scalar_one_or_none()
    if not user:
        user = User(
            username="iam_demo",
            password_hash=None,
            iam_sub=sub,
            display_name="华为 IAM 演示用户",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    token = create_access_token(str(user.id), {"username": user.username, "iam": True})
    return {"ok": True, "data": {"access_token": token, "user": _user_dict(user)}}

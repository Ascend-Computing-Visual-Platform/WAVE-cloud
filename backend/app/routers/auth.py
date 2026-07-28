from __future__ import annotations

from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, Form
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.auth_utils import create_access_token, hash_password, verify_password
from app.config import Settings, get_settings
from app.database import get_db
from app.db_models import (
    BillingAccount,
    BillingLedger,
    ComputeSession,
    CopilotSession,
    Dataset,
    ModelFile,
    OAuthAccount,
    TrainingJob,
    User,
    WorkspaceMember,
)
from app.dependencies import get_current_user
from app.services.default_workspace import ensure_default_workspace
from app.services.oidc import (
    fetch_jwks,
    fetch_userinfo,
    load_oidc_endpoints,
    verify_id_token,
)

router = APIRouter()


def _resolve_oauth_user(
    db: Session,
    provider: str,
    provider_user_id: str,
    email: str | None = None,
    display_name: str | None = None,
    avatar_url: str | None = None,
) -> User:
    """Resolve or create a user from OAuth provider info.

    Priority:
    1. Find existing OAuthAccount by (provider, provider_user_id)
    2. If not found and email provided, find User by email
    3. If still not found, create new User + OAuthAccount
    """
    # 1. Try to find existing OAuth account
    oauth = db.execute(
        select(OAuthAccount).where(
            OAuthAccount.provider == provider,
            OAuthAccount.provider_user_id == provider_user_id,
        )
    ).scalar_one_or_none()

    if oauth:
        user = db.get(User, oauth.user_id)
        if user:
            # Update display_name / avatar if changed
            changed = False
            if display_name and user.display_name != display_name:
                user.display_name = display_name
                changed = True
            if avatar_url and user.avatar_url != avatar_url:
                user.avatar_url = avatar_url
                changed = True
            if changed:
                db.add(user)
                db.commit()
                db.refresh(user)
            return user

    # 2. Try to find existing user by email
    user = None
    if email:
        user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()

    # 3. Create new user if needed
    if not user:
        uname = (display_name or email or provider_user_id)[:120]
        base = uname
        i = 0
        while db.execute(
            select(User).where(User.username == uname)
        ).scalar_one_or_none():
            i += 1
            uname = f"{base}_{i}"
        user = User(
            username=uname,
            password_hash=None,
            email=email,
            display_name=display_name or uname,
            avatar_url=avatar_url,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        ensure_default_workspace(db, user)

    # Link OAuth account to user
    oauth = OAuthAccount(
        user_id=user.id,
        provider=provider,
        provider_user_id=provider_user_id,
        email=email,
        display_name=display_name,
        avatar_url=avatar_url,
    )
    db.add(oauth)
    db.commit()
    return user


class RegisterBody(BaseModel):
    username: str
    password: str
    display_name: str | None = None


def _user_dict(u: User) -> dict:
    return {
        "id": u.id,
        "username": u.username,
        "display_name": u.display_name,
        "email": u.email,
        "avatar_url": u.avatar_url,
        "created_at": u.created_at.isoformat() if u.created_at else None,
    }


@router.get("/me")
def get_me(user: User = Depends(get_current_user)) -> dict:
    return {"ok": True, "data": _user_dict(user)}


@router.delete("/me")
def delete_me(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """删除当前用户及其所有关联数据。"""
    user_id = user.id

    # 删除用户的 OAuth 关联账户
    db.execute(delete(OAuthAccount).where(OAuthAccount.user_id == user_id))

    # 删除用户的 Copilot 会话（包含 messages 和 pending_actions，通过 cascade 自动删除）
    db.execute(delete(CopilotSession).where(CopilotSession.owner_id == user_id))

    # 删除用户的算力会话和模拟账务记录
    db.execute(delete(BillingLedger).where(BillingLedger.owner_id == user_id))
    db.execute(delete(ComputeSession).where(ComputeSession.owner_id == user_id))
    db.execute(delete(BillingAccount).where(BillingAccount.owner_id == user_id))

    # 删除用户的训练任务
    db.execute(delete(TrainingJob).where(TrainingJob.owner_id == user_id))

    # 删除用户的数据集（包含 images 和 tasks，通过 cascade 自动删除）
    db.execute(delete(Dataset).where(Dataset.owner_id == user_id))

    # 删除用户的模型文件记录
    db.execute(delete(ModelFile).where(ModelFile.owner_id == user_id))

    # 删除用户的工作区成员关系
    db.execute(delete(WorkspaceMember).where(WorkspaceMember.user_id == user_id))

    # 删除用户本身
    db.delete(user)
    db.commit()

    return {"ok": True, "data": {"deleted": True}}


@router.post("/login")
def login(
    username: str = Form(),
    password: str = Form(),
    db: Session = Depends(get_db),
) -> dict:
    settings = get_settings()
    row = db.execute(select(User).where(User.username == username)).scalar_one_or_none()

    # Check account lockout
    if row and row.locked_until:
        now = datetime.now(timezone.utc)
        if row.locked_until > now:
            remaining = int((row.locked_until - now).total_seconds()) + 1
            return {
                "ok": False,
                "error": f"账户已被锁定，请 {remaining} 秒后重试",
                "retry_after_seconds": remaining,
            }
        # lock expired — reset
        row.failed_login_attempts = 0
        row.locked_until = None
        db.commit()

    if not row or not verify_password(password, row.password_hash):
        if row:
            row.failed_login_attempts += 1
            if row.failed_login_attempts >= settings.password_max_failed_attempts:
                row.locked_until = datetime.now(timezone.utc) + timedelta(
                    minutes=settings.password_lockout_minutes
                )
            db.commit()
        return {"ok": False, "error": "用户名或密码错误"}

    # Reset on successful login
    row.failed_login_attempts = 0
    row.locked_until = None
    db.commit()

    token = create_access_token(str(row.id), {"username": row.username})
    return {"ok": True, "data": {"access_token": token, "user": _user_dict(row)}}


@router.post("/register")
def register(body: RegisterBody, db: Session = Depends(get_db)) -> dict:
    settings = get_settings()

    # Username validation
    if len(body.username) < 3 or len(body.username) > 64:
        return {"ok": False, "error": "用户名长度必须为 3-64 字符"}

    # Password policy
    pw = body.password
    if len(pw) < settings.password_min_length:
        return {
            "ok": False,
            "error": f"密码长度至少 {settings.password_min_length} 字符",
        }
    if settings.password_require_digit and not any(c.isdigit() for c in pw):
        return {"ok": False, "error": "密码必须包含至少一个数字"}
    if settings.password_require_special and not any(
        c in "!@#$%^&*()_+-=[]{}|;:,.<>?/~`" for c in pw
    ):
        return {"ok": False, "error": "密码必须包含至少一个特殊字符"}
    if len(set(pw.lower())) < 4:
        return {"ok": False, "error": "密码不能过于简单（至少包含 4 种不同字符）"}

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
    ensure_default_workspace(db, u)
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
    ensure_default_workspace(db, user)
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
        ensure_default_workspace(db, user)
    else:
        ensure_default_workspace(db, user)
    token = create_access_token(str(user.id), {"username": user.username, "iam": True})
    return {"ok": True, "data": {"access_token": token, "user": _user_dict(user)}}


# ---------------------------------------------------------------------------
# GitHub OAuth
# ---------------------------------------------------------------------------


@router.get("/github/authorize")
def github_authorize() -> dict:
    """Return GitHub OAuth authorization URL."""
    from app.services.oauth_github import build_authorize_url

    s = get_settings()
    if not (s.github_client_id and s.github_redirect_uri):
        return {
            "ok": False,
            "error": "未配置 GitHub OAuth（GITHUB_CLIENT_ID / GITHUB_REDIRECT_URI）",
        }
    url = build_authorize_url(s.github_client_id, s.github_redirect_uri)
    return {"ok": True, "data": {"mode": "oauth", "url": url}}


class OAuthCodeBody(BaseModel):
    code: str | None = None


@router.post("/github/token")
async def github_token(body: OAuthCodeBody, db: Session = Depends(get_db)) -> dict:
    """Exchange GitHub authorization code for app JWT."""
    from app.services.oauth_github import (
        exchange_code,
        fetch_user_email,
        fetch_user_info,
    )

    s = get_settings()
    if not body.code:
        return {"ok": False, "error": "缺少 code"}
    if not (s.github_client_id and s.github_client_secret):
        return {"ok": False, "error": "GitHub OAuth 未完整配置"}

    async with httpx.AsyncClient(timeout=30.0) as client:
        token_data = await exchange_code(
            client, body.code, s.github_client_id, s.github_client_secret
        )
        if "error" in token_data:
            return {"ok": False, "error": token_data["error"]}
        access_token = token_data.get("access_token")
        if not access_token:
            return {"ok": False, "error": "GitHub 未返回 access_token"}

        gh_user = await fetch_user_info(client, access_token)
        if not gh_user:
            return {"ok": False, "error": "无法获取 GitHub 用户信息"}

        gh_email = gh_user.get("email")
        if not gh_email:
            gh_email = await fetch_user_email(client, access_token)

    gh_id = str(gh_user["id"])
    gh_login = gh_user.get("login", gh_id)
    gh_name = gh_user.get("name") or gh_login
    gh_avatar = gh_user.get("avatar_url")

    user = _resolve_oauth_user(
        db,
        provider="github",
        provider_user_id=gh_id,
        email=gh_email,
        display_name=gh_name,
        avatar_url=gh_avatar,
    )
    token = create_access_token(str(user.id), {"username": user.username})
    return {"ok": True, "data": {"access_token": token, "user": _user_dict(user)}}


# ---------------------------------------------------------------------------
# WeChat Open Platform OAuth
# ---------------------------------------------------------------------------


@router.get("/wechat/authorize")
def wechat_authorize() -> dict:
    """Return WeChat OAuth authorization URL."""
    from app.services.oauth_wechat import build_authorize_url

    s = get_settings()
    if not (s.wechat_app_id and s.wechat_redirect_uri):
        return {
            "ok": False,
            "error": "未配置微信登录（WECHAT_APP_ID / WECHAT_REDIRECT_URI）",
        }
    url = build_authorize_url(s.wechat_app_id, s.wechat_redirect_uri)
    return {"ok": True, "data": {"mode": "oauth", "url": url}}


@router.post("/wechat/token")
async def wechat_token(body: OAuthCodeBody, db: Session = Depends(get_db)) -> dict:
    """Exchange WeChat authorization code for app JWT."""
    from app.services.oauth_wechat import exchange_code, fetch_user_info

    s = get_settings()
    if not body.code:
        return {"ok": False, "error": "缺少 code"}
    if not (s.wechat_app_id and s.wechat_app_secret):
        return {"ok": False, "error": "微信登录未完整配置"}

    async with httpx.AsyncClient(timeout=30.0) as client:
        token_data = await exchange_code(
            client, body.code, s.wechat_app_id, s.wechat_app_secret
        )
        if "error" in token_data:
            return {"ok": False, "error": token_data["error"]}

        access_token = token_data.get("access_token")
        openid = token_data.get("openid")
        unionid = token_data.get("unionid")

        if not access_token or not openid:
            return {"ok": False, "error": "微信未返回 access_token 或 openid"}

        # Prefer unionid as provider_user_id (stable across apps in same open platform)
        provider_user_id = unionid or openid

        wx_user = await fetch_user_info(client, access_token, openid)

    wx_nickname = None
    wx_avatar = None
    if wx_user:
        wx_nickname = wx_user.get("nickname")
        wx_avatar = wx_user.get("headimgurl")

    user = _resolve_oauth_user(
        db,
        provider="wechat",
        provider_user_id=provider_user_id,
        email=None,  # WeChat does not provide email
        display_name=wx_nickname,
        avatar_url=wx_avatar,
    )
    token = create_access_token(str(user.id), {"username": user.username})
    return {"ok": True, "data": {"access_token": token, "user": _user_dict(user)}}


# ---------------------------------------------------------------------------
# Huawei Consumer Account OAuth
# ---------------------------------------------------------------------------


@router.get("/huawei-consumer/authorize")
def huawei_consumer_authorize() -> dict:
    """Return Huawei consumer account OAuth authorization URL."""
    from app.services.oauth_huawei_consumer import build_authorize_url

    s = get_settings()
    if not (s.huawei_consumer_client_id and s.huawei_consumer_redirect_uri):
        return {
            "ok": False,
            "error": "未配置华为账号登录（HUAWEI_CONSUMER_CLIENT_ID / HUAWEI_CONSUMER_REDIRECT_URI）",
        }
    url = build_authorize_url(
        s.huawei_consumer_client_id, s.huawei_consumer_redirect_uri
    )
    return {"ok": True, "data": {"mode": "oauth", "url": url}}


@router.post("/huawei-consumer/token")
async def huawei_consumer_token(
    body: OAuthCodeBody, db: Session = Depends(get_db)
) -> dict:
    """Exchange Huawei consumer account authorization code for app JWT."""
    from app.services.oauth_huawei_consumer import (
        decode_id_token_simple,
        exchange_code,
        fetch_user_info,
    )

    s = get_settings()
    if not body.code:
        return {"ok": False, "error": "缺少 code"}
    if not (
        s.huawei_consumer_client_id
        and s.huawei_consumer_client_secret
        and s.huawei_consumer_redirect_uri
    ):
        return {"ok": False, "error": "华为账号登录未完整配置"}

    async with httpx.AsyncClient(timeout=30.0) as client:
        token_data = await exchange_code(
            client,
            body.code,
            s.huawei_consumer_client_id,
            s.huawei_consumer_client_secret,
            s.huawei_consumer_redirect_uri,
        )
        if "error" in token_data:
            return {"ok": False, "error": token_data["error"]}

        access_token = token_data.get("access_token")
        id_token = token_data.get("id_token")

        if not access_token and not id_token:
            return {"ok": False, "error": "华为未返回 access_token 或 id_token"}

        # Extract sub from id_token
        hw_sub = None
        hw_name = None
        if id_token:
            claims = await decode_id_token_simple(id_token)
            if claims:
                hw_sub = claims.get("sub")
                hw_name = claims.get("name") or claims.get("preferred_username")

        hw_avatar = None
        if access_token:
            hw_user = await fetch_user_info(client, access_token)
            if hw_user:
                hw_sub = hw_sub or hw_user.get("openid") or hw_user.get("unionid")
                hw_name = (
                    hw_name or hw_user.get("nickname") or hw_user.get("displayName")
                )
                hw_avatar = hw_user.get("headimgurl") or hw_user.get("avatarUrl")

    if not hw_sub:
        return {"ok": False, "error": "无法确定华为账号用户标识"}

    user = _resolve_oauth_user(
        db,
        provider="huawei_consumer",
        provider_user_id=str(hw_sub),
        email=None,
        display_name=hw_name,
        avatar_url=hw_avatar,
    )
    token = create_access_token(str(user.id), {"username": user.username})
    return {"ok": True, "data": {"access_token": token, "user": _user_dict(user)}}

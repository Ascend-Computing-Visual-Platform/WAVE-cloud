from __future__ import annotations

from datetime import datetime, timedelta, timezone
from hashlib import sha256
import re
import secrets
from typing import cast
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, Form, HTTPException
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.auth_utils import create_access_token, hash_password, verify_password
from app.config import Settings, get_settings
from app.database import get_db
from app.db_models import (
    AccountDeletionRequest,
    BillingAccount,
    BillingLedger,
    ComputeSession,
    CopilotSession,
    Dataset,
    ModelFile,
    OAuthAccount,
    OAuthLoginFlow,
    TrainingJob,
    User,
    WorkspaceMember,
)
from app.dependencies import get_current_user
from app.services.default_workspace import ensure_default_workspace
from app.services.oauth_flow import (
    OAuthClientType,
    OAuthProvider,
    SUPPORTED_PROVIDERS,
    build_provider_authorize_url,
    exchange_provider_identity,
    exchange_wechat_identity,
    new_pkce_pair,
    provider_configured,
)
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


class AccountDeletionRequestBody(BaseModel):
    confirmation: str
    reason: str | None = None


def _deletion_request_dict(row: AccountDeletionRequest) -> dict:
    return {
        "id": row.id,
        "request_number": row.request_number,
        "status": row.status,
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
    }


@router.post("/me/deletion-requests")
def create_account_deletion_request(
    body: AccountDeletionRequestBody,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """Create an owner-only request without immediately deleting business data."""
    if body.confirmation != "REQUEST ACCOUNT DELETION":
        raise HTTPException(status_code=422, detail="账号删除申请需要二次确认")
    reason = (body.reason or "").strip()
    if len(reason) > 1000:
        raise HTTPException(status_code=422, detail="删除申请说明过长")
    existing = (
        db.execute(
            select(AccountDeletionRequest)
            .where(
                AccountDeletionRequest.user_id == user.id,
                AccountDeletionRequest.status.in_(("pending", "processing")),
            )
            .order_by(AccountDeletionRequest.created_at.desc())
        )
        .scalars()
        .first()
    )
    if existing:
        return {"ok": True, "data": _deletion_request_dict(existing)}
    now = datetime.now(timezone.utc)
    row = AccountDeletionRequest(
        request_number=f"WDR-{now.strftime('%Y%m%d')}-{secrets.token_hex(5).upper()}",
        user_id=user.id,
        status="pending",
        reason=reason or None,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"ok": True, "data": _deletion_request_dict(row)}


@router.get("/me/deletion-requests/latest")
def get_latest_account_deletion_request(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    row = (
        db.execute(
            select(AccountDeletionRequest)
            .where(AccountDeletionRequest.user_id == user.id)
            .order_by(AccountDeletionRequest.created_at.desc())
        )
        .scalars()
        .first()
    )
    return {"ok": True, "data": _deletion_request_dict(row) if row else None}


@router.post("/me/deletion-requests/{request_id}/cancel")
def cancel_account_deletion_request(
    request_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    row = db.execute(
        select(AccountDeletionRequest).where(
            AccountDeletionRequest.id == request_id,
            AccountDeletionRequest.user_id == user.id,
        )
    ).scalar_one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="删除申请不存在")
    if row.status != "pending":
        raise HTTPException(status_code=409, detail="当前删除申请状态不可撤销")
    row.status = "cancelled"
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"ok": True, "data": _deletion_request_dict(row)}


@router.delete("/me")
def delete_me(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    """删除当前用户及其所有关联数据。"""
    if not get_settings().account_immediate_delete_enabled:
        raise HTTPException(
            status_code=409,
            detail="即时账号删除已关闭，请先提交账号与数据删除申请",
        )
    user_id = user.id

    # 删除用户的 OAuth 关联账户
    db.execute(delete(OAuthAccount).where(OAuthAccount.user_id == user_id))
    db.execute(delete(OAuthLoginFlow).where(OAuthLoginFlow.user_id == user_id))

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


@router.post("/test-login")
def test_login(db: Session = Depends(get_db)) -> dict:
    """Issue a WAVE JWT for the explicitly enabled integration-test account."""
    settings = get_settings()
    if not settings.auth_test_login_enabled:
        return {"ok": False, "error": "测试账号入口未启用"}
    username = settings.auth_test_username.strip()
    if len(username) < 3 or len(username) > 64:
        return {"ok": False, "error": "AUTH_TEST_USERNAME 配置无效"}
    user = db.execute(
        select(User).where(User.username == username)
    ).scalar_one_or_none()
    if not user:
        user = User(
            username=username,
            password_hash=None,
            display_name=settings.auth_test_display_name.strip() or username,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    ensure_default_workspace(db, user)
    token = create_access_token(
        str(user.id), {"username": user.username, "test_account": True}
    )
    return {
        "ok": True,
        "data": {
            "access_token": token,
            "user": _user_dict(user),
            "test_account": True,
        },
    }


@router.get("/providers")
def auth_providers() -> dict:
    """Return login availability without exposing provider credentials."""
    settings = get_settings()
    return {
        "ok": True,
        "data": {
            "password": True,
            "test_account": settings.auth_test_login_enabled,
            "github": provider_configured(settings, "github"),
            "wechat": provider_configured(settings, "wechat"),
            "wechat_native": bool(
                settings.wechat_mobile_app_id and settings.wechat_mobile_app_secret
            ),
            "huawei_consumer": provider_configured(settings, "huawei-consumer"),
        },
    }


@router.get("/stats")
def auth_stats(
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Return aggregate account statistics for signed-in users."""
    settings = get_settings()
    statement = select(func.count(User.id))
    test_username = settings.auth_test_username.strip()
    if test_username:
        statement = statement.where(User.username != test_username)
    account_count = db.scalar(statement) or 0
    return {"ok": True, "data": {"account_count": account_count}}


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
def github_authorize(
    client: OAuthClientType = "web",
    binding_challenge: str | None = None,
    db: Session = Depends(get_db),
) -> dict:
    return _begin_oauth(db, "github", client, binding_challenge)


class OAuthCodeBody(BaseModel):
    code: str | None = None


@router.post("/github/token")
async def github_token(body: OAuthCodeBody) -> dict:
    return _legacy_oauth_exchange_disabled(body)


# ---------------------------------------------------------------------------
# WeChat Open Platform OAuth
# ---------------------------------------------------------------------------


@router.get("/wechat/authorize")
def wechat_authorize(
    client: OAuthClientType = "web",
    binding_challenge: str | None = None,
    db: Session = Depends(get_db),
) -> dict:
    return _begin_oauth(db, "wechat", client, binding_challenge)


@router.post("/wechat/token")
async def wechat_token(body: OAuthCodeBody) -> dict:
    return _legacy_oauth_exchange_disabled(body)


# ---------------------------------------------------------------------------
# Huawei Consumer Account OAuth
# ---------------------------------------------------------------------------


@router.get("/huawei-consumer/authorize")
def huawei_consumer_authorize(
    client: OAuthClientType = "web",
    binding_challenge: str | None = None,
    db: Session = Depends(get_db),
) -> dict:
    return _begin_oauth(db, "huawei-consumer", client, binding_challenge)


@router.post("/huawei-consumer/token")
async def huawei_consumer_token(
    body: OAuthCodeBody,
) -> dict:
    return _legacy_oauth_exchange_disabled(body)


class OAuthGrantBody(BaseModel):
    grant: str
    flow_nonce: str
    client: OAuthClientType
    binding_verifier: str | None = None


def _legacy_oauth_exchange_disabled(body: OAuthCodeBody) -> dict:
    _ = body.code
    return {
        "ok": False,
        "error": (
            "直接 code 交换已停用；请重新从 authorize 接口发起带 state 的安全登录"
        ),
    }


def _secret_hash(value: str) -> str:
    return sha256(value.encode("utf-8")).hexdigest()


def _begin_oauth(
    db: Session,
    provider: OAuthProvider,
    client_type: OAuthClientType,
    binding_challenge: str | None,
) -> dict:
    settings = get_settings()
    if not provider_configured(settings, provider):
        labels = {
            "github": "GitHub OAuth",
            "wechat": "微信开放平台",
            "huawei-consumer": "华为账号服务",
        }
        return {"ok": False, "error": f"{labels[provider]} 未完整配置"}

    if client_type == "app":
        if not binding_challenge or not re.fullmatch(
            r"[0-9a-f]{64}", binding_challenge
        ):
            return {"ok": False, "error": "App OAuth 客户端绑定 challenge 无效"}
    elif binding_challenge is not None:
        return {"ok": False, "error": "Web OAuth 不接受客户端绑定 challenge"}

    state = secrets.token_urlsafe(32)
    verifier = None
    challenge = None
    if provider == "github":
        verifier, challenge = new_pkce_pair()
    now = datetime.now(timezone.utc)
    expire_minutes = min(max(settings.oauth_flow_expire_minutes, 1), 30)
    flow = OAuthLoginFlow(
        provider=provider,
        client_type=client_type,
        state_hash=_secret_hash(state),
        code_verifier=verifier,
        client_binding_hash=binding_challenge,
        expires_at=now + timedelta(minutes=expire_minutes),
    )
    db.add(flow)
    db.commit()
    db.refresh(flow)
    authorize_url = build_provider_authorize_url(settings, provider, state, challenge)
    return {
        "ok": True,
        "data": {
            "mode": "oauth",
            "provider": provider,
            "client": client_type,
            "url": authorize_url,
            "flow_nonce": flow.id,
            "expires_in": expire_minutes * 60,
        },
    }


def _aware_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _flow_callback_uri(flow: OAuthLoginFlow) -> str:
    settings = get_settings()
    if flow.client_type == "app":
        uri = settings.oauth_app_callback_uri.strip()
        if not uri.lower().startswith("waveapp://"):
            raise ValueError("OAUTH_APP_CALLBACK_URI 必须使用 waveapp://")
        return uri
    uri = settings.oauth_web_callback_uri.strip()
    if not uri.lower().startswith(("http://", "https://")):
        raise ValueError("OAUTH_WEB_CALLBACK_URI 必须使用 http:// 或 https://")
    return uri


def _redirect_flow(
    flow: OAuthLoginFlow,
    *,
    grant: str | None = None,
    error: str | None = None,
) -> RedirectResponse:
    params = {
        "provider": flow.provider,
        "flow": flow.id,
    }
    if grant:
        params["grant"] = grant
    if error:
        params["error"] = error[:240]
    base = _flow_callback_uri(flow)
    separator = "&" if "?" in base else "?"
    return RedirectResponse(f"{base}{separator}{urlencode(params)}", status_code=302)


def _claim_callback_flow(
    db: Session, provider: OAuthProvider, state: str | None
) -> OAuthLoginFlow:
    if not state:
        raise HTTPException(status_code=400, detail="OAuth 回调缺少 state")
    flow = db.execute(
        select(OAuthLoginFlow).where(
            OAuthLoginFlow.provider == provider,
            OAuthLoginFlow.state_hash == _secret_hash(state),
        )
    ).scalar_one_or_none()
    now = datetime.now(timezone.utc)
    if not flow or _aware_utc(flow.expires_at) <= now:
        raise HTTPException(status_code=400, detail="OAuth state 无效或已过期")
    if flow.authorized_at is not None:
        raise HTTPException(status_code=409, detail="OAuth state 已经使用")
    result = db.execute(
        update(OAuthLoginFlow)
        .where(
            OAuthLoginFlow.id == flow.id,
            OAuthLoginFlow.authorized_at.is_(None),
        )
        .values(authorized_at=now)
    )
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(status_code=409, detail="OAuth state 已经使用")
    db.commit()
    db.refresh(flow)
    return flow


@router.get("/oauth/{provider}/callback")
async def oauth_provider_callback(
    provider: str,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    error_description: str | None = None,
    db: Session = Depends(get_db),
) -> RedirectResponse:
    if provider not in SUPPORTED_PROVIDERS:
        raise HTTPException(status_code=404, detail="不支持的 OAuth Provider")
    typed_provider = cast(OAuthProvider, provider)
    flow = _claim_callback_flow(db, typed_provider, state)
    now = datetime.now(timezone.utc)
    if error:
        return _redirect_flow(flow, error=error_description or error)
    if not code:
        return _redirect_flow(flow, error="第三方未返回授权码")

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            identity = await exchange_provider_identity(
                client,
                get_settings(),
                typed_provider,
                code,
                flow.code_verifier,
            )
        provider_name = (
            "huawei_consumer" if typed_provider == "huawei-consumer" else typed_provider
        )
        user = _resolve_oauth_user(
            db,
            provider=provider_name,
            provider_user_id=identity.provider_user_id,
            email=identity.email,
            display_name=identity.display_name,
            avatar_url=identity.avatar_url,
        )
    except (httpx.HTTPError, ValueError) as exc:
        return _redirect_flow(flow, error=str(exc))

    grant = secrets.token_urlsafe(32)
    grant_seconds = min(max(get_settings().oauth_grant_expire_seconds, 30), 300)
    flow.user_id = user.id
    flow.grant_hash = _secret_hash(grant)
    flow.grant_expires_at = now + timedelta(seconds=grant_seconds)
    db.add(flow)
    db.commit()
    return _redirect_flow(flow, grant=grant)


@router.post("/oauth/grant")
def exchange_oauth_grant(body: OAuthGrantBody, db: Session = Depends(get_db)) -> dict:
    flow = db.get(OAuthLoginFlow, body.flow_nonce)
    now = datetime.now(timezone.utc)
    binding_valid = True
    if flow and flow.client_type == "app":
        binding_valid = bool(
            flow.client_binding_hash
            and body.binding_verifier
            and 43 <= len(body.binding_verifier) <= 128
            and secrets.compare_digest(
                flow.client_binding_hash, _secret_hash(body.binding_verifier)
            )
        )
    if (
        not flow
        or flow.client_type != body.client
        or not binding_valid
        or flow.grant_hash is None
        or not secrets.compare_digest(flow.grant_hash, _secret_hash(body.grant))
        or flow.user_id is None
        or flow.grant_expires_at is None
        or _aware_utc(flow.grant_expires_at) <= now
        or flow.grant_consumed_at is not None
    ):
        return {"ok": False, "error": "OAuth 登录票据无效、过期或已经使用"}
    user = db.get(User, flow.user_id)
    if not user:
        return {"ok": False, "error": "OAuth 登录用户不存在"}
    result = db.execute(
        update(OAuthLoginFlow)
        .where(
            OAuthLoginFlow.id == flow.id,
            OAuthLoginFlow.grant_consumed_at.is_(None),
        )
        .values(grant_consumed_at=now)
    )
    if result.rowcount != 1:
        db.rollback()
        return {"ok": False, "error": "OAuth 登录票据已经使用"}
    db.commit()
    token = create_access_token(
        str(user.id), {"username": user.username, "oauth": flow.provider}
    )
    return {
        "ok": True,
        "data": {
            "access_token": token,
            "user": _user_dict(user),
            "provider": flow.provider,
        },
    }


class WechatNativeCallbackBody(BaseModel):
    flow_nonce: str
    state: str
    code: str


@router.get("/wechat/native/authorize")
def wechat_native_authorize(db: Session = Depends(get_db)) -> dict:
    """Create state for the reviewed HarmonyOS/mobile WeChat OpenSDK app."""
    settings = get_settings()
    app_id = (settings.wechat_mobile_app_id or "").strip()
    if not app_id or not settings.wechat_mobile_app_secret:
        return {"ok": False, "error": "微信 HarmonyOS 移动应用未完整配置"}
    state = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    expire_minutes = min(max(settings.oauth_flow_expire_minutes, 1), 30)
    flow = OAuthLoginFlow(
        provider="wechat-native",
        client_type="app",
        state_hash=_secret_hash(state),
        expires_at=now + timedelta(minutes=expire_minutes),
    )
    db.add(flow)
    db.commit()
    db.refresh(flow)
    return {
        "ok": True,
        "data": {
            "mode": "native",
            "provider": "wechat-native",
            "client": "app",
            "app_id": app_id,
            "state": state,
            "flow_nonce": flow.id,
            "expires_in": expire_minutes * 60,
        },
    }


@router.post("/wechat/native/callback")
async def wechat_native_callback(
    body: WechatNativeCallbackBody,
    db: Session = Depends(get_db),
) -> dict:
    """Exchange an OpenSDK authorization response without exposing AppSecret."""
    settings = get_settings()
    app_id = (settings.wechat_mobile_app_id or "").strip()
    app_secret = (settings.wechat_mobile_app_secret or "").strip()
    if not app_id or not app_secret:
        return {"ok": False, "error": "微信 HarmonyOS 移动应用未完整配置"}
    if (
        not body.flow_nonce
        or not body.state
        or not body.code
        or len(body.state) > 512
        or len(body.code) > 2048
    ):
        return {"ok": False, "error": "微信原生登录回调参数无效"}
    flow = db.get(OAuthLoginFlow, body.flow_nonce)
    now = datetime.now(timezone.utc)
    if (
        not flow
        or flow.provider != "wechat-native"
        or flow.client_type != "app"
        or not secrets.compare_digest(flow.state_hash, _secret_hash(body.state))
        or _aware_utc(flow.expires_at) <= now
        or flow.authorized_at is not None
    ):
        return {"ok": False, "error": "微信原生登录 state 无效、过期或已经使用"}
    claimed = db.execute(
        update(OAuthLoginFlow)
        .where(
            OAuthLoginFlow.id == flow.id,
            OAuthLoginFlow.authorized_at.is_(None),
        )
        .values(authorized_at=now)
    )
    if claimed.rowcount != 1:
        db.rollback()
        return {"ok": False, "error": "微信原生登录 state 已经使用"}
    db.commit()
    db.refresh(flow)

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            identity = await exchange_wechat_identity(
                client, app_id, app_secret, body.code
            )
        user = _resolve_oauth_user(
            db,
            provider="wechat",
            provider_user_id=identity.provider_user_id,
            email=identity.email,
            display_name=identity.display_name,
            avatar_url=identity.avatar_url,
        )
    except (httpx.HTTPError, ValueError) as exc:
        return {"ok": False, "error": str(exc)}

    completed_at = datetime.now(timezone.utc)
    flow.user_id = user.id
    flow.grant_consumed_at = completed_at
    db.add(flow)
    db.commit()
    token = create_access_token(
        str(user.id), {"username": user.username, "oauth": "wechat-native"}
    )
    return {
        "ok": True,
        "data": {
            "access_token": token,
            "user": _user_dict(user),
            "provider": "wechat",
        },
    }

# Prompt 02 — Auth & Identity

> **Role:** Build the complete authentication & identity subsystem of WAVE-cloud:
> local accounts, JWT sessions, password policy + lockout, account deletion, OAuth
> (GitHub / WeChat web+native / Huawei IAM demo / Huawei consumer / generic OIDC),
> the OAuth login-flow state machine, user preferences, per-user storage, and the
> shared test user bootstrap. Follow `00-global-conventions.md`.
> **Needs from 01:** Settings, models (`User`, `OAuthAccount`, `OAuthLoginFlow`,
> `AccountDeletionRequest`, `UserPreference`, `UserCloudCredential`, `SystemLog`),
> logging, realtime helpers, `get_db`. **Exports to:** every other part
> (`get_current_user` dependency, JWT encode/decode, `ensure_shared_test_user`).

## 1. Deliverables

```
backend/app/
  auth_utils.py             password hashing/verify, JWT create/decode, lockout helpers
  dependencies.py           get_current_user (Bearer), optional-auth variant, permission deps
  routers/auth.py           all /api/v1/auth/* endpoints
  routers/preferences.py    /api/v1/preferences/*
  routers/user_storage.py   /api/v1/storage/* (quota + usage)
  services/oauth_flow.py    OAuthLoginFlow state machine (authorize → token/callback → grant)
  services/oauth_github.py  GitHub provider
  services/oauth_wechat.py  WeChat web + native + mobile providers
  services/oauth_huawei_consumer.py  Huawei consumer provider
  services/oidc.py          generic OIDC provider (authorization code + PKCE)
  services/shared_test_user.py  ensure_shared_test_user(db, settings)
  services/user_cloud_credentials.py  encrypted credential storage (import_shared_test_user_obs_credentials)
  services/user_storage.py  per-user storage quota ledger
  services/preferences.py   preference get/set
  services/oauth_* support: routers/auth.py may host /oauth/{provider}/callback + /oauth/grant
  tests/test_auth_api.py, test_auth_extended.py, test_auth_oidc.py, test_auth_utils.py,
       test_oauth_login_flow.py, test_oauth_services.py, test_oidc_service.py,
       test_shared_test_user.py, test_storage_credentials_api.py, test_user_storage.py,
       test_preferences_api.py, test_account_deletion_requests.py, test_dependencies.py
```

## 2. Endpoint surface (all under `/api` and `/api/v1`)

| Method & path | Behavior |
|---|---|
| `POST /auth/register` | username + password (+ display_name, email optional). Validate: username slug-safe 3–32 chars, unique; password ≥ `password_min_length` (8), contains digit when `password_require_digit`; return `{ok, user: {id, username, display_name}, token}`. Auto-create default workspace (part 03 owns workspace creation; call its service with a guard import). |
| `POST /auth/login` | Rate-limited (10/min bucket). Verify password; on failure increment `failed_login_attempts`, lock when ≥ `password_max_failed_attempts` (5) for `password_lockout_minutes` (15) — 423 `{"ok": false, "error": "account_locked", "retry_after_seconds": N}`; on success clear counters, update `last_login_at`, return `{ok, token, user}`. |
| `POST /auth/test-login` | Only when `auth_test_login_enabled`; fixed user `auth_test_username` ("wave_test") with display name "WAVE 测试账号"; used by CI/demos. |
| `GET /auth/me` | Current user profile + workspace membership summary. |
| `GET /auth/providers` | List enabled OAuth providers + their `/authorize` URLs. |
| `GET /auth/huawei/authorize` · `POST /auth/huawei/token` · `POST /auth/huawei/demo` | Huawei IAM demo flow; demo issues a JWT when `huawei_iam_demo=true` (dev/demo only, labeled). |
| `GET /auth/github/authorize` · `POST /auth/github/token` | GitHub OAuth. |
| `GET /auth/wechat/authorize` · `POST /auth/wechat/token` | WeChat web login. |
| `GET /auth/wechat/native/authorize` · `POST /auth/wechat/native/callback` | WeChat native (QR scan) login. |
| `GET /auth/huawei-consumer/authorize` · `POST /auth/huawei-consumer/token` | Huawei consumer (HarmonyOS app) login. |
| `GET /auth/oauth/{provider}/callback` | Browser callback: exchanges code via provider, creates/links `OAuthAccount`, issues JWT, redirects to `oauth_web_callback_uri` (frontend `/auth/callback`), embedding result in the URL hash/query. |
| `POST /auth/oauth/grant` | App (HarmonyOS) flow: mobile app polls/consumes a short-lived grant bound to the browser flow (`oauth_grant_expire_seconds=90`); returns `{ok, token}`. |
| `POST /auth/me/deletion-requests` · `GET /auth/me/deletion-requests/latest` · `POST /auth/me/deletion-requests/{id}/cancel` | Graceful account deletion request (scheduled purge). |
| `DELETE /auth/me` | Immediate deletion when `account_immediate_delete_enabled` else requires a pending deletion request; deletes user + owned workspaces/projects (cascade per part 03/04 services) + cloud credentials; returns 204. |
| `GET/PUT /preferences` | User preference bag (JSON values, `UserPreference` rows). |
| `GET /storage/usage` · `GET /storage/quota` | Per-user storage bytes used vs quota (from workspace tier config when scoped). |
| `POST /auth/logout` | Client-side only (JWT stateless); returns `{ok: true}` (no server state). |

All endpoints except `/register`, `/login`, `/test-login`, OAuth authorize/token/callback
paths require `get_current_user`.

## 3. auth_utils.py & dependencies.py

- `hash_password(password) -> str` (bcrypt via passlib), `verify_password(raw, hash) -> bool`.
- `create_access_token(user_id, username, expires_minutes=None) -> str` — HS256 JWT,
  claims: `sub` (str user id), `username`, `exp`, `iat`, `jwt_id` (uuid).
- `decode_token(token) -> dict` raising `TokenError` on invalid/expired.
- `get_current_user` (FastAPI dependency): parse `Authorization: Bearer`; decode; load
  `User`; raise 401 `{"ok": false, "error": "unauthorized"}` / `"invalid_token"` /
  `"user_inactive"` (403). Optional variant returns None when header absent.
- `get_optional_user`, and (part 03 provides) `require_workspace_member`,
  `require_project_permission` — define the signatures here, implement in 03.

## 4. OAuth login-flow state machine (`services/oauth_flow.py`)

Purpose: web login and HarmonyOS app login share one browser session; the app never
handles the OAuth redirect.

1. `start_flow(provider, redirect_uri, scope) -> flow_id, state, authorize_url` —
   persists `OAuthLoginFlow` (state random, `expires_at = now + oauth_flow_expire_minutes`).
2. Provider callback exchanges `code` for identity (provider account id, username/email).
3. `complete_flow(provider, code, state)`: find unconsumed non-expired flow; upsert
   `OAuthAccount`; create user if first login (random password, unusable); consume flow;
   return `(user, token)`.
4. `issue_grant(user, flow) -> grant_id` (expires `oauth_grant_expire_seconds`);
   `consume_grant(grant_id) -> token` — the app flow. Replay-safe: grant single-use,
   stored hashed.
5. Flow expiry/cleanup: delete expired flows on each start.

## 5. Providers

- **GitHub** (`oauth_github.py`): authorize URL → `https://github.com/login/oauth/authorize`,
  token POST to `https://github.com/login/oauth/access_token`, userinfo
  `https://api.github.com/user`. Config: `github_client_id/secret/redirect_uri`.
- **WeChat** (`oauth_wechat.py`): web (`https://open.weixin.qq.com/connect/qrconnect`,
  scope snsapi_login), native (QR code via `https://api.weixin.qq.com/cgi-bin/qrcode/...`
  or the `/cgi-bin/shorturl` path — implement the documented web QR flow), mobile
  (`wechat_mobile_app_id/secret`). Token endpoint `https://api.weixin.qq.com/sns/oauth2/access_token`,
  userinfo `/sns/userinfo`. Unionid handling for cross-app identity.
- **Huawei consumer** (`oauth_huawei_consumer.py`): authorize + token at
  `https://oauth-login.cloud.huawei.com/oauth2/v2/authorize` /
  `/oauth2/v3/token`; userinfo at `/rest.php` — unionID identity.
- **OIDC** (`oidc.py`): generic `oidc_issuer/client_id/client_secret/redirect_uri` +
  explicit `authorization_endpoint/token_endpoint/userinfo_endpoint/jwks_uri` overrides;
  PKCE (`code_challenge` S256) + `nonce`; verify `id_token` signature via JWKS and `iss/aud/exp`.
- Huawei IAM demo (`huawei_iam_demo`): deterministic demo JWT for local/CI (labeled `demo`).

All provider modules expose a uniform interface: `authorize_url(state, redirect_uri)`,
`exchange_code(code, redirect_uri) -> ProviderIdentity(provider_account_id, username, email)`.

## 6. Shared test user & cloud credentials

- `ensure_shared_test_user(db, settings)`: when `shared_test_username` is set, create
  (idempotent) the fixed test user with `shared_test_password`/`shared_test_display_name`
  ("共享测试账号" default). Called from `main.py` lifespan.
- `import_shared_test_user_obs_credentials(db, user, settings)`: if `hw_ak/hw_sk/obs_bucket`
  configured, store a `UserCloudCredential` for that user (encrypted with
  `credential_encryption_key`); return the row or None.
- `user_cloud_credentials.py` also exposes `get_credentials(db, user_id, provider)` and
  `save_credentials(...)` used by part 06; encryption = Fernet(key derived from
  `credential_encryption_key`), never plaintext in DB.

## 7. Account deletion semantics

- Graceful: `AccountDeletionRequest(status="pending")`; cancel allowed while pending;
  actual purge scheduled (immediate in dev when `account_immediate_delete_enabled`).
- Purge order: revoke tokens (no server state), delete cloud credentials, owned
  workspaces (cascade: projects → datasets/images/annotations → versions → files on
  disk via part 04 storage service), OAuthAccount links, preferences, user row.
- `DELETE /auth/me` returns 204 only after successful purge; otherwise 409
  `{"ok": false, "error": "deletion_conflict", "data": {blockers: [...]}}`.

## 8. Acceptance criteria

1. Register → login → `/auth/me` round-trip works; wrong password increments lockout
   counters; 5 failures → 423 until expiry.
2. JWT expires per `jwt_expire_minutes`; expired/invalid tokens → 401 envelope.
3. GitHub + WeChat + Huawei-consumer + OIDC flows complete the state machine without
   real credentials when the provider endpoint is mocked (httpx MockTransport):
   authorize → callback → user created → JWT issued; grant flow issues one-time tokens.
4. `/auth/providers` lists exactly the configured providers.
5. `ensure_shared_test_user` is idempotent (run twice, one user); OBS credentials row
   exists and `sk` is not readable in plaintext (assert no substring in DB dump).
6. Deletion request → cancel works; immediate delete removes user and cascades.
7. Tests: `pytest tests/test_auth_api.py tests/test_auth_extended.py tests/test_auth_oidc.py
   tests/test_auth_utils.py tests/test_oauth_login_flow.py tests/test_oauth_services.py
   tests/test_oidc_service.py tests/test_shared_test_user.py tests/test_storage_credentials_api.py
   tests/test_user_storage.py tests/test_preferences_api.py tests/test_account_deletion_requests.py
   tests/test_dependencies.py -q` green (6 of these are the flaky-in-local-only set — if
   `test_oauth_login_flow.py` fails locally but passes in isolation, trust CI's
   `pytest -n auto --dist worksteal`).

## 9. Non-goals

- No refresh tokens (stateless JWT only), no email verification, no SMS.
- No password reset flow (not in the product yet).
- Do not store OAuth access tokens for later API calls except the minimal identity mapping.

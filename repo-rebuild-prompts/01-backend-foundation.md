# Prompt 01 — Backend Foundation & App Shell

> **Role:** You are a senior FastAPI engineer. Build the **foundation layer** of the
> WAVE-cloud backend from scratch: configuration, database, ORM models, startup
> schema bootstrap, middleware, structured logging, Socket.IO realtime, and the
> FastAPI application shell that wires every other part's routers.
> Follow `00-global-conventions.md` exactly. Output goes in `backend/`.
> **Dependencies:** none (this is the base). **Exports to:** every other backend part
> (routers mount into `main.py`; services import models/settings/logging/realtime).

## 1. Deliverables & file layout

```
backend/
  requirements.txt            (root of repo, actually — pinned deps, see below)
  app/
    __init__.py
    config.py                 Pydantic Settings + .env contract
    database.py               engine, SessionLocal, Base, get_db
    db_models.py              facade re-exporting every model (canonical import point)
    models/                   __init__.py + one module per domain (see §3)
    db_migrate.py             ensure_*_schema(engine) compat functions
    logging.py                structlog init, request context, DB log handler
    middleware.py             RateLimitMiddleware + LocalOnlyPolicyMiddleware
    realtime.py               socketio server, rooms, emit helpers, socket events
    storage_local.py          local file storage (ensure_data_dirs, save/delete/read)
    spa_static.py             SPAStaticFiles (mount built frontend, html=True)
    slug_utils.py             slugify helper
    main.py                   FastAPI app, lifespan, middlewares, exception handlers,
                              route registration, /health, asgi_app merge
  alembic/                    env.py + versions/ (see §6)
  alembic.ini
  tests/                      conftest.py + foundation tests (health, config, database,
                              middleware, storage_local, spa_static, db_migrate, slug_utils)
```

## 2. Dependencies (root `requirements.txt` — pinned exactly)

`fastapi==0.115.6`, `starlette>=0.40,<0.42`, `uvicorn[standard]==0.32.1`,
`sqlalchemy==2.0.36`, `alembic>=1.14,<2`, `python-multipart==0.0.17`,
`python-jose[cryptography]==3.3.0`, `passlib[bcrypt]==1.7.4`, `bcrypt==4.0.1`,
`httpx==0.28.1`, `pydantic-settings==2.6.1`, `pymysql==1.1.1`, `psycopg[binary]==3.2.13`,
`esdk-obs-python==3.24.6.1`, `python-socketio==5.11.4`, `structlog>=24.1.0,<25`,
`gunicorn>=22,<24`, `langgraph>=0.3.34,<0.4`, `langchain-core>=0.3.86,<0.5`,
`langchain-openai>=0.2.0,<0.5`, `langgraph-checkpoint-sqlite>=2.0.11,<3`, `PyYAML>=6.0,<7`,
`mcp>=1.27.2,<2`, `sse-starlette>=2.1,<2.2`, `Pillow>=10.0,<11`, `numpy>=1.26,<3`,
`onnxruntime>=1.20,<2`, `paramiko>=3.5,<4`, `alibabacloud-pai-dlc20201203==1.4.17`,
`alibabacloud-tea-openapi>=0.3.15,<0.4`, `oss2==2.19.1`.
Python: `>=3.11,<3.14` (`.python-version`). pytest config lives in root `pyproject.toml`
(`pythonpath=["backend"]`, `testpaths=["backend/tests"]`).

## 3. Data models (full table inventory — `backend/app/models/`)

Write SQLAlchemy 2.0 `DeclarativeBase` models with snake_case tables matching these names
(collation/schema choices follow SQLAlchemy defaults; `id` = Integer PK autoincrement
unless noted; `created_at`/`updated_at` = UTC datetimes on almost everything).

- `models/user.py`: `User` (username unique, email unique nullable, password_hash,
  display_name, avatar_url, is_active, last_login_at, failed_login_attempts,
  locked_until, created_at, updated_at), `AccountDeletionRequest` (user_id FK,
  status, reason, requested_at, scheduled_for), `OAuthAccount` (user_id FK, provider,
  provider_account_id unique, provider_username, created_at), `OAuthLoginFlow`
  (flow_id unique str, provider, state, redirect_uri, code_challenge?, expires_at,
  consumed), `DeployApiKey` (see part 07).
- `models/workspace.py`: `Workspace` (slug unique, name, description, owner_id FK,
  tier enum: free/pro/team/enterprise, default_project_folder_id?, created_at),
  `WorkspaceTierConfig` (workspace_id FK, tier, max_projects, max_members,
  max_storage_bytes, features JSON, updated_at), `CustomRole` (workspace_id FK, name,
  slug, permissions JSON, created_at), `WorkspaceMember` (workspace_id+user_id unique,
  role enum owner/admin/member, custom_role_id FK nullable, joined_at),
  `WorkspaceInvite` (workspace_id FK, token unique, role, email nullable, created_by,
  expires_at, used_at), `Subscription` (workspace_id FK, plan, status, provider,
  external_id, current_period_end, created_at) — stub-level is fine (part 03 refines).
- `models/team.py`: `Team` (workspace_id FK, slug, name, description, created_at),
  `TeamMember` (team_id FK, user_id FK, role), `TeamProjectPermission` (team_id FK,
  project_id FK, permission str).
- `models/project.py`: `Project` (workspace_id FK, folder_id nullable, slug unique
  per workspace, name, description, type, status, cover_image_key?, created_by,
  created_at, updated_at, deleted_at nullable), `ProjectFolder` (workspace_id FK,
  parent_id nullable, slug, name, deleted_at), `ProjectCollaborator` (project_id+user_id,
  role, permission), `FolderPermission` (folder_id, principal_type/principal_id,
  permission), `ProjectVersion` (project_id FK, version_number, name, description,
  split_config JSON {train,val,test ratios}, augmentations JSON, preprocessing JSON,
  dataset_snapshot JSON, created_by, created_at) — full semantics in part 04.
- `models/dataset.py`: `Dataset` (project_id FK, name, description, status enum
  draft/uploading/completed/archived, image_count, annotation_format, created_by,
  created_at, updated_at), `DatasetImage` (dataset_id FK, filename, storage_key,
  content_type, split enum train/val/test/unassigned, is_empty bool, width, height,
  sha256, created_at), `AnnotationTask` (dataset_id FK, image_id FK, status,
  annotation_json (label-studio-like dict), labeler_id nullable, updated_at — NO
  created_at column, by design).
- `models/resource_file.py`: `ResourceFile` (owner_kind/owner_id, name, storage_key,
  storage_backend default "local", content_type, size_bytes, sha256, created_by, created_at).
- `models/data_source.py`: `WorkspaceDataSource` (workspace_id FK, kind, name, config_encrypted JSON, enabled, created_at).
- `models/ml.py`: `ModelFile` (project_id nullable, name, filename, storage_key,
  family, task_type, size_bytes, sha256, source, created_by, created_at),
  `CodeArtsBinding` (project_id FK, repo_id, repo_url, token_encrypted, bound_by, created_at),
  `TrainingJob` (full spec in part 05; define the table here: id str UUID PK, workspace_id,
  project_id, dataset_id, task_spec/config_json, status, provider, runner_id, metrics_json,
  logs_text?, error, started_at, finished_at, created_at, updated_at).
- `models/compute.py`: `BillingAccount`, `BillingLedger`, `ComputeSession`, `PrepaidPack`,
  `Invoice` (fields refined in part 06; create tables now).
- `models/deployment.py`: `DeploymentService` (id str UUID PK, workspace_id, project_id,
  name, model_id FK, status, config_json, api_key_prefix?, created_by, created_at),
  `DeploymentApiKey` (service_id FK, key_prefix, key_hash, name, scopes, expires_at,
  revoked_at, created_at).
- `models/marketplace.py`: `MarketplaceAsset` (slug, name, description, kind
  model/dataset/workflow, owner_id, status draft/published, payload_json, download_count,
  created_at), `MarketplaceSave`, `CommunityThread`, `CommunityReply`.
- `models/agent.py`: `AgentSession` (id str, workspace_id, user_id, title, created_at),
  `AgentActionProposal` (id str, session_id, action, params_json, status pending/approved/
  rejected/executed/failed, summary, scope_hash, result_json, created_at, executed_at),
  `ExecutorRegistration` (device_id, name, status, last_seen_at) — table exists, router stays unmounted.
- `models/copilot.py`: `CopilotSession`, `CopilotMessage` (role, content, created_at),
  `CopilotPendingAction` (session_id, action, params, status, created_at) — legacy part 09.
- `models/vela.py`: `AgentToken` (token_prefix, token_hash, name, scopes JSON,
  workspace_id, created_by, expires_at, revoked_at, last_used_at), `AgentTurnTrace`
  (session_id, turn_id, tool, input_summary, output_summary, latency_ms, created_at),
  `AgentAuditEvent` (actor, action, target_type/id, outcome, detail_json, created_at).
- `models/system.py`: `SystemLog` (level, event, message, request_id, method, path,
  user_id nullable, created_at), `UserPreference` (user_id, key, value_json, updated_at).
- `models/cloud_credential.py`: `UserCloudCredential` (user_id FK, provider, ak_encrypted,
  sk_encrypted, bucket, region, updated_at).
- `models/_base.py`: `Base` (DeclarativeBase), `TimestampMixin`.

`db_models.py` = facade importing ALL of the above (plus `LLMProvider`, `WorkspaceTier`
enums) so `from app.db_models import X` works everywhere. Import `app.db_models` in
`main.py` before create_all so all tables register on `Base.metadata`.

## 4. config.py — `Settings(BaseSettings)`

Implement every setting group listed in `00-global-conventions.md` §4 with the exact
names and defaults. Additional requirements:
- `database_url` default points at `backend/data/wave.db` (function `_default_sqlite_url()`).
- `cors_origins` default `["*"]` for dev; list parsing from comma-separated env.
- `credential_encryption_key`: used to encrypt cloud credentials at rest (Fernet-style
  from base64 key; derive deterministic key if unset in dev — do NOT log it).
- `job_agent_secret`: shared secret for the training agent claim endpoint.
- Cache via `lru_cache` `get_settings()`; support `Settings(_env_file=...)` for tests.

## 5. database.py + db_migrate.py + logging.py + middleware.py + storage_local.py

- `database.py`: `engine = create_engine(settings.database_url, pool_* settings, connect_args check_same_thread=False for sqlite)`,
  `SessionLocal = sessionmaker(...)`, `Base`, `get_db()` generator dependency.
- `db_migrate.py`: one `ensure_*_schema(engine)` per domain. Each inspects existing
  tables via `inspect(engine)` and executes idempotent `ALTER TABLE ... ADD COLUMN`
  / `CREATE TABLE IF NOT EXISTS` for columns/tables older DBs lack. Never drop data.
- `logging.py`: structlog processors (timestamps, level, event, json or console renderer),
  `init_logging(settings)` (file handler w/ rotation `log_file_max_bytes`,
  `log_db_enabled` → `configure_db_logging(SessionLocal, SystemLog)` writing
  ERROR/WARNING rows via a background thread-safe handler `get_db_log_handler()`,
  with `.stop()`), `get_logger(name)`, `set_request_context(...)` /
  `clear_request_context()` using contextvars.
- `middleware.py`:
  - `RateLimiter` — in-memory sliding window (deque of timestamps) per key,
    `acquire(key) -> bool`, `reset_after(key) -> float`.
  - `RateLimitMiddleware(BaseHTTPMiddleware)` — buckets: auth (login/register/test-login,
    10/min), api writes+reads per path (120/min per client+path), api global (1200/min),
    inference (600/min per API key), strict for DELETE/stop (10/min). Keys combine
    client IP (or user id when authed) + normalized path. 429 with
    `{"ok": false, "error": "rate_limited", "retry_after": seconds}`. In-memory only —
    document that multi-worker needs Redis.
  - `LocalOnlyPolicyMiddleware` — GZip + enforce `wave_local_only` semantics
    (reject external network access patterns; used by the client edition).
- `storage_local.py`: `ensure_data_dirs()` creates `backend/data/{files,logs,datasets,...}`;
  `save_bytes/delete/read_path` helpers under `backend/data/files/`; paths derived from
  entity ids (never user input directly).
- `spa_static.py`: `SPAStaticFiles(StaticFiles)` subclass returning `index.html` for
  unknown non-file routes (SPA fallback).
- `slug_utils.py`: `slugify(text)` (lowercase, ascii fold, `-` separators, unique suffix helper).

## 6. main.py — the application shell

- `warnings.filterwarnings("ignore", category=DeprecationWarning, message=".*allowed_objects.*", module="langchain_core.load")` (langgraph <0.4 compat).
- `init_logging(get_settings())` at import time.
- Production safety checks at import time (see 00 §4): raise `RuntimeError` with clear
  Chinese+English message when `wave_production` and (default JWT secret) or
  (cors `["*"]`) or (sqlite URL).
- **lifespan:**
  1. If `vela_enabled`: `create_wave_mcp_runtime()` from `app.vela.mcp_server`,
     assign `mcp_runtime_proxy.target`, `disabled=False`, enter the session manager
     lifespan (part 09 provides the symbol; guard import so foundation works without
     vela — use a try/except or a lazy import).
  2. `ensure_data_dirs()`; `_create_base_tables(engine)` (raw `CREATE TABLE IF NOT EXISTS`
     per table, see 00 §3); then ALL `ensure_*_schema(engine)` calls in order.
  3. Shared test user bootstrap: `ensure_shared_test_user(db, settings)` +
     `import_shared_test_user_obs_credentials(...)` (part 02 provides; guard import).
  4. DB log retention cleanup (delete `SystemLog` older than `log_db_retention_days`).
  5. `start_sync_worker(interval_seconds)` if `not wave_local_only and wave_job_sync_embedded`
     (part 05/06 provides; guard import).
  6. `start_training_agent()` (part 05; guard import).
  7. `yield`; finally: `stop_training_agent()`, `stop_sync_worker()`,
     `get_db_log_handler().stop()`, MCP lifespan exit.
- Middlewares (order matters): CORS (settings origins, allow_credentials=True) →
  `RateLimitMiddleware` → `LocalOnlyPolicyMiddleware` → upload-size-limit http middleware
  (Content-Length check → 413 `{"ok": false, "error": "...", "max_size_mb": N}`; chunked
  bodies tracked via wrapped `request._receive`, raising internal `_UploadTooLarge`) →
  request-log http middleware (request_id uuid4 hex16, timing, X-Request-ID header,
  skip `_NOISY_PATHS = {"/api/jobs"}` on success).
- Exception handlers: `RequestValidationError` → 422 envelope with `details`; the three
  tier errors (402/403/409 envelopes from 00 §2); catch-all `Exception` → 500 envelope
  (log via `logger.exception("unhandled_exception", ...)`).
- `_register_routes(router)`: import routers from `app.routers` and include with exact
  prefixes (router modules are built by parts 02–09; create empty router modules with
  `router = APIRouter()` now so the shell imports cleanly):
  - `/auth` (auth), `/storage` (user_storage), `/datasets` (datasets + datasets_bulk +
    datasets_analytics), `/models` (models), bare `/detect` (detect),
    `/train` (train), `/jobs` (jobs), `/model` (editor), `/media` (media),
    `/agent` (copilot + agent_tokens), `/copilot` (copilot, deprecated=True),
    `/compute` (compute), bare `/task-specs` (task_specs), bare `/pipelines` (pipelines),
    `/preferences` (preferences), `/resource-files` (resource_files),
    `/workspaces` (workspaces + trash), `/activity` (activity), `/logs` (logs),
    `/marketplace` (marketplace), `/workflows` (workflows_api + workflow_runs),
    `/workspaces/{workspace_slug}/projects` (projects + versions),
    `/workspaces/{workspace_slug}/teams` (teams), `/workspaces/{workspace_slug}/roles`
    (custom_roles), `/deploy` (deploy).
  - `api = APIRouter(prefix="/api")` + `api_v1 = APIRouter(prefix="/api/v1")`, both
    `_register_routes(...)`, both included.
- `GET /health` (no prefix): DB check (hard, 503), OBS check (soft, only when
  `obs_configured()`), `graceful.all_dependency_statuses()` summary (soft).
- SPA static: if `backend/static/dist` exists, `app.mount("/", SPAStaticFiles(...))`
  AFTER API routes (mount order matters; FastAPI matches mounts in order).
- `asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)` module-level export.
- `app.mount("/api/v1/mcp", mcp_runtime_proxy, name="wave-mcp")` (part 09 symbol; guard import).

## 7. realtime.py

`sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins="*")` (CORS is
enforced at HTTP layer). Implement helpers + events from 00 §6 exactly. Client
`connect` validates Bearer JWT from `auth.token` (`_resolve_auth`), rejects with
`False` on failure; on success `await sio.enter_room(sid, user_room(user_id))`.
`job_subscribe` checks `_job_owned_by(db, job_id, user_id)` before joining `job:{id}`.

## 8. Alembic

`backend/alembic/` with `env.py` wired to `app.database` (URL from settings, offline
mode for sqlite), `alembic.ini`. Include migrations matching the schema evolution
story (one version per domain addition is fine, e.g. the names in 00 §3's list of
ensure_* functions map to the migration subjects). Tests in `test_db_migrate.py` /
`test_vela_migration.py` must pass: `saved_workflows` is NOT created by any migration
(only `create_all`/ensure) — if you add a migration touching it, update the test's
simulated legacy schema accordingly.

## 9. Acceptance criteria

1. `cd backend && PYTHONPATH="backend" PYTHONNOUSERSITE=1 python -m uvicorn app.main:app --port 5000` starts; `/health` returns 200 with `checks.database == "ok"`; `/api/v1/health` 404s (no prefix), `GET /api/v1/datasets` returns the auth-gated envelope (401 without token) once part 02 lands — with empty routers now it 200s.
2. `GET /health` on a fresh DB creates every table listed in §3 (check via sqlite3/sqlalchemy inspect).
3. Startup runs twice (two uvicorn workers or two sequential boots) without errors — idempotent bootstrap.
4. `pytest tests/test_health.py tests/test_database.py tests/test_config.py tests/test_middleware.py tests/test_storage_local.py tests/test_spa_static.py tests/test_db_migrate.py tests/test_slug_utils.py -q` green.
5. Rate limiter: >120 requests/min on `/api/v1/projects` from one IP → 429; login bucket 10/min; DELETE hits strict bucket.
6. Socket.IO connect with valid JWT lands in `user:{id}` room; `job:subscribe` only for owned jobs.
7. No plaintext secrets in any log output at INFO level.
8. `.env.example` documents every new setting you added (keep it in sync with config.py).

## 10. Non-goals / keep-out

- No business logic in routers (parts 02–09 own those modules — here they are empty shells with correct prefixes).
- No simulation labeling logic (parts 05/06 own that).
- Do NOT implement Redis; keep the in-memory limiter and document the production caveat.
- Do NOT mount the Executor router (`app/agent/executor` stays dormant).

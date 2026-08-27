# Prompt 00 — Global Conventions & Repo Contract (read this FIRST)

> **Role:** You are rebuilding part of the **WAVE-cloud** monorepo — a web console for a
> computer-vision platform: React 19 SPA + FastAPI backend, SQL persistence, local/OBS
> storage, and real execution chains for dataset labeling, training (local agent,
> AutoDL, ModelArts), ONNX serving, workflows, and an AI Agent/MCP control plane.
> Another agent may have already built other parts. This file defines the **global
> contract** every part must obey so all parts integrate without drift.
>
> **Mission for THIS file:** internalize these conventions; then read your part's
> prompt (`NN-*.md`) and build it to this spec. Do not deviate from these conventions
> to "simplify" — they are the integration surface.

## 1. Repository layout (monorepo root)

```
backend/            FastAPI app (app/ package), alembic/, tests/
frontend/           React 19 + Vite SPA (src/)
tools/              standalone training runners (wave_train.py, wave_classify.py, ...)
plugins/wave-agent  Agent skills + Codex/Claude/MCP plugin manifests
deploy/             production Dockerfile, nginx, systemd, cloudflared, huawei-cloud, appgallery
docker/             trainer.Dockerfile
k8s/                k8s manifests
scripts/            docker-dev, ci-local, ci-integration, backup-db, etc.
docs/               architecture/backend/frontend/agent/progress docs (Chinese)
demo_cases/         demo case definitions + readiness report
packaging/          wave-client (sibling edition packaging)
.github/workflows/  ci.yml
.env.example        full environment contract (~149 vars)
requirements.txt    pinned backend deps (root level)
pyproject.toml      pytest config (pythonpath=["backend"], testpaths=["backend/tests"])
```

## 2. API conventions

- All business routers are registered through one `_register_routes(router)` helper and
  mounted at BOTH `/api` (backward compat) and `/api/v1` (recommended).
- Success envelope: `{"ok": true, ...data}`.
- Error envelope: `{"ok": false, "error": "<snake_case_code>", ...}`.
- Status codes: `401` authn, `403` permission/feature (`code: "FEATURE_NOT_ENABLED"`),
  `402` tier (`code: "TIER_REQUIRED"`, `data: {required, current, upgrade_url}`),
  `409` downgrade blocked (`code: "TIER_DOWNGRADE_BLOCKED"`, `data: {blockers}`),
  `413` upload too large, `422` `validation_error` with `details`, `500` `internal_server_error`.
- Auth: `Authorization: Bearer <JWT>` (HS256). Server-side resource scoping only.
- `/health` (no prefix): returns `{ok, edition, local_only, checks:{database, obs, external_dependencies}}`;
  503 when a hard dependency fails.

## 3. Database conventions

- SQLAlchemy 2.0 ORM; all models declared in `backend/app/models/` and re-exported via
  the `backend/app/db_models.py` facade (`from app.db_models import X` is the canonical import).
- Dev default: SQLite file; prod: MySQL (pymysql) or PostgreSQL (psycopg3).
- Startup: `_create_base_tables(engine)` runs raw `CREATE TABLE IF NOT EXISTS` for every
  `Base.metadata` table (atomic under SQLite, avoids multi-worker TOCTOU), followed by
  `ensure_*_schema(engine)` compat functions in `db_migrate.py` that add columns/tables
  for older databases (e.g. `ensure_workspace_schema`, `ensure_training_jobs_schema`,
  `ensure_saved_workflows_schema`, `ensure_project_versions_schema`,
  `ensure_datasets_schema`, `ensure_dataset_images_schema`, `ensure_annotation_tasks_schema`,
  `ensure_resource_files_schema`, `ensure_billing_schema`, `ensure_vela_schema`,
  `ensure_tier_schema`, `ensure_system_logs_schema`, `ensure_deploy_api_keys_schema`,
  `ensure_user_lockout_schema`, `ensure_user_preferences_schema`, `ensure_marketplace_schema`,
  `ensure_project_collaborators_schema`, `ensure_project_preview_schema`,
  `ensure_project_trash_schema`).
- Formal schema migrations: Alembic in `backend/alembic/` (see existing versions; heads
  are fake-looking hashes like `0a1b2c3d4e5f`, `c0ffee123456`).
- Known schema quirks (do NOT "fix"): `annotation_tasks` has `updated_at` but NO
  `created_at`; `dataset_images` has `split` and `is_empty`; `resource_files` requires
  `storage_backend="local"`; `saved_workflows` is only created by `create_all`/ensure,
  never by an alembic migration.

## 4. Configuration conventions

- `backend/app/config.py` defines `class Settings(BaseSettings)` reading `.env`.
- Key groups (exact names matter — other parts import them):
  - core: `wave_edition` ("cloud"|"client"), `wave_local_only`, `database_url`, `jwt_secret`,
    `jwt_expire_minutes`, `cors_origins`, `max_upload_size_mb/bytes`
  - security: `rate_limit_enabled`, `rate_limit_auth_per_minute=10`,
    `rate_limit_api_per_minute=120`, `rate_limit_api_global_per_minute=1200`,
    `rate_limit_inference_per_minute=600`, `rate_limit_strict_per_minute=10`,
    `password_min_length=8`, `password_require_digit`, `password_max_failed_attempts=5`,
    `password_lockout_minutes=15`, `auth_test_login_enabled`, `auth_test_username`
  - storage: `hw_ak`, `hw_sk`, `hw_region`, `obs_bucket`, `obs_enabled`, `obs_url`
  - oauth/oidc: `oidc_*`, `github_client_id/secret/redirect_uri`, `wechat_app_id/secret/redirect_uri`,
    `wechat_mobile_*`, `huawei_consumer_*`, `oauth_web_callback_uri`, `oauth_app_callback_uri`,
    `oauth_flow_expire_minutes=10`, `oauth_grant_expire_seconds=90`
  - huawei cloud: `huawei_project_id` (alias `modelarts_project_id`), `modelarts_endpoint`,
    `huawei_modelarts_workspace_id`, `huawei_modelarts_pool_id`, `modelarts_flavor_id`,
    `modelarts_flavor_map`, `huawei_obs_data_bucket`, `huawei_obs_artifact_bucket`,
    `huawei_billing_enabled`, `huawei_bss_endpoint`, `huawei_swr_image`, `modelarts_engine_id`,
    `huawei_obs_code_uri`, `modelarts_boot_file`, `swr_endpoint`, `swr_namespace`,
    `functiongraph_endpoint`, `functiongraph_urn`, `codearts_base_url`, `codearts_token`
  - compute: `wave_compute_provider_mode` ("simulation" default), `compute_mock_grant_enabled`,
    `autodl_api_base`, `autodl_token`, `autodl_enable_real_create`, `autodl_smoke_training`,
    `autodl_project_training_enabled`, `autodl_auto_power_off_after_training`,
    `autodl_ssh_wait_seconds=300`, `autodl_lifecycle_wait_seconds=300`,
    `autodl_training_timeout_seconds=1800`, `autodl_max_dataset_images=100`,
    `autodl_max_dataset_bytes=256MB`, `autodl_default_data_centers`, `autodl_image_uuid`,
    `aliyun_*` (PAI/OSS), `wave_job_sync_embedded`, `wave_job_sync_interval_seconds=30`
  - training agent: `wave_training_agent_enabled`, `wave_training_python`,
    `wave_training_agent_runner_id`, `job_agent_secret`
  - vela/agent: `vela_enabled`, `vela_llm_provider`, `vela_deepseek_*`, `vela_pangu_*`,
    `vela_openai_compatible_*`
  - misc: `log_level`, `log_dir`, `log_file_enabled`, `log_db_enabled`, `log_db_retention_days`,
    `shared_test_username/password/display_name`, `credential_encryption_key`,
    `account_immediate_delete_enabled`, `database_pool_*`
- `WAVE_PRODUCTION=true` → hard startup failures for default JWT secret, wildcard CORS, SQLite.
- `.env.example` is the contract; keep every setting documented there.

## 5. Logging & observability

- structlog-based structured logging via `app/logging.py`: `init_logging(settings)`,
  `get_logger("app.<module>")`, per-request context (`request_id`, method, path) set by
  the request-log middleware (`set_request_context` / `clear_request_context`).
- Every log call uses keyword events: `logger.info("event_name", key=value)`.
- Optional DB persistence of ERROR/WARNING into `SystemLog` (`log_db_enabled`) with
  retention cleanup at startup (`log_db_retention_days`).
- The polling endpoint `/api/jobs` is excluded from access logs (`_NOISY_PATHS`).

## 6. Realtime conventions

- `app/realtime.py` owns the `socketio.AsyncServer` (`sio`); `main.py` merges:
  `asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)`; run with
  `uvicorn app.main:asgi_app` (NOT `app.main:app` — that's HTTP-only).
- Room helpers: `user_room(user_id)`, `job_room(job_id)`, `workspace_room(workspace_id)`,
  `team_room(team_id)`.
- Emit helpers (used by services): `emit_job_metrics(job_id, owner_id, payload)`,
  `emit_job_log(job_id, owner_id, line)`, `emit_copilot_event(owner_id, payload)`,
  `emit_activity_updated(owner_id, item)`, `emit_agent_proposal(user_id, data)`,
  `emit_agent_message(user_id, data)`, `emit_project_version_changed(...)`,
  `emit_team_activity(...)`.
- Client events: `connect` (auth via JWT in `auth.token`; joins `user:{id}` room),
  `disconnect`, `job:subscribe`/`job:unsubscribe` (joins/leaves `job:{job_id}`),
  legacy executor events (`executor:register`, `executor:heartbeat`, `executor:command:result`).

## 7. Storage conventions

- Local files live under `backend/data/files/...` (`app/storage_local.py`:
  `ensure_data_dirs()`, save/delete/read helpers; dataset images under
  `datasets/{dataset_id}/`).
- OBS (`app/services/obs.py`): `obs_configured()`, `obs_bucket_name()`, presign/upload
  helpers; used when `obs_enabled` and credentials present, else transparent fallback to local.
- Media files are NEVER served by raw path — `routers/media.py` issues short-lived
  media tokens (`/api/media/...?tk=...`).
- Dataset images are uploaded one at a time (multipart) via
  `POST /api/v1/datasets/{id}/images`; bulk import (5k+ images) is done with direct DB
  writes + file copies (see part 04 prompt).

## 8. Honesty rules (non-negotiable)

1. Simulated/mock/dry-run results must be labeled (`"source": "simulation"`,
   `"provider": "dry_run"`, UI badge). Never silently substitute default datasets,
   fake cloud responses, or placeholder metrics for real ones.
2. No cloud credentials in browser payloads, chat messages, logs, or raw DB columns.
3. Executor (arbitrary command execution POC) must remain UNMOUNTED: no router, no
   skills, no MCP tools. Do not re-enable it.
4. Page params → TaskSpec → runner CLI → artifact metadata must carry identical
   parameter semantics; no silent remapping.
5. When in doubt between "make it real" and "make it look real": build the honest stub.

## 9. Testing conventions

- Backend: `backend/tests/` (pytest, ~120 files covering every router/service). Run:
  `cd backend && pytest tests/ -v`. CI uses `pytest -n auto --dist worksteal`.
  Tests monkeypatch `Settings` (fields must exist on the pydantic model or tests fail
  with AttributeError — always add new settings to config.py).
- Frontend: Vitest + jsdom + Testing Library in `frontend/tests/`; plus
  `npm run build` (tsc -b) and `npm run lint` (eslint).
- CI triggers on `pull_request`/`push` to `dev` and `main` only.
- Pre-commit config at `.pre-commit-config.yaml` (ruff/flake8-style + frontend checks).

## 10. Pitfalls that cost real time (from field experience)

- `PYTHONPATH="backend:$PYTHONPATH"` leaks the host venv — ALWAYS
  `PYTHONPATH="backend" PYTHONNOUSERSITE=1`.
- `.venv/bin/python` is a symlink to uv's Python; never `.resolve()` it when spawning
  subprocesses (training agent spawns runners with the symlink path).
- Redirect training subprocess stdout to a FILE, never PIPE (PyTorch `\r` progress bars
  and DataLoader workers deadlock `communicate()`).
- In-process HTTP loopback (`urllib` → `http://127.0.0.1:5000`) returns 502 from within
  uvicorn threads — local Training Agent uses direct DB access instead.
- `.containerignore` excludes `tools/` and `scripts/`; the Dockerfile must re-include
  `tools/wave_train.py`, `tools/modelarts_yolo_train.py`, `tools/aliyun_yolo_train.py`
  with `!` exceptions AFTER the exclusion line.
- Mid-rebase state: if a module is missing (e.g. `services/huawei_cce.py`), create a
  minimal stub rather than implementing the whole feature.

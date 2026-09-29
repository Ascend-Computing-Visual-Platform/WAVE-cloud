# WAVE-cloud — How This Repository Was Built From Scratch

> **Purpose of this document:** the complete engineering chronicle of WAVE-cloud —
> why it exists, how every layer was designed and constructed, the decisions and
> failures that shaped it, and a step-by-step playbook to rebuild it from zero.
> This is the "making-of" companion to the reconstruction prompts in
> internal rebuild kit `repo-rebuild-prompts/` (not published in this repo), which
> contains the part-by-part contracts. Status truth lives in
> [project-progress.md](project-progress.md); architecture in
> [architecture-overview.md](architecture-overview.md).

---

## 1. Executive summary

WAVE-cloud is a **web console monorepo for a computer-vision (CV) platform** built
around one idea: a team of CV engineers (and later, an AI agent) should be able to go
from **raw images → labeled dataset → trained model → deployed ONNX service** entirely
through a browser, on their own GPU box or on Chinese cloud providers (AutoDL,
Huawei ModelArts), without leaving the platform.

It is a **React 19 SPA + FastAPI backend** monorepo with SQL persistence
(SQLite dev / MySQL·PostgreSQL prod), local-file or Huawei OBS storage, Socket.IO
realtime, a workflow canvas, a 7-step training wizard, a WAVE Agent with MCP, and
dual deployment editions (cloud + local client). ~1,040 commits on `dev` produced:

- **309 backend Python files** (28 routers, ~45 services, 18 model modules, 2 worker
  tasks, 2 agent runtimes, 17 alembic migrations, ~120 test files)
- **641 frontend TS/TSX files** (~40 API client modules, ~25 pages, ~70 shared UI
  components, 2 XYFlow canvases, ~40 test files)
- **23 tool scripts** (training runners + Ascend device POC), **6 agent skills**,
  **~149 environment variables**, **k8s + Docker + nginx + systemd** deployment stack.

The build followed ten construction phases (mirrored 1:1 by the rebuild prompts),
with a non-negotiable engineering rule learned across all of them:

> **Never present a simulated path as real.** Every mock, stub, dry-run, or
> placeholder must be labeled. This rule is what makes the platform trustworthy
> enough to later attach real cloud money to.

---

## 2. Product vision and scope decisions

### 2.1 What we set out to build

| Capability | Final verdict |
|---|---|
| Multi-user accounts, workspaces, teams, roles, plan tiers | ✅ built |
| Project + folder hierarchy with image upload/annotation/versions/analytics | ✅ built |
| Training via local GPU agent and cloud providers (AutoDL, ModelArts, PAI) | 🟡 AutoDL + ModelArts real; PAI adapter only |
| Workflow canvas with real step handlers | 🟡 real handlers for core steps; rest labeled |
| ONNX model serving with API keys | ✅ single-machine CPU loop |
| AI Agent with natural-language skill execution + MCP | ✅ control plane; LLM connectivity environment-dependent |
| Marketplace + community | ✅ MVP |
| Payments/billing | ❌ schema + labeled stubs only |
| Arbitrary device executor (shell/python/docker) | ❌ deliberately never mounted |

### 2.2 Scope decisions that shaped everything

1. **Monorepo, not microservices.** One backend process, one SPA, shared
   `requirements.txt`. Rationale: a small team iterating fast; the cost (single
   deployable, in-process background workers) is documented as a production P0.
2. **SQLite for dev, MySQL/PostgreSQL for prod.** The startup bootstrap must work on
   a laptop with zero configuration; production mode hard-refuses SQLite.
3. **Dual API prefix from day one.** Every router mounts at `/api/*` (compat) and
   `/api/v1/*` (recommended) so the HarmonyOS app and future clients have a stable
   versioned surface while old clients keep working.
4. **Honest simulation everywhere.** Cloud money, fake training, and placeholder
   metrics are the fastest way to lose trust; the platform labels `source:
   simulation|poc|placeholder` on every questionable result instead.
5. **Upstream-first workflow.** The repo tracks an upstream `dev`; before writing any
   new runner/importer, `git fetch upstream dev && git merge upstream/dev` — features
   often arrive upstream first (e.g. classification training landed via PR #129).
6. **The Executor stays dead.** An early POC could run arbitrary shell/python/docker
   on devices. It is a security liability (no device identity, no whitelist, no
   sandbox) and is therefore **never mounted** in `main.py`, has no router, no skills,
   no MCP tools — and this is enforced in tests.

---

## 3. Technology selection (with rationale)

| Layer | Choice | Why |
|---|---|---|
| Backend framework | FastAPI 0.115 + uvicorn | Async-first, OpenAPI for free, pydantic validation that doubles as the TaskSpec contract |
| Realtime | python-socketio 5.11 merged ASGI | Job metrics/logs + agent proposal cards need push; merged ASGI avoids a second server |
| ORM | SQLAlchemy 2.0 + Alembic | Declarative models + startup `CREATE TABLE IF NOT EXISTS` bootstrap + formal migrations |
| Auth | python-jose HS256 JWT + passlib/bcrypt | Stateless, simple; lockout + rate limits compensate for no refresh-token machinery |
| Config | pydantic-settings | `.env` contract with typed groups; tests monkeypatch `Settings` |
| Logging | structlog | Structured events (`logger.info("event", key=value)`) + DB persistence of ERROR/WARNING |
| Training runner | Ultralytics YOLO + torch | The de-facto CV training stack; `tools/wave_train.py` wraps it with an honest CLI contract |
| ONNX serving | onnxruntime (CPU EP) | Single-machine inference closed loop; GPU/Ascend explicitly out of scope |
| Agent | langgraph (<0.4, legacy copilot) + custom vela runtime | The new agent is deliberately lightweight: skill registry + fixed tool gateway + LLM client, no heavy framework |
| MCP | official `mcp` SDK (Streamable HTTP) | Codex/Claude/HarmonyOS clients speak standard MCP to the same 16 tools |
| Frontend | React 19 + TS + Vite + Tailwind 4 + M3 tokens | Fast builds, typed API clients, Material Design 3 look without a heavy component library |
| Canvases | @xyflow/react 12 | Workflow editor + training pipeline canvas |
| Charts | @antv/g2plot | Dataset analytics (class distribution, splits) |
| Cloud SDKs | esdk-obs-python, paramiko, alibabacloud-pai-dlc, oss2 | OBS storage, SSH training orchestration, PAI adapter |
| Deploy | Docker multi-stage + gunicorn/uvicorn + k8s + nginx | 4 workers, `--preload`, TLS template, Podman-compatible `.containerignore` |

Version pinning is exact in `requirements.txt` (e.g. `fastapi==0.115.6`,
`langgraph>=0.3.34,<0.4` — the upper bound exists because langgraph 0.4 breaks the
copilot's `langchain_core.load` call; a `DeprecationWarning` filter silences the
noise).

---

## 4. Repository scaffolding (the skeleton everything hangs on)

Built in the foundation phase, this skeleton never changed shape afterward:

```
backend/            FastAPI app: app/{config,database,db_models,db_migrate,logging,
                    middleware,realtime,main,spa_static,storage_local}.py,
                    app/models/ (18 modules), app/routers/ (28), app/services/ (~45),
                    app/tasks/ (2 workers), app/vela/ (agent), app/copilot/ (legacy),
                    alembic/, tests/ (~120 files)
frontend/           React SPA: src/{App.tsx, api/, pages/, components/, stores/,
                    lib/, hooks/, types/, styles/, i18n/}, tests/
tools/              wave_train.py, wave_classify.py, wave_track.py, modelarts_*,
                    aliyun_*, atlas_* (Ascend POC)
plugins/wave-agent  skills/ (6), .mcp.json, .claude-plugin/, .codex-plugin/, validate_plugin.py
deploy/             Dockerfile, nginx/, systemd/, cloudflared/, huawei-cloud/, appgallery/
docker/             trainer.Dockerfile
k8s/                namespace/configmap/deployment/service/pvc/secret/kustomization
scripts/            docker-dev.*, ci-local.*, ci-integration.*, backup-db.sh, ...
docs/               25+ engineering docs (Chinese, status-truthed)
demo_cases/         case definitions + readiness reports
.env.example        ~149-variable environment contract
```

Key skeleton decisions:

- **`_register_routes(router)`**: one function includes all 28 routers with exact
  prefixes; called twice with `/api` and `/api/v1`. New routers = one line.
- **Startup bootstrap is idempotent and multi-worker-safe**: `_create_base_tables()`
  emits raw `CREATE TABLE IF NOT EXISTS` per table (SQLite-atomic, avoids the
  `create_all` TOCTOU race between gunicorn workers), followed by ~20
  `ensure_*_schema(engine)` compat functions in `db_migrate.py` that `ALTER TABLE`
  old databases forward. Formal schema changes go through Alembic.
- **The environment contract is a file**: `.env.example` documents every setting —
  anyone can boot the platform with `cp .env.example .env`.
- **`asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)`**: Socket.IO and HTTP
  share one port; the uvicorn target is `app.main:asgi_app` (not `app.main:app`).

---

## 5. Phase-by-phase construction story

Each phase below corresponds to one core part of the rebuild prompts. For each:
goal → what was built → key decisions → integration → verification.

### Phase 0 — Foundation & app shell (prompt 01)

**Goal:** a bootable FastAPI app with database, models, middleware, logging,
realtime, and the route shell — before any business logic.

**What was built:**
- `config.py` — `Settings(BaseSettings)` with the full environment contract:
  core/JWT/DB, rate limits, password policy, OAuth/OIDC, Huawei cloud, AutoDL,
  Aliyun, compute mode, training agent, vela LLM, logging, storage.
- `models/` — the complete ORM inventory up front (User, Workspace, Project,
  Dataset, TrainingJob, DeploymentService, MarketplaceAsset, AgentSession, …),
  re-exported through the `db_models.py` facade so every module imports from one place.
- `database.py`, `db_migrate.py`, `logging.py` (structlog + SystemLog persistence),
  `middleware.py` (in-memory sliding-window rate limiter with per-path buckets:
  auth 10/min, API 120/min per client+path, global 1200/min, inference 600/min per
  key, strict 10/min for DELETE/stop; `LocalOnlyPolicyMiddleware` for the client
  edition), `storage_local.py`, `spa_static.py`, `slug_utils.py`.
- `realtime.py` — rooms (`user:{id}`, `job:{id}`, `workspace:{id}`, `team:{id}`) and
  emit helpers (`job:metrics`, `job:log`, `copilot:event`, `activity:updated`,
  `agent:proposal`, `agent:message`, `project:version-changed`).
- `main.py` — production guards (refuses default JWT secret / wildcard CORS /
  SQLite under `WAVE_PRODUCTION=true`), lifespan (MCP runtime, table bootstrap,
  shared test user, log retention, sync worker + training agent start/stop), 413
  upload-limit middleware (Content-Length + chunked-body accounting), request
  logging with request IDs, tier-error exception handlers (402/403/409 envelopes),
  `/health`, SPA static mount, dual-prefix registration.
- Alembic scaffolding + the first migration set.

**Key decisions:** models-first (domains were designed as tables before code);
raw-DDL bootstrap for worker safety; polling endpoint `/api/jobs` excluded from
access logs.

**Verification:** boot on empty DB creates all tables; double boot is idempotent;
rate limiter returns 429 past thresholds; health check reflects DB state.

### Phase 1 — Identity (prompt 02)

**Goal:** accounts + sessions + social login, because every other phase needs
`get_current_user`.

**What was built:**
- `auth_utils.py` (bcrypt hashing, HS256 JWT) and `dependencies.py`
  (`get_current_user`, optional-user variant).
- `routers/auth.py` — register (slug-safe username, password ≥8 with digit),
  login with **lockout** (5 failed attempts → 15-minute lock, 423 response),
  test-login (CI), `/me`, account deletion (graceful request → scheduled purge;
  immediate mode for dev), provider list.
- OAuth: GitHub, WeChat (web + native QR + mobile), Huawei consumer, Huawei IAM
  demo, generic OIDC (PKCE + JWKS verification) — all behind the
  `services/oauth_flow.py` state machine: browser flow → short-lived grant →
  HarmonyOS app consumes grant → JWT. Replay-safe (grants single-use, hashed).
- `services/shared_test_user.py` + `user_cloud_credentials.py` — fixed test account
  and encrypted OBS credentials (Fernet, `credential_encryption_key`), bootstrapped
  in lifespan.
- Preferences + per-user storage quota.

**Key decisions:** stateless JWT (no refresh tokens); the app login reuses the
browser session via grants instead of embedding secrets in the app.

### Phase 2 — Tenancy & governance (prompt 03)

**Goal:** workspaces, teams, roles, tiers, trash, audit — the permission model every
later phase calls.

**What was built:**
- `permission_resolver.py` — the single source of truth: `resolve_project_permission`
  = max(workspace role, project collaborator role, custom role, team permissions);
  `perm_at_least(view < edit < train < deploy < admin)`.
- `workspace_tier.py` + `tier_errors.py` — tier configs (free/pro/team/enterprise)
  with feature flags; 402 `TIER_REQUIRED`, 403 `FEATURE_NOT_ENABLED`,
  409 `TIER_DOWNGRADE_BLOCKED` envelopes wired into `main.py` exception handlers.
- Workspace CRUD, members, invites (token, 7-day expiry, join link), usage,
  audit logs (SystemLog rows), data sources (encrypted config).
- Teams + team-project permissions; custom roles with a permission vocabulary.
- Trash (soft-delete via `deleted_at`, restore, purge) and activity feed
  (with realtime push).
- Billing schema (Subscription, PrepaidPack, Invoice, ledger) — **honest stubs**
  labeled `source: simulation`; mock/dev grants gated by settings.

**Key decisions:** cross-tenant lookups return 404 (never leak existence); tier
downgrades compute real blockers (project counts, member counts, in-use features).

### Phase 3 — Data core: projects, datasets, annotations, versions (prompt 04)

**Goal:** the primary data loop — upload → label → version → export.

**What was built:**
- Projects + folders (slug per parent, soft delete) + collaborators; project
  preview payload.
- Datasets: single-image multipart upload (sha256 dedupe, size cap, content-type
  validation), paged browse with annotation overlays, bulk ops (tags/metadata/
  split/empty/delete), analytics (class distribution, split balance), COCO export.
- Annotations: label-studio-like JSON, **both box formats** (`x1/y1/x2/y2` corners
  and `x/y/w/h` top-left+size) normalized to corners; saving auto-completes the
  dataset when fully labeled (training depends on `status == "completed"`).
- Versions: immutable snapshots with 70/15/15 stratified splits, augmentation and
  preprocessing **recipes** (applied at materialization, not stored as copies),
  rebalance UI support, export from snapshot.
- Media tokens (HMAC, short-lived) for all file serving; resource files; OBS
  presign with local fallback.
- Model DSL editor: linear `nn.Sequential` only — anything else is rejected, never
  "compiled".
- `/detect` preview endpoint (ONNX inference for annotation assist).

**Key decisions:** files are immutable by storage_key (versions reference, never
copy); bulk import (5k+ images) is a documented direct-DB path because the API
upload is single-image by design.

### Phase 4 — Training control plane (prompt 05)

**Goal:** one parameter contract (TaskSpec) that flows unmodified from the browser
through jobs, agents, and runners.

**What was built:**
- `schemas/task_spec.py` — the contract: TaskType (classify/detect/track/segment),
  dataset format, model family, MODEL_CATALOG (11 models with task support),
  task defaults, train/compression/compute/export configs, and strict validators
  (model aliases, checkpoint filename regex, `ascend_om` → auto-prepend onnx,
  Ascend quantize whitelist). **No hardcoded Windows paths** (a historical bug).
- `routers/jobs.py` — the full lifecycle: create (validates TaskSpec) →
  `agent/claim` (atomic `queued→running`, agent-secret auth) → heartbeat →
  metrics/logs (bounded tail) → finish (idempotent, DB-authoritative) → stop/cancel
  (strict bucket) → checkpoints/result/refresh/migrate.
- `tasks/training_agent_worker.py` — the local Training Agent: polls queued jobs,
  **claims via direct DB**, materializes the version snapshot to a YOLO dataset,
  spawns `tools/wave_train.py` with stdout redirected to a file, parses the JSON
  metrics lines, finishes the job DB-first with Socket.IO as best-effort.
- `tasks/job_sync_worker.py` — cloud provider status polling with snapshots.
- `tools/wave_train.py` — the runner: YOLO `data.yaml` repair, optional
  materialization/fraction, runtime info JSON lines, metrics JSON line, export
  (onnx/torchscript real; tensorrt/ascend_om honestly skipped), compression
  strategies honestly skipped, `artifact_manifest.json` (sha256 per file).
- `tools/wave_classify.py` — ImageFolder classification (resnet50/alexnet,
  70/15/15 stratified, imgsz 224, AdamW), same conventions.
- Task templates, pipeline preview/dry-run/jobs (the "page params → CLI" truth),
  artifact integrity verification (bounded sha256).

**Key decisions & failures (see §6 for the full war stories):** direct DB instead
of HTTP loopback; file-based subprocess output instead of PIPE; venv symlink passed
without `.resolve()`; TaskSpec is stored as `config_json` (one column, no
per-param columns) so contract changes don't need migrations.

### Phase 5 — Cloud compute providers (prompt 06)

**Goal:** real cloud training on AutoDL and Huawei ModelArts, with a registry that
keeps everything else honest.

**What was built:**
- `compute_providers/` — base protocol (`readiness/quote/submit/status/logs/stop/
  artifacts`), registry, AutoDL client (api.autodl.com: wallet, instances, images,
  power/release, SSH info), ModelArts provider, Aliyun PAI adapter, dry-run
  provider, live preflight, remote SSH exec (paramiko).
- `autodl_project_training.py` — dataset materialization with size caps
  (100 images / 256 MB), SSH upload, training command, auto power-off.
- `modelarts_project_training.py` — OBS code/data/artifact buckets, job
  create/status/log/stop, artifact download + manifest verification.
- `huawei_cloud.py` + `huawei_signed_http.py` — SigV4-style signing of Huawei REST.
- `obs.py` — bucket client with presign + local fallback; `huawei_cce.py` — an
  honest readiness stub; `codearts.py` — repo binding.
- `compute_market.py` — SKU catalog (labeled `local_catalog` reference prices),
  `quote_compute`, `estimate_runtime_plan` from a TaskSpec.
- `billing.py` — ledger, dev/mock grants; `graceful.py` — dependency health for
  `/health`.
- `routers/compute.py` — SKUs, wallets, AutoDL instance lifecycle, sessions
  (submit → status → artifacts → release), SSH check, quote.
- Cloud runner tools (`modelarts_yolo_train.py`, `aliyun_yolo_train.py`).

**Key decisions:** `wave_compute_provider_mode=simulation` is the default — real
creation requires explicit flags; PAI is **labeled `verified: false`** everywhere
(no real account acceptance); reference prices are never presented as provider
quotes; cloud keys never reach the browser.

### Phase 6 — Model serving & marketplace (prompt 07)

**Goal:** trained models become loadable, deployable, inferable services — and
shareable via a marketplace.

**What was built:**
- `routers/models.py` — upload/list/delete/download/validate for `.pt`/`.onnx`.
- `services/model_deployment.py` — ONNX validation (input/output shapes, class
  names), CPU inference pipeline (letterbox → normalize → NMS → box restore),
  session cache, per-key inference rate limiting.
- `routers/deploy.py` — persistent services (create/stop/start/restart/rotate-key/
  delete), one-time API keys (plaintext once, sha256 stored), test-inference,
  public inference by API key, cloud/STS helper endpoints (never AK/SK),
  ModelArts/SWR/FunctionGraph surfaces (labeled).
- `routers/marketplace.py` — assets (publish/save/import), community threads +
  replies (markdown, no HTML storage).

**Key decisions:** single-machine CPU serving only — the public dict declares
`capabilities: ["cpu_onnx"]`; model reload failure → 503 + `degraded` status, never
fake results.

### Phase 7 — Workflow engine (prompt 08)

**Goal:** a canvas-editable, validated, runnable workflow system with an assistant
that drafts workflows from conversation.

**What was built:**
- `SavedWorkflow` model (draft/published, versioned, soft-delete, workspace-scoped).
- `services/workflow_engine.py` — `register_step_handler` registry with ~20
  handlers: dataset_import, video_stream, api_datasource, bbox/polygon/semseg/
  keypoint annotation, auto_annotation (ONNX assist), training_config (TaskSpec +
  CLI + background docker run), data_augmentation, hyperparameter_tuning,
  training_monitor, model_export, api_deploy, edge_deploy (placeholder),
  performance_optimize, conditional_branch, loop, parallel. **Every StepResult
  carries `source: real|simulation|poc|placeholder`** — a handler that can't
  execute fails loudly instead of pretending.
- `routers/workflows_api.py` + `workflow_runs.py` — CRUD, chat, publish, validate,
  run/run-step, run history.
- `services/workflow_assistant.py` — clarifying questions → validated editable
  draft; deterministic fallback without an LLM.
- `pipeline_config.py` + templates — linear `nn.Sequential` DSL validation shared
  with the editor; pipeline preview = the exact training CLI.

**Key decisions:** workflows are a control plane with honest handlers, not a
compiler for arbitrary DAGs; run/step is debuggable; one active run per workflow.

### Phase 8 — WAVE Agent & MCP (prompt 09)

**Goal:** one product agent (WAVE) that users talk to in natural language, with
skills, fixed tools, approvals, and MCP for external clients.

**What was built:**
- `vela/` — `skills.py` (SkillRegistry parsing SKILL.md frontmatter + required
  sections), `policy.py` (tiers 0–3; tier 3 actions never exposed), `llm.py`
  (DeepSeek / Pangu / OpenAI-compatible, server-side model allow-list),
  `redaction.py` (recursive), `runtime.py` (conversation router: `$skill-name` →
  high-confidence LLM selection → general chat; deterministic fallback),
  `mcp_server.py` (Streamable HTTP MCP over the same gateway).
- `services/agent_gateway.py` — **exactly 16 fixed tools**, grouped as:
  projects (`projects_list`, `projects_get`, `project_overview`, `workflow_create`),
  data (`datasets_list`, `datasets_get`, `dataset_audit`, `versions_list`),
  training (`training_prepare`, `training_status`, `training_logs`),
  model/deploy (`models_list`, `models_get`, `deployment_prepare`,
  `deployment_status`), approvals (`proposals_get`). Read-only tools marked via
  MCP annotations; write tools produce **Tier-2 proposals**; execution is web-human
  approved and **idempotent** (re-approval returns the saved result).
- PATs (`agent_tokens.py`) — plaintext once; hash+prefix stored; scopes
  (`agent:read|write`, `training:read|create`, `deployment:read|create`; create
  requires `agent:write`).
- Agent API (`/agent/sessions*`, SSE streaming, `/agent/llm/test` real connectivity
  probe, `/agent/status`).
- `plugins/wave-agent/` — six skills with references + Codex/Claude plugin
  manifests + `validate_plugin.py` (frontmatter, sections, mirror byte-equality
  with `backend/app/plugins/wave-agent/skills`).
- Legacy LangGraph copilot kept mounted at `/copilot` (deprecated compat).

**Key decisions:** no shell/Python/Docker/executor tools — ever; no secrets tools;
list outputs bounded + redacted; training/deployment require human approval;
the Executor POC stays dormant and test-enforced.

### Phase 9 — Frontend SPA (prompt 10)

**Goal:** a polished, responsive, zh-CN SPA that exposes every backend capability
with honest state labels.

**What was built:**
- Shell: `AppLayout` (desktop rail + mobile drawer), `PrivateRoute`, theme
  (dark/light/system via inline pre-paint script), M3 design tokens in
  `styles/tokens.css`, ~70 `components/ui/*` Radix wrappers, sonner toasts,
  ErrorBoundary, ConnectionBadge.
- `api/` — 30 typed client modules; axios interceptors (401 → login with return
  path, 402 → tier-upgrade notification); SSE + Socket.IO wiring.
- Pages: Home; Projects (list/folders/create; project tabs upload/annotate/dataset/
  versions/train/analytics); TrainStudio 7-step wizard (任务类型 → 数据集 →
  模型与训练 → 压缩 → 算力配置 → 导出格式 → 预览与提交) with live job cards and
  logs; Workflows (list, canvas editor with block catalog + JSON inspector +
  run panel with source badges + assistant chat, training canvas); Models; Deploy
  (overview/batch/dedicated/edge panels); Marketplace; Universe; Agent/Copilot chat
  (streaming, proposal approval cards, activity timeline, token management);
  Workspace Settings (14 tabs).
- Annotation board with rectangle tools, batch/team assignment, XML template
  editor with inline copilot.

**Key decisions:** every panel that can be simulated shows a badge; route truth is
`App.tsx` (stale page files are not features); mobile-first responsive shell.

### Phase 10 — Deploy, CI & ops (prompt 11)

**Goal:** one command from checkout to running stack, plus production hardening.

**What was built:**
- Multi-stage `deploy/Dockerfile` (node:22-alpine build → python:3.12-slim runtime,
  npmmirror/tuna/aliyun mirrors, gunicorn 4× UvicornWorker, `--preload`,
  `backend/static/dist` SPA mount), `backend/Dockerfile` (dev), `docker/trainer.Dockerfile`.
- Compose dev/prod, k8s manifests (namespace/configmap/deployment/service/pvc/
  secret/kustomization), nginx TLS template with Socket.IO upgrade headers,
  systemd units (api + job-sync **separate** — P0: no workers in api pods),
  cloudflared tunnel template.
- Scripts: docker-dev, ci-local, ci-integration, backup-db, local-GPU-train.
- GitHub Actions (PR/push to dev+main): backend pytest `-n auto --dist worksteal`,
  frontend test/build/lint, plugin validator. Pre-commit hooks.
- Ops docs: development-and-ci, deploy-network, configuration, production-readiness,
  CCE/SWR guide, Huawei web deployment.

---

## 6. Engineering war stories (the failures that shaped the code)

These are real incidents from the build. Each one produced a code pattern that the
rebuild prompts encode as a hard rule.

### 6.1 The 502 loopback deadlock → Training Agent goes direct-to-DB

**Symptom:** the built-in Training Agent (running in a uvicorn thread) called
`http://127.0.0.1:5000` via `urllib.request.urlopen` and consistently got **HTTP 502
empty-body** responses. Neither `httpx`, multiple uvicorn workers, nor running the
agent as a separate process fixed it.

**Root cause:** in-process ASGI loopback from within uvicorn's own thread pool is
not reliably serviced; the request never reaches the app.

**Fix (adopted):** the agent stopped using HTTP for state changes entirely:
- `_claim_job()` queries `TrainingJob` directly (HTTP first for remote-agent
  compat, DB fallback);
- `_finish_job()` is **DB-first, HTTP best-effort** — the DB update is guaranteed,
  HTTP is only for Socket.IO notifications;
- the `_api_post` method survives as documented dead code so nobody re-introduces
  the bug.

**Lesson encoded:** *"jobs must never be stuck at `running` because of a networking
failure"* — state transitions are local DB writes.

### 6.2 The PIPE deadlock → subprocess stdout goes to a file

**Symptom:** streaming training output with `for line in proc.stdout` hung
forever. PyTorch's `\r` progress bars and orphaned DataLoader workers held the pipe
buffers open even after the main process exited. `proc.communicate()` completed
more epochs (10–22) but still deadlocked. Only the **file-based approach** completed
all 60 epochs of Demo 1.

**Fix:** `stdout=open(log_path, "w")`, `proc.wait(timeout=7200)`,
`os.killpg(os.getpgid(proc.pid), SIGTERM)` to reap DataLoader workers, then parse
the log file after exit.

**Lesson encoded:** *never PIPE a training subprocess; always redirect to a file.*

### 6.3 The venv symlink trap

`backend/.venv/bin/python` is a symlink to the uv-managed Python.
`Path(".venv/bin/python").resolve()` resolves through the symlink to the system
Python **which lacks project dependencies** — training died with
`ModuleNotFoundError` deep inside the run. The agent now passes the venv path
**without** resolving it.

### 6.4 The PYTHONPATH leak

`PYTHONPATH="backend:$PYTHONPATH"` expands the Hermes/host-injected venv into the
training subprocess environment. Every dev command uses
`PYTHONPATH="backend" PYTHONNOUSERSITE=1` (no variable expansion), and the agent
strips `PYTHONPATH*` from the spawned runner's env.

### 6.5 `.containerignore` silently eats `tools/`

Podman's build-context ignore file excluded `tools/`, which broke
`COPY tools/wave_train.py` in the Dockerfile. The fix is a comment-documented
pattern: `!` exceptions must come **after** the exclusion they override
(`tools/` → `!tools/wave_train.py`, `!tools/modelarts_yolo_train.py`,
`!tools/aliyun_yolo_train.py`).

### 6.6 The schema quirks that are actually contract

- `annotation_tasks` has `updated_at` but **no** `created_at` — direct-SQL bulk
  importers must know this.
- `saved_workflows` is only created by `create_all`/`ensure_*` — **never** by an
  Alembic migration; the vela migration test simulates a legacy schema and breaks
  if a migration touches the table. When adding such a migration, update the test's
  `_create_pre_vela_schema` and the hardcoded head hash.
- `dataset_images` has `split` and `is_empty`; `resource_files` requires
  `storage_backend="local"` — all captured in the rebuild prompts so the next
  builder doesn't "fix" them into new bugs.

### 6.7 Honest-simulation discipline (the hard boundaries)

- **PAI:** adapter exists; no real account acceptance → every response carries
  `verified: false`.
- **Compression (distill/prune/quantize):** skipped with explicit reasons in local
  runners; the TrainStudio UI shows "local runner: skipped" flags.
- **Ascend OM / TensorRT exports:** skipped with reasons (need target runtime).
- **Edge deploy / hyperparameter sweep:** `source: placeholder` until real.
- **Executor:** unmounted, test-enforced.
- **Payments:** schema + labeled simulation only.
These boundaries are not TODOs — they are the product's trust model.

### 6.8 Upstream-first and PR hygiene

- Always `git fetch upstream dev && git merge upstream/dev` before writing new
  runners/importers — e.g. classification training arrived upstream via PR #129
  after the local team had started building it.
- When resolving a stale PR's conflicts, rebase/merge only that PR's branch —
  old PRs can silently revert features newer PRs merged (happened; the fix was
  checking `git log upstream/dev` for what landed since the PR branched).
- CI only triggers on PR/push to `dev` and `main` — feature branches get no checks;
  retarget to `dev`.
- Local full-suite runs can show 6 `test_oauth_login_flow.py` failures that CI
  doesn't have (pass in isolation; local transitive dependency drift via uv) —
  trust CI's `pytest -n auto --dist worksteal`.

### 6.9 Mid-rebase survival

The repo is frequently mid-rebase with missing modules. The pattern: check
`.git/REBASE_HEAD`, create minimal stubs for missing imports (e.g.
`services/huawei_cce.py` returning `{"ready": False, ...}`), add missing Settings
fields (e.g. `huawei_project_id`) rather than letting tests fail with
`AttributeError`, and never implement whole features just to unblock a rebase.

---

## 7. Verification & acceptance evidence (how we know it works)

| Claim | Evidence |
|---|---|
| Dataset loop | Demo 1 (RF spectrum): upload → annotation → 60-epoch training → artifacts; 621/621 backend tests at that point |
| Local training | Training Agent claims queued job → runs `wave_train.py` → metrics/logs/finish (file-based subprocess pattern) |
| AutoDL real | 4090 + YOLO11n one-epoch run: instance create, logs/status, artifacts, release |
| ModelArts real | Real training jobs: create/status/log/stop, OBS artifacts, BSS balance |
| ONNX serving | Persistent service + one-time key + real CPU inference with NMS |
| Agent | 6 skills, 16 tools, PAT, MCP, Tier-2 proposals, web approval, idempotent execution (test_wave_agent_e2e) |
| Ascend 310 | Eight model/algorithm device POCs (tools/atlas_*) |
| Frontend | Vitest suite + tsc build + eslint in CI; route truth in `App.tsx` |
| CI | Backend `pytest -n auto --dist worksteal`, frontend test/build/lint, plugin validator on every PR→dev |

**Status vocabulary** (from `docs/README.md`): 已实现 (implemented: user entry +
real execution chain + evidence) / 部分实现 (partially implemented: control plane
or partial paths, simulation or acceptance gaps) / 未闭环 (not closed: design or
placeholder only). This vocabulary is enforced in docs — no optimistic wording.

---

## 8. The rebuild playbook (using the internal `repo-rebuild-prompts/`)

To rebuild this repository from scratch with minimal divergence:

1. **Read** `repo-rebuild-prompts/00-global-conventions.md` (internal kit) first — it is the
   contract every part obeys (API envelopes, DB quirks, config groups, logging,
   realtime, storage, honesty rules, pitfalls).
2. **Build in order**, one prompt per agent/session:
   01 foundation → 02 auth → 03 workspaces → 04 data core → 05 training →
   06 providers → 07 serving → 08 workflows → 09 agent/MCP → 10 frontend →
   11 deploy/CI.
3. Each prompt declares **needs-from / exports-to** — build the interface stubs
   (empty routers, guard imports) when the dependency part isn't built yet, exactly
   as the original did during mid-rebase states.
4. **Verify per part** with the acceptance criteria at the end of each prompt
   (exact pytest files + behavioral checks), then run the full gate:
   - `cd backend && PYTHONPATH="backend" PYTHONNOUSERSITE=1 pytest tests/ -v`
   - `cd frontend && npm ci && npm run test && npm run build && npm run lint:ci`
   - `python plugins/wave-agent/scripts/validate_plugin.py`
5. **Honesty gate:** grep for unlabeled simulation — every `simulation|placeholder|
   dry_run` must carry a source label; `verified: false` on PAI; executor unmounted.
6. **Deploy gate:** `docker build -f deploy/Dockerfile -t acvp-cloud:latest .` →
   `/health` 200 → SPA served → Socket.IO handshake; production guards active.

## 9. Current status & roadmap (where the build stands)

Implemented: auth/tenancy/data loop/training control plane/local agent/AutoDL/
ModelArts/ONNX serving/workflow core/agent+MCP/frontend/deploy.

**Production blockers (P0)** — the honest to-do:
1. Rate limiting is in-process memory → needs Redis for multi-worker/multi-instance.
2. Lifespan background workers duplicate across gunicorn workers → split services
   or distributed locks (systemd units already separate them).
3. No unified reliable job queue (idempotency, cancel, timeout, retry, recovery,
   compensation, artifact verification) for cloud+local training.
4. TaskSpec → runner parameter mapping has multiple layers → end-to-end assertions.
5. Executor stays off until device identity/signature/sandbox/quota/audit are done.
6. PAI needs real acceptance (create/status/log/stop/OSS artifacts/teardown).
7. Production config depends on humans setting it correctly → enforce
   `WAVE_PRODUCTION=true`, TLS, non-SQLite, secrets, migration rollback drills.

P1: observability (metrics/traces/alerts/backup encryption/DR drills), payments +
cost reconciliation, simulation/real boundary UX hardening.

Next steps per the team's own plan: shared rate limiting → independent task workers →
reliable queue → TaskSpec single mapping → real PAI acceptance → replace simulated
workflow handlers → production TLS/DB/monitoring/DR → agent+payments acceptance on
real environments.

## 10. Appendix

### 10.1 Key commit/PR milestones (git history, `dev`)

- PR #83 — removed Vision Events (route truth = `App.tsx`)
- PR #92 — unified surface/card design language
- PR #110 — frontend optimization, FA icons, nav animation, UI unification
- PR #112 → reverted by #116 — Huawei CCE/OBS acceptance attempt (revert preserved AppGallery work)
- #119/#120 — backend B reliability: cloud integration hardening, shared default OBS credentials
- Demo 1 — 13 bugs fixed, full 60-epoch training, 621/621 tests
- #124/#125 — Cloudflare Tunnel demo guide + rate-limit-aware batch upload
- #127/#128 — privacy consent gate + legal dialogs; demo rebase
- #129 — platform-owned ImageFolder classification training (`wave_classify.py`)
- #130 — UI consistency, design token dedup, CreateProjectModal
- #131 — WAVE agent workflow + branding
- #132 — backend API wrappers + bug fixes
- #133 — TrainStudio wizard conversion + training canvas migration
- #134/#135 — five cross-disciplinary demos through the platform; Huawei training hardening
- #136/#137/#138 — frontend optimization; test-setup fixes; vela migration test hardening
- Recent — workspace data-source CRUD, agent context Sheet, API contract alignment
  (workflow/dataset/job scoping), privacy gate

### 10.2 File map highlights

- Entry points: `backend/app/main.py` (HTTP+Socket.IO), `frontend/src/App.tsx` (routes)
- Contracts: `backend/app/schemas/task_spec.py`, `backend/app/config.py`,
  `.env.example`, `frontend/src/types/*`
- The agent: `backend/app/vela/*`, `backend/app/services/agent_gateway.py`,
  `plugins/wave-agent/`
- The training loop: `backend/app/tasks/training_agent_worker.py`,
  `tools/wave_train.py`, `backend/app/routers/jobs.py`
- Evidence docs: `docs/project-progress.md`, `docs/architecture-overview.md`,
  `docs/agent.md`, `docs/demo1-platform-fixes.md`
- Rebuild kit: `repo-rebuild-prompts/` (this playbook's 12 prompt files)

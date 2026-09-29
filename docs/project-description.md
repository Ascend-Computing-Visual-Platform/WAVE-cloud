# WAVE-cloud — Project Description

> **One line:** WAVE-cloud is the web console monorepo of the WAVE computer-vision
> platform — a React 19 SPA + FastAPI backend that takes a CV project from raw
> images to a deployed ONNX model through a browser, with local-GPU and Chinese
> cloud training (AutoDL / Huawei ModelArts), a workflow canvas, and an
> AI Agent / MCP control plane.
>
> **Status truth:** [project-progress.md](project-progress.md) · **Architecture:**
> [architecture-overview.md](architecture-overview.md) · **How it was built:**
> [built-from-scratch.md](built-from-scratch.md) · **Rebuild prompts:**
> 内部重建套件 `repo-rebuild-prompts/`（未随本仓库发布）

---

## 1. What is it?

WAVE-cloud is a **multi-user, multi-tenant web platform** for computer-vision
engineering teams. Users log in, create workspaces and projects, upload images,
annotate them (rectangles/polygons), build immutable dataset versions with
train/val/test splits and augmentation recipes, launch training jobs on their own
GPU machine or on cloud providers, watch metrics live, export/validate ONNX models,
deploy them as API-key-protected inference services, and orchestrate the whole loop
as editable workflows — or simply ask the built-in **WAVE Agent** in natural
language to do parts of it (with human approval for anything that costs money).

It is the "cloud" edition of a two-edition product line:

| Edition | Repo | Scope |
|---|---|---|
| WAVE-cloud | this repo | Multi-user control plane, cloud providers, public Agent/MCP, server deployment |
| WAVE-client | separate (packaging/ here) | Local private run: fixed local storage/compute, loopback access |
| WAVE-app | separate HarmonyOS repo | Native mobile client talking to `/api/v1/*` |

## 2. Feature summary

**User-facing capabilities:**

- Accounts: register/login (JWT), GitHub / WeChat / Huawei / OIDC login, account
  deletion requests, test accounts.
- Workspaces: plan tiers (free/pro/team/enterprise) with feature gating, members,
  invites, teams, custom roles, audit logs, trash, activity feed, data sources,
  usage counters, subscription stubs.
- Projects & data: folder hierarchy, image upload (with dedupe + rate-limit-aware
  batch), annotation board (rectangle-first, batch/team assignment, XML templates),
  dataset browse with overlays, bulk tag/split/empty/delete, analytics charts,
  COCO export, immutable versions with stratified splits + augment/preprocess
  recipes.
- Training: TrainStudio 7-step wizard (task type → dataset → model → compression →
  compute → export → review), TaskSpec as the single parameter contract, live job
  cards (Socket.IO metrics/logs), local Training Agent, AutoDL + ModelArts real
  training, PAI adapter (unverified, labeled), compute market quotes, billing
  ledger (dev/mock grants).
- Serving: model library, ONNX validation, persistent deployment services with
  one-time API keys, real CPU inference (NMS), rate limits, cloud helper surfaces.
- Workflows: canvas editor (XYFlow), block catalog with real + labeled-simulation
  handlers, run/run-step debugging, chat assistant that drafts workflows.
- Agent: WAVE Agent chat (6 skills, 16 fixed tools), PATs, MCP server (Codex /
  Claude / mobile clients), Tier-2 proposals with web human approval.
- Marketplace & community: publish/import assets (models, datasets, workflows),
  threads + replies.
- Settings: 14 workspace-setting tabs (account, members, teams, roles, trash,
  plan, usage, audit logs, API keys, datasources, logs, storage, …).

**Honest capability matrix** (implemented / partial / not closed):

| Area | Status | Boundary |
|---|---|---|
| Auth, workspaces, teams, roles, trash | ✅ implemented | — |
| Projects, datasets, annotations, versions, COCO | ✅ implemented | scale + lineage out of scope |
| Local Training Agent | 🟡 partial | no reliable queue / cancel-recovery / isolation |
| AutoDL | ✅ real loop | production retries/billing reconciliation pending |
| Huawei ModelArts | ✅ real loop | cross-region/DR/exact billing pending |
| Aliyun PAI | 🟡 adapter only | **never end-to-end verified; labeled `verified: false`** |
| ONNX serving | ✅ single-machine loop | no HA/GPU/Ascend serving |
| Workflows | 🟡 partial | core handlers real; rest explicitly labeled |
| WAVE Agent + MCP | 🟡 partial | real LLM connectivity depends on environment |
| Payments / billing | ❌ stubs | schema + labeled simulation only |
| Executor (device shell) | ❌ off | never mounted — security POC only |
| Ascend 310 | 🟡 device POC | not in unified release lifecycle |

## 3. Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  React 19 SPA (frontend/)  — zh-CN, M3 tokens, 2 XYFlow canvases │
│  REST (/api + /api/v1) · SSE (agent) · Socket.IO (jobs/agent)    │
└───────────────────────────────┬─────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────┐
│  FastAPI + Socket.IO (backend/app/main.py → asgi_app)           │
│  middleware: CORS · rate-limit (in-memory) · local-only · 413   │
│  auth: JWT / PAT / OAuth / OIDC · permissions · tier gates      │
│  routers/ (28) → services/ (~45) → models/ (SQLAlchemy)         │
├───────────────────────────────┬─────────────────────────────────┤
│  tasks/                       │  vela/ (agent)                  │
│  • training_agent_worker      │  • runtime · skills · policy    │
│  • job_sync_worker            │  • llm · redaction · mcp_server │
│  tools/wave_train.py etc.     │  services/agent_gateway (16)    │
└───────────────┬───────────────┴────────────────┬────────────────┘
                │                                │
   SQLite/MySQL/PostgreSQL · local files / OBS   │
                │                                │
   Cloud: AutoDL · Huawei ModelArts/BSS/SWR · Aliyun PAI · CodeArts
   Devices: Ascend 310 (POC) · External clients: Codex/Claude via MCP
```

Data flows:

- **Data loop:** upload → dataset images → annotation tasks (label-studio JSON) →
  version snapshot (splits + recipes) → COCO export / training materialization.
- **Training loop:** TrainStudio → TaskSpec → `POST /jobs` (queued) → Training
  Agent claims (direct DB) → materialize YOLO dataset → `tools/wave_train.py`
  (file-based subprocess) → metrics/logs/finish (DB-first) → artifacts manifest
  (sha256) → ModelFile → deploy service → inference.
- **Cloud loop:** jobs with provider=autodl/modelarts → provider submit → sync
  worker polls status → artifacts verified → job finished.
- **Agent loop:** user message → vela runtime (skill or chat) → gateway tools →
  Tier-0/1 direct, Tier-2 proposal → web approval → idempotent execution → trace +
  audit.

## 4. Technology stack

| Layer | Stack |
|---|---|
| Backend | Python 3.11–3.13, FastAPI 0.115, uvicorn, SQLAlchemy 2.0, Alembic, pydantic-settings, python-jose (HS256), passlib/bcrypt, structlog, httpx, python-socketio 5.11 |
| AI runtime | ultralytics (YOLO) + torch (training runners), onnxruntime CPU (serving), langgraph <0.4 (legacy copilot), mcp SDK, langchain-openai |
| Cloud SDKs | esdk-obs-python, paramiko, alibabacloud-pai-dlc, oss2, SigV4-style signed HTTP |
| Frontend | React 19, TypeScript, Vite, React Router 7, Tailwind CSS 4 + Material Design 3 tokens, Radix UI, @xyflow/react 12, Zustand, axios, socket.io-client, i18next (zh-CN), CodeMirror, @antv/g2plot, framer-motion, sonner, react-markdown |
| Testing | pytest (~120 backend files, `-n auto --dist worksteal`), Vitest + Testing Library (frontend), pre-commit, plugin validator |
| Deploy | Docker multi-stage (gunicorn 4× UvicornWorker), docker compose, k8s manifests, nginx TLS, systemd, Cloudflare Tunnel, GitHub Actions |

## 5. Repository layout (annotated)

```
backend/                 FastAPI app
  app/main.py            app shell: lifespan, middleware, routes, /health, asgi_app
  app/config.py          Settings + .env contract
  app/db_models.py       ORM facade (single import point)
  app/models/            18 modules: user, workspace, team, project, dataset,
                         ml (TrainingJob/ModelFile), compute (billing), deployment,
                         marketplace, agent, copilot, vela (PAT/trace/audit), system…
  app/routers/           28 routers (auth, datasets*, projects, versions, jobs,
                         train, compute, deploy, models, workflows*, marketplace,
                         copilot/agent, workspaces*, teams, custom_roles, trash…)
  app/services/          ~45 domain services (storage, providers, workflow engine,
                         agent gateway, deployment, billing, permissions…)
  app/tasks/             training_agent_worker, job_sync_worker
  app/vela/              WAVE Agent: runtime, skills, policy, llm, redaction, mcp_server
  app/copilot/           legacy LangGraph copilot (deprecated compat)
  app/agent/             experimental agent package (executor dormant)
  alembic/               17 migrations
  tests/                 ~120 test files
frontend/                React SPA
  src/App.tsx            route truth
  src/api/               30 typed clients (axios + SSE + Socket.IO)
  src/pages/             Home, Projects (7 tabs), TrainStudio, Workflows (2 canvases),
                         Models, Deploy, Marketplace, Universe, Copilot/Agent,
                         WorkspaceSettings (14 tabs)
  src/components/        ui/ (70 Radix wrappers), shell/, agent/, copilot/, workflow/
  src/stores/            chat, connection, shellNav, trainCanvas, workflow
  src/lib/               authSession, theme, workflow helpers, template XML, proxy…
  src/styles/tokens.css  M3 design tokens
  tests/                 Vitest suite
tools/                   wave_train.py, wave_classify.py, wave_track.py,
                         modelarts_yolo_train.py, aliyun_yolo_train.py,
                         atlas_* (Ascend 310 POC), executor_client.py (unused POC)
plugins/wave-agent/      6 skills + .mcp.json + Codex/Claude manifests + validate_plugin.py
deploy/                  production Dockerfile, nginx/, systemd/, cloudflared/,
                         huawei-cloud/, appgallery/
docker/                  trainer.Dockerfile
k8s/                     namespace/configmap/deployment/service/pvc/secret/kustomization
scripts/                 docker-dev, ci-local, ci-integration, backup-db, run-local-gpu-train
docs/                    25+ engineering docs (Chinese; status-truthed)
demo_cases/              demo case definitions + readiness reports
repo-rebuild-prompts/    the from-scratch rebuild kit (internal, not published here)
.env.example             ~149-variable environment contract
requirements.txt         pinned backend dependencies
pyproject.toml           pytest config (pythonpath=backend)
```

## 6. Core subsystems (the 11 parts)

The part-by-part contracts live in the internal rebuild kit (not published in this
repo); short version:

1. **Foundation** — config, DB, models, middleware, logging, realtime, app shell,
   dual API prefix, health, migrations.
2. **Auth & identity** — JWT, lockout, OAuth/OIDC state machine, deletion, test user.
3. **Tenancy** — workspaces, tiers (402 gating), teams, custom roles, permission
   resolver, trash, activity, audit, billing stubs.
4. **Data core** — projects/folders, upload/storage/OBS, annotations (both box
   formats), bulk ops, analytics, versions (70/15/15 + recipes), COCO export,
   media tokens, DSL editor.
5. **Training control plane** — TaskSpec + catalog, jobs lifecycle, Training Agent
   (direct DB), runners, artifacts, sync worker, task templates/preview.
6. **Cloud providers** — registry + AutoDL/ModelArts real, PAI labeled-unverified,
   OBS, compute market/quote, ledger, SSH exec, graceful health.
7. **Serving & marketplace** — ONNX validate/infer (NMS), deployment services +
   keys, STS helpers, marketplace + community.
8. **Workflows** — engine with source-labeled handlers, assistant drafts, runs,
   linear DSL.
9. **Agent & MCP** — vela runtime, skill registry, 16-tool gateway, policy tiers +
   idempotent proposals, PATs, MCP server, plugins package, legacy copilot.
10. **Frontend** — full SPA (routes, pages, canvases, M3 design system, zh-CN i18n).
11. **Deploy/CI/ops** — images, compose, k8s, nginx/systemd/cloudflared, scripts,
    GitHub Actions, env contract, ops docs.

## 7. Data model summary (domain groups)

| Domain | Tables |
|---|---|
| Identity | User, OAuthAccount, OAuthLoginFlow, AccountDeletionRequest, UserPreference, UserCloudCredential |
| Tenancy | Workspace, WorkspaceTierConfig, WorkspaceMember, WorkspaceInvite, CustomRole, Subscription, WorkspaceDataSource, Team, TeamMember, TeamProjectPermission |
| Projects | Project, ProjectFolder, ProjectCollaborator, FolderPermission, ProjectVersion, CodeArtsBinding |
| Data | Dataset, DatasetImage, AnnotationTask, ResourceFile |
| Training | TrainingJob (config_json = TaskSpec), ModelFile |
| Compute | BillingAccount, BillingLedger, PrepaidPack, Invoice, ComputeSession |
| Serving | DeploymentService, DeploymentApiKey |
| Workflow | SavedWorkflow (+ run history rows) |
| Market | MarketplaceAsset, MarketplaceSave, CommunityThread, CommunityReply |
| Agent | AgentSession, AgentToken, AgentTurnTrace, AgentAuditEvent, AgentActionProposal, ExecutorRegistration (dormant) |
| Legacy | CopilotSession, CopilotMessage, CopilotPendingAction |
| System | SystemLog, DeployApiKey |

## 8. API & realtime surface

- All routers under `/api/*` and `/api/v1/*` (identical registration).
- Prefixes: `/auth`, `/storage`, `/datasets`(+bulk/analytics), `/models`,
  `/detect`, `/train`, `/jobs`, `/model` (DSL), `/media`, `/agent`+`/copilot`,
  `/compute`, `/task-specs`, `/pipelines`, `/preferences`, `/resource-files`,
  `/workspaces`(+trash), `/workspaces/{ws}/projects`(+versions),
  `/workspaces/{ws}/teams`, `/workspaces/{ws}/roles`, `/activity`, `/logs`,
  `/marketplace`, `/workflows`(+runs), `/deploy`.
- Special: `GET /health` (no prefix), `POST /api/v1/mcp` (Streamable HTTP MCP).
- Response envelope: `{ok, ...}` / `{ok: false, error, ...}`; tier errors
  402/403/409 with codes; validation 422; upload 413.
- Socket.IO events: `job:metrics`, `job:log`, `copilot:event`, `activity:updated`,
  `agent:proposal`, `agent:message`, `project:version-changed`, `team:activity`;
  rooms `user:{id}`, `job:{id}`, `workspace:{id}`, `team:{id}`.

## 9. Getting started

```bash
# Docker (fastest)
cp .env.example .env
docker compose up --build          # API on :5000; frontend dev on :5173 (host npm run dev)

# Local backend
pip install -r requirements.txt -r requirements-dev.txt
cd backend && PYTHONPATH="backend" PYTHONNOUSERSITE=1 \
  python -m uvicorn app.main:asgi_app --host 0.0.0.0 --port 5000

# Local frontend
cd frontend && npm ci && npm run dev     # http://127.0.0.1:5173

# Tests
cd backend && pytest tests/ -v           # CI: pytest -n auto --dist worksteal
cd frontend && npm run test && npm run build && npm run lint:ci
python plugins/wave-agent/scripts/validate_plugin.py
```

Health: `GET http://127.0.0.1:5000/health` → `{ok, edition, checks: {database, obs, ...}}`.

## 10. Testing & CI

- Backend: ~120 pytest files covering routers, services, agents, providers
  (mocked clouds), migrations; production-mode guards; mid-rebase stub tolerance.
- Frontend: Vitest (LoginFlow, PrivateRoute, Agent pages, annotation utils,
  workflow linters, split utils…), tsc build, eslint.
- CI (GitHub Actions, PR/push → dev/main): backend xdist, frontend
  test/build/lint, plugin validator. Pre-commit runs backend lint + frontend tests.
- Known quirk: 6 `test_oauth_login_flow.py` failures can appear locally but not in
  CI (dependency drift via uv) — CI is the truth.

## 11. Deployment

| Path | Artifact |
|---|---|
| Production image | `docker build -f deploy/Dockerfile -t acvp-cloud:latest .` → gunicorn 4× UvicornWorker on :5000 |
| Compose | `docker-compose.yml` (dev) / `deploy/docker-compose.prod.yml` (+nginx TLS) |
| k8s | `k8s/` kustomization (deployment probes on /health, PVC, secrets example) |
| systemd | `deploy/systemd/` — api + job-sync as SEPARATE units (P0: no workers in api pods) |
| Public access | `deploy/cloudflared/` tunnel template |
| Production guards | `WAVE_PRODUCTION=true` refuses default JWT secret, `*` CORS, SQLite |

## 12. Documentation map

| Doc | Covers |
|---|---|
| project-progress.md | current status + production blockers (single source of truth) |
| architecture-overview.md | components, data flows |
| backend.md / frontend.md | backend structure, routes; frontend routes, stack |
| agent.md | WAVE Agent, skills, MCP, approvals, security |
| built-from-scratch.md | **this repo's construction chronicle + rebuild playbook** |
| repo-rebuild-prompts/ | **part-by-part rebuild prompts with acceptance criteria** |
| train-studio.md, model-serving.md, cloud-compute-integration.md | feature deep dives |
| configuration.md, deploy-network.md, production-readiness.md | ops |
| ui.md, mobile-guide.md | design system, mobile |

## 13. Roadmap (production blockers)

P0: Redis rate limiting · standalone task workers · reliable job queue (idempotent,
cancel, retry, recovery) · TaskSpec single-mapping assertions · PAI real acceptance ·
enforced production configuration. P1: observability + DR drills · payments/cost
reconciliation · simulation/real boundary hardening. Details:
[project-progress.md](project-progress.md) §生产阻塞项.

---

*Maintained alongside the code: pages/APIs exist ≠ features; simulation ≠ real;
evidence > description.*

# WAVE-cloud — Repo Summary & Rebuild Prompts

This directory decomposes the WAVE-cloud monorepo into **core parts**. For each part there
is a standalone prompt (`NN-*.md`) written so that **another agent can rebuild that part
from scratch** and produce a result with minimal divergence from the original.

---

## 1. What the project is

**WAVE-cloud** is a web console (monorepo) for the WAVE computer-vision platform:
React 19 SPA (`frontend/`) + FastAPI backend (`backend/`), SQL persistence, local-file or
Huawei OBS storage, and real execution chains for dataset labeling, training, model
serving, workflows, cloud compute providers (AutoDL / ModelArts / PAI), and an AI
Agent/MCP control plane. A sibling repo `WAVE-app` (HarmonyOS client, not included) talks
to the same `/api/v1/*` surface.

Current completion per the project's own progress doc:
- **Real closed loops:** dataset upload → box annotation → versions → COCO export;
  TrainingJob → local Training Agent → `tools/wave_train.py`; AutoDL real training;
  Huawei ModelArts real training (create/status/log/stop/OBS artifacts/BSS balance);
  single-machine CPU ONNX serving with real inference; WAVE Agent with 6 skills, 16
  fixed tools, PATs, MCP, and human-approved Tier-2 proposals.
- **Not closed (must be built as honest stubs, labeled "simulation"):** Aliyun PAI
  (adapter exists, never end-to-end verified), payments/subscriptions/billing (schema +
  stubs only), generic deployment, Executor (dangerous legacy POC, router NOT mounted),
  reliable job queue, shared/Redis rate limiting.

**The single most important engineering rule in this repo: never present simulated
paths as real.** Every UI/API result that came from a mock, a stub, or a dry-run must be
explicitly labeled (e.g. `source: simulation`, `provider: dry_run`).

## 2. Core parts decomposition

| # | Core part | What it covers | Key paths |
|---|---|---|---|
| 01 | Backend foundation & app shell | Settings/config, DB engine, all ORM models, startup schema bootstrap, middleware (rate limit/local-only), structured logging, Socket.IO realtime, FastAPI app wiring, `/health`, SPA static, dual API prefix, Alembic | `backend/app/{config,database,db_models,db_migrate,middleware,logging,realtime,main,spa_static,storage_local}.py`, `backend/app/models/`, `backend/alembic/` |
| 02 | Auth & identity | Local register/login JWT, password policy + lockout, `/me`, account deletion, GitHub/WeChat/Huawei/OIDC OAuth flows, test-login, preferences, per-user storage | `routers/auth.py`, `routers/preferences.py`, `routers/user_storage.py`, `services/oauth_*.py`, `services/oidc.py`, `auth_utils.py`, `dependencies.py`, `models/user.py` |
| 03 | Workspaces, teams, roles, permissions, tiers | Workspace CRUD + members/invites/join, tier gating (402), usage, audit logs, teams + project permissions, custom roles, trash, activity feed, data sources, billing schema stubs | `routers/workspaces.py`, `routers/teams.py`, `routers/custom_roles.py`, `routers/trash.py`, `routers/activity.py`, `routers/logs.py`, `services/{permission_resolver,workspaces,workspace_tier,default_workspace,team_collaboration,tier_errors}.py`, `models/{workspace,team,compute,system}.py` |
| 04 | Projects, datasets, annotations, versions | Project + folders + collaborators, image upload/storage (local/OBS/presign), dataset browse, annotation tasks (label-studio JSON), bulk ops, analytics, versions (split/augment/preprocess), COCO export, media tokens, DSL model editor, detect endpoint | `routers/{projects,versions,datasets,datasets_bulk,datasets_analytics,media,resource_files,editor,detect}.py`, `services/{storage_local→app/storage_local,dataset_*,annotation_detection,augmentation*,preprocessing*,versions,resource_files}.py`, `models/{project,dataset,resource_file,data_source}.py` |
| 05 | Training control plane | TaskSpec schema + model catalog, task templates, pipelines preview/dry-run, TrainingJob lifecycle (claim/metrics/logs/finish), Training Agent worker, artifact manifests, job sync worker, local runners | `schemas/task_spec.py`, `routers/{jobs,train,task_specs,pipelines,compute(quote/sessions)}.py`, `services/{jobs,training_artifacts,artifact_integrity,imagefolder_dataset,local_only}.py`, `tasks/{training_agent_worker,job_sync_worker}.py`, `tools/{wave_train,wave_classify}.py` |
| 06 | Cloud compute providers | Provider registry + base contract, AutoDL (real), Huawei ModelArts (real), OBS, CCE stub, Aliyun PAI adapter, compute market SKUs/quote, billing ledger/mock grants, SSH remote exec, graceful degradation | `services/compute_providers/*`, `services/{autodl_project_training,modelarts_project_training,aliyun_project_training,huawei_cloud,huawei_signed_http,huawei_billing,obs,codearts,compute_market,billing,remote_exec,graceful}.py`, `routers/compute.py` |
| 07 | Model serving & marketplace | Model file upload/list, ONNX validation + CPU inference (NMS, class names), persistent deployment services + API keys, cloud/STS helpers, marketplace assets + community | `routers/{models,deploy,marketplace}.py`, `services/{model_deployment,deployment_application}.py`, `models/{ml,deployment,marketplace}.py` |
| 08 | Workflow engine | SavedWorkflow CRUD + chat assistant (draft generation), validate/run/run-step, step handler registry (real + explicitly-simulated handlers), linear `nn.Sequential` DSL, pipeline templates | `routers/{workflows_api,workflow_runs,pipelines}.py`, `services/{workflow_engine,workflow_assistant,pipeline_config}.py`, `services/pipeline_templates/`, `models/workflow.py` |
| 09 | WAVE Agent & MCP | Vela runtime (skill selection + LLM chat), SkillRegistry, tool gateway (16 fixed tools), policy tiers + proposals (idempotent), PATs, Streamable HTTP MCP server, LLM providers (DeepSeek/Pangu/OpenAI-compatible), redaction, legacy LangGraph copilot, plugins/wave-agent skills mirror | `app/vela/*`, `services/{agent_gateway,agent_tokens,copilot_session,copilot_tools}.py`, `routers/{copilot,agent_tokens}.py`, `app/agent/*` (experimental), `app/copilot/*` (legacy), `plugins/wave-agent/` |
| 10 | Frontend SPA | Full React app: shell/nav, Home, Projects (upload/annotate/dataset/versions/train/analytics), TrainStudio 7-step wizard, Workflows canvas + training canvas + block registry + chat, Models, Deploy, Marketplace, Universe, Copilot/Agent chat, Workspace settings, M3 design tokens, i18n zh-CN, Socket.IO/SSE | `frontend/src/**` (`App.tsx`, `api/`, `pages/`, `components/`, `stores/`, `lib/`, `types/`, `styles/tokens.css`) |
| 11 | Deploy, CI & ops | Multi-stage Dockerfiles, compose (dev/prod), trainer image, k8s manifests, nginx/systemd/cloudflared, scripts (docker-dev, ci-local, ci-integration, backup), GitHub Actions, pre-commit, env contract | `deploy/`, `backend/Dockerfile`, `docker/`, `k8s/`, `scripts/`, `.github/workflows/ci.yml`, `.pre-commit-config.yaml`, `.containerignore`, `.env.example` |

## 3. Tech stack (single source of truth)

- **Backend:** Python 3.11–3.13 (`.python-version`), FastAPI 0.115, uvicorn 0.32, SQLAlchemy 2.0, Alembic, pydantic-settings, python-jose (HS256 JWT), passlib/bcrypt, httpx, python-socketio 5.11, structlog, langgraph <0.4 + langchain-core + langchain-openai, mcp >=1.27, sse-starlette, onnxruntime, Pillow, numpy, paramiko (SSH), alibabacloud-pai-dlc + oss2, esdk-obs-python, gunicorn. Pinned in root `requirements.txt`. Tests: pytest (`backend/tests/`, ~120 files), run from `backend/` with `pythonpath=["backend"]` in `pyproject.toml`.
- **Frontend:** Node >=22 (`.nvmrc`), React 19, TypeScript, Vite (rolldown), React Router 7, Tailwind CSS 4 + Material Design 3 tokens (`src/styles/tokens.css`), Radix UI / shadcn-style `src/components/ui/`, `@xyflow/react` 12 canvases, Zustand, axios, socket.io-client, i18next (zh-CN), CodeMirror (@uiw/react-codemirror), @antv/g2plot, framer-motion, sonner, react-markdown, Vitest + jsdom + Testing Library.
- **Infra:** Docker multi-stage (node:22-alpine → python:3.12-slim), gunicorn + UvicornWorker (4 workers, `--preload`), Gzip middleware, nginx TLS template, k8s manifests, Cloudflare Tunnel for public access.

## 4. Global contracts every part must honor

1. **API versioning:** every business router is mounted at BOTH `/api/*` (compat) and `/api/v1/*` (recommended). New clients use `/api/v1`.
2. **Response envelope:** success `{"ok": true, ...}`; errors `{"ok": false, "error": "<snake_case_code>", ...}`. HTTP statuses: 401 auth, 403 feature/permission, 402 `TIER_REQUIRED` (`code: "TIER_REQUIRED"`, `data: {required, current, upgrade_url}`), 409 `TIER_DOWNGRADE_BLOCKED`, 413 upload too large, 422 `validation_error` with `details`, 500 `internal_server_error`.
3. **Auth:** Bearer JWT (HS256, `jwt_secret`). Workspace/project scoping is enforced server-side, never trusted from the client. PATs for agent use with scopes (`agent:read|write`, `training:read|create`, `deployment:read|create`).
4. **Persistence:** SQLite (dev) / MySQL / PostgreSQL (prod). `WAVE_PRODUCTION=true` refuses SQLite, default JWT secret, and `*` CORS. Startup runs raw `CREATE TABLE IF NOT EXISTS` for all `Base.metadata` tables plus `ensure_*_schema()` compat migrations from `db_migrate.py`; formal schema changes go through Alembic.
5. **Storage:** local files under `backend/data/files/...` (media accessed only via signed media tokens) with OBS as the cloud backend when configured; presigned URLs for direct reads.
6. **Realtime:** single merged ASGI `asgi_app = socketio.ASGIApp(sio, other_asgi_app=app)`; rooms `user:{id}`, `job:{job_id}`, `workspace:{id}`, `team:{id}`; events `job:metrics`, `job:log`, `copilot:event`, `activity:updated`, `agent:proposal`, `agent:message`, `project:version-changed`, `team:activity`.
7. **Honesty labeling:** every simulated/mock/dry-run path must be marked (payload `source`, UI badge). No silent fallback to `coco8.yaml` or default parameters. Page params → TaskSpec → runner CLI → artifact metadata must use identical parameter semantics.
8. **Secrets:** cloud keys never enter browser payloads, chat, logs, or DB; DB-stored credentials are encrypted (`credential_encryption_key`); PAT plaintext shown once only.

## 5. Build order & integration

```
01 foundation → 02 auth → 03 workspaces → 04 projects/datasets
             → 05 training control plane → 06 cloud providers → 07 serving
             → 08 workflows → 09 agent/MCP → 10 frontend (needs 01–09 API)
11 deploy/CI wraps everything
```

Each prompt lists the exact interface contracts it needs from earlier parts and what it
exports to later parts. An orchestrator can run parts in order, then run the verification
suites: `cd backend && pytest tests/ -v` (CI: `pytest -n auto --dist worksteal`) and
`cd frontend && npm ci && npm run test && npm run build && npm run lint`.

## 6. Verification & honest-boundary checklist

- [ ] `pytest` full suite green in `backend/` (isolate with `PYTHONPATH="backend" PYTHONNOUSERSITE=1`, never `PYTHONPATH="backend:$PYTHONPATH"` — Hermes venv leaks).
- [ ] `frontend`: `npm run test`, `npm run build`, `npm run lint` green; routes registered in `App.tsx` match `docs/frontend.md`.
- [ ] No unlabeled simulation; `demo_cases/readiness-report.md` style evidence for each "real" claim.
- [ ] Production guards active (`main.py` startup checks) — default secret/CORS/SQLite block startup under `WAVE_PRODUCTION=true`.

## 7. Companion documents

- [`docs/built-from-scratch.md`](../docs/built-from-scratch.md) — the full construction
  chronicle of the original repo (phase-by-phase, war stories, verification evidence,
  rebuild playbook).
- [`docs/project-description.md`](../docs/project-description.md) — complete project
  description (capabilities, architecture, stack, layout, data model, API surface,
  getting started, roadmap).

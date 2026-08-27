# Prompt 11 — Deploy, CI & Ops

> **Role:** Build the deployment & operations layer of WAVE-cloud: production
> multi-stage Docker images, compose stacks (dev/prod), trainer image, k8s
> manifests, nginx TLS template, systemd units, Cloudflare Tunnel wiring, dev/CI
> scripts, GitHub Actions pipeline, pre-commit, the `.env.example` contract, and
> the ops documentation set. Follow `00-global-conventions.md`.
> **Needs from:** all parts (build artifacts: backend app + frontend dist +
> tools/ runners + plugins/wave-agent). **Exports to:** operators; nothing at runtime.

## 1. Deliverables

```
deploy/Dockerfile               production multi-stage image (build: docker build -f deploy/Dockerfile -t acvp-cloud:latest .)
backend/Dockerfile              dev image used by docker-compose.yml (api service)
docker/trainer.Dockerfile       training-runner image (CUDA/ultralytics runtime for wave_train.py)
docker-compose.yml              dev compose (api service, env_file .env, port 5000)
docker-compose.build.yml        compose with explicit build args
deploy/docker-compose.prod.yml  production compose (gunicorn workers, volumes, nginx)
deploy/nginx/                   TLS reverse-proxy template (http→https redirect, /api proxy, static caching)
deploy/systemd/                 wave-api.service + wave-job-sync.service (split workers)
deploy/cloudflared/             Cloudflare Tunnel config (public demo access, docs/cloudflare-tunnel-demo.md)
deploy/huawei-cloud/            Huawei Cloud deployment notes + scripts
deploy/appgallery/              HarmonyOS app gallery metadata hooks
k8s/                            namespace.yaml, configmap.yaml, deployment.yaml, service.yaml,
                                pvc.yaml, secret.example.yaml, kustomization.yaml, README.md
scripts/                        docker-dev.sh/.ps1, ci-local.sh/.ps1, ci-integration.py/.sh/.ps1,
                                backup-db.sh, ensure-backend-venv.ps1, run-local-gpu-train*.ps1,
                                run_npm.py, wave-progress-report.*, install/query/uninstall-wave-progress-task.ps1
.github/workflows/ci.yml        CI pipeline
.pre-commit-config.yaml         pre-commit hooks
.containerignore / .dockerignore  build-context excludes (with tools/ exceptions)
.env.example                    full env contract (~149 vars, grouped + commented)
docs/                           development-and-ci.md, deploy-network.md, configuration.md,
                                production-readiness.md, cce-swr-deploy-guide.md,
                                huawei-cloud-web-deployment.md, backend-b-cloud.md, ...
```

## 2. Production Dockerfile (`deploy/Dockerfile`) — reproduce the working recipe

- Stage 1 `frontend-builder`: `node:22-alpine`; copy `frontend/package.json +
  package-lock.json + .npmrc`; `NPM_CONFIG_REGISTRY` default
  `https://registry.npmmirror.com` (arg); `npm ci --loglevel=verbose --no-audit --ignore-scripts`
  with `/root/.npm` cache mount; copy full `frontend/`; `node scripts/copy-fontawesome.mjs &&
  npm run build`. **Production build uses code defaults for VITE_* env vars — no .env needed.**
- Stage 2 `python:3.12-slim-bookworm`; `WORKDIR /app`; copy `requirements.txt`,
  `backend/app`, `backend/alembic`, `backend/alembic.ini`,
  `tools/wave_train.py`, `tools/modelarts_yolo_train.py`, `tools/aliyun_yolo_train.py`;
  copy frontend dist → `/app/backend/static/dist`.
- `WORKDIR /app/backend`; pip install with args `PIP_INDEX_URL` (default
  `https://pypi.tuna.tsinghua.edu.cn/simple`), `PIP_TRUSTED_HOST`, fallback to
  `mirrors.aliyun.com` on failure (retries 15, default-timeout 300, unset proxy vars).
- `EXPOSE 5000`; CMD:
  `gunicorn app.main:asgi_app --bind 0.0.0.0:5000 --workers 4 --worker-class uvicorn.workers.UvicornWorker --timeout 120`
  (with `--preload` note: lifespan runs once in master; multi-worker requires
  Redis-backed rate limiting — see middleware).
- `.containerignore` (root, used by Podman): exclude `.git`, caches, venvs,
  `frontend/node_modules|dist`, `data/`, `*.sqlite/*.pt/*.onnx`, `docs/`, `tests/`,
  `scripts/`, `deploy/*.md|*.yml` (keep `!deploy/Dockerfile`, `!deploy/nginx`),
  `docker/`, `tools/` **with exceptions** `!tools/wave_train.py`,
  `!tools/modelarts_yolo_train.py`, `!tools/aliyun_yolo_train.py` — the `!` lines
  MUST come after the exclusion they override.
- `backend/Dockerfile` (dev): python:3.12-slim; copy requirements first for layer
  caching (`--mount=type=cache,target=/root/.cache/pip`); pip mirrors aliyun primary,
  tuna fallback.

## 3. Compose

- `docker-compose.yml` (dev): service `api` — build `backend/Dockerfile` with args
  (`PYTHON_IMAGE`, `PIP_INDEX_URL` aliyun, `HTTP_PROXY=""` etc. — unset host proxies),
  `ports: 5000:5000`, `env_file: .env`, `init: true`, `stop_grace_period: 8s`,
  volume for `backend/data`. Frontend runs on host (`npm run dev` :5173, Vite proxies
  `/api` → :5000). README documents `docker compose up --build` and
  `scripts/docker-dev.sh|.ps1 --build`.
- `docker-compose.prod.yml`: api (gunicorn 4 workers), nginx TLS entry, volumes for
  data + certs, `WAVE_PRODUCTION=true` env, separate `job-sync` service running
  `python -m app.tasks.job_sync_worker` standalone (never embed in multi-worker
  lifespan — P0).
- `docker/trainer.Dockerfile`: CUDA base, installs torch + ultralytics + onnxruntime,
  copies `tools/wave_train.py` + `tools/wave_classify.py`; used by local agent
  docker mode and AutoDL image builds.

## 4. k8s (`k8s/`)

`namespace.yaml` (e.g. `wave`), `configmap.yaml` (non-secret env), `deployment.yaml`
(api replicas, liveness/readiness on `/health`, resource requests/limits, PVC mounts
for data + logs, envFrom secret), `service.yaml` (+ `service-loadbalancer.example.yaml`),
`pvc.yaml` (RWO data volume), `secret.example.yaml` (JWT_SECRET, DB URL, HW/SW creds —
kubectl-create from example), `kustomization.yaml` wiring it all, `README.md` with
apply order. Job sync as a separate Deployment (or CronJob-style Deployment) —
do NOT run background workers inside api pods (P0 duplication issue).

## 5. nginx / systemd / cloudflared

- `deploy/nginx/`: server blocks — TLS termination (cert paths as vars), redirect
  http→https, `location /api/` → `proxy_pass http://127.0.0.1:5000;` with
  `proxy_set_header X-Forwarded-*`, websocket upgrade headers for Socket.IO
  (`/socket.io/`), `location /` → SPA static (try_files … /index.html), client max
  body size ≥ `max_upload_size_mb`, gzip on.
- `deploy/systemd/`: `wave-api.service` (gunicorn CMD, env file, Restart=always,
  hardening), `wave-job-sync.service` (standalone sync worker) — WantedBy=multi-user.
- `deploy/cloudflared/`: tunnel config + install notes (public demo URL → local
  nginx/api). Documented in `docs/cloudflare-tunnel-demo.md` + `docs/deploy-network.md`
  (ports, firewall, remote access).

## 6. Scripts

- `scripts/docker-dev.sh` / `.ps1`: copy `.env.example`→`.env` if missing, compose
  build+up, one Ctrl+C teardown (no interactive compose menu).
- `scripts/ci-local.sh|.ps1` + `scripts/ci-integration.py|.sh|.ps1`: mirror CI
  locally — backend pytest (isolated venv via `ensure-backend-venv.ps1`), frontend
  install/test/build/lint, plugin validator, demo-case readiness check.
- `scripts/backup-db.sh`: sqlite/MySQL dump + data dir tar + retention (cron-able).
- `scripts/run-local-gpu-train.ps1` / `run-local-gpu-train-conda.ps1`: local training
  agent + runner bootstrap (conda variant for Windows GPU).
- `scripts/run_npm.py`, `wave-progress-report.*`, `install-codex-wave-automation.ps1`,
  `install-wave-progress-task.ps1` etc.: developer tooling (keep as-is).
- `scripts/ci_integration.py`: integration checks against a running stack.

## 7. GitHub Actions (`ci.yml`)

- Triggers: `pull_request` + `push` on `dev` and `main` only (branch protection note:
  feature/* branches get NO checks — retarget to dev).
- Jobs: (a) backend — setup-python 3.12, `pip install -r requirements.txt
  -r requirements-dev.txt`, `cd backend && pytest -n auto --dist worksteal`
  (xdist; local-only oauth flakes are known — CI is the truth); (b) frontend —
  setup-node 22 (cache npm), `npm ci`, `npm run test:ci`, `npm run build`,
  `npm run lint:ci`; (c) plugin-validate — `python plugins/wave-agent/scripts/validate_plugin.py`.
- Concurrency: cancel in-progress for same branch. Keep total under ~20 min.

## 8. Pre-commit (`.pre-commit-config.yaml`)

Ruff (or flake8 per repo style) for backend, eslint for frontend
(`frontend/src/ tests/`), trailing whitespace/end-of-file, YAML/JSON validation,
secrets scan (basic), and the plugin validator script. Frontend tests also run on
every commit (per repo history) — keep that fast (vitest run with cache).

## 9. `.env.example` (the contract)

Group and comment every variable from `00-global-conventions.md` §4 exactly:
core/JWT/DB → auth/oauth → storage/OBS → huawei cloud (ModelArts/BSS/SWR/FunctionGraph/
CodeArts) → compute mode + AutoDL → Aliyun → training agent → vela LLM → logs/limits →
tiers/marketplace. Include the non-secret defaults (port, intervals, timeouts) and
placeholder values (`change-me`) with comments on what each does. ~149 lines. Keep in
sync with `backend/app/config.py` (tests assert parity where feasible).

## 10. Docs

Recreate the ops-relevant docs: `development-and-ci.md` (local dev + CI matrix +
known flaky tests), `deploy-network.md` (ports/firewall/remote access),
`configuration.md` (env reference + production guards), `production-readiness.md`
(P0/P1 gap table: Redis rate limit, standalone workers, reliable queue, PAI
acceptance, observability), `cce-swr-deploy-guide.md`, `huawei-cloud-web-deployment.md`,
`backend-b-cloud.md`, `storage-file-structure.md`. `docs/README.md` indexes all docs.

## 11. Acceptance criteria

1. `docker build -f deploy/Dockerfile -t acvp-cloud:latest .` succeeds offline-mirror
   (npmmirror + tuna/aliyun) and the image boots: `/health` 200, SPA served at `/`,
   Socket.IO handshake works on port 5000.
2. `docker compose up --build` (dev) starts api; `npm run dev` frontend proxies API
   and Docker 307 redirects are rewritten (vite proxy helper).
3. `kubectl kustomize k8s/` renders valid manifests; secrets example has NO real values;
   deployment probes hit `/health`.
4. systemd units install cleanly; api + job-sync are separate units; no background
   workers inside api.
5. `scripts/ci-local.sh` passes on a clean machine: backend tests, frontend
   test/build/lint, plugin validator.
6. GitHub Actions runs backend + frontend + plugin jobs on PR→dev; a PR to
   `feature/*` gets no checks (documented, by design).
7. `.env.example` parses with pydantic-settings against `config.py` (all fields known,
   no unknown-var warnings beyond intentional extras).
8. Backup script dumps DB + data dir with retention and a restore note in docs.

## 12. Non-goals

- No Terraform/Helm (plain k8s manifests only).
- No CD pipeline (manual `kubectl apply`/compose deploy documented).
- Don't add Redis to the stack in this part — it's a documented P0 for operators;
  the app must still run correctly single-instance.

# Development and CI

**English** · [简体中文](i18n/zh-CN/docs/development-and-ci.md) · [繁體中文](i18n/zh-TW/docs/development-and-ci.md) · [日本語](i18n/ja/docs/development-and-ci.md) · [Français](i18n/fr/docs/development-and-ci.md) · [Español](i18n/es/docs/development-and-ci.md)

This document explains local/Docker startup, test commands, and the **current actual behavior** of `.github/workflows/ci.yml`. See [configuration.md](configuration.md) for environment variables and [production-readiness.md](production-readiness.md) for production gates.

## Runtime environment

| Component | Convention |
|---|---|
| Python | `.python-version` (3.12); `pyproject.toml` requires `>=3.11,<3.14` |
| Node.js | `.nvmrc` / GitHub Actions uses 22.x |
| Python dependencies | `requirements.txt`, `requirements-dev.txt` |
| Frontend dependencies | `frontend/package.json`, `frontend/package-lock.json` |

## Docker development

```bash
cp .env.example .env
# Edit .env; replace at least JWT_SECRET

docker compose up --build
# Background: docker compose up --build -d
# Stop:       docker compose down
```

| Service | URL |
|---|---|
| Frontend | `http://127.0.0.1:5173` |
| Backend health check | `http://127.0.0.1:5000/health` |

See [deploy-network.md](deploy-network.md) for remote access and firewall configuration.

## Local development

### Backend

```bash
python -m venv backend/.venv
# Windows: backend\.venv\Scripts\activate
source backend/.venv/bin/activate
pip install -r requirements.txt
cd backend
python -m alembic upgrade head
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

You must use `app.main:asgi_app` to include Socket.IO; `app.main:app` serves REST only.

### Frontend

```bash
cd frontend
npm ci
npm run dev
```

Vite reads `.env*` from the repository root, and the dev proxy defaults to `http://127.0.0.1:5000`.

## Training Agent debugging

Two modes are currently retained in the repository:

| Mode | Purpose | Runs real runner? |
|---|---|---|
| `backend/scripts/agent_ingest_demo.py` | Verifies claim, logs, metrics, and finish protocol only | No, pushes demo metrics |
| `backend/app/tasks/training_agent_worker.py` | Optional local worker started inside backend lifespan | Yes, launches `tools/wave_train.py` |

Running the real worker requires setting both:

```dotenv
JOB_AGENT_SECRET=replace-me
WAVE_TRAINING_AGENT_ENABLED=true
```

This suits controlled single-process development environments. When production Gunicorn runs multiple web workers, every worker process executes lifespan — do not deploy multiple Training Agents this way before introducing a standalone queue or distributed lock.

Protocol demo:

```bash
python backend/scripts/agent_ingest_demo.py --steps 5
python backend/scripts/agent_ingest_demo.py --steps 5 --fail-at 3
```

## Testing & checks

### Frontend

```bash
cd frontend
npm ci --ignore-scripts
npm run lint:ci
npm run test:ci
npm run build
```

### Backend

```bash
pip install -r requirements-dev.txt
flake8 backend/ --config backend/.flake8
cd backend
pytest tests/ -n auto --dist worksteal -q --tb=short
```

Local execution requires `pytest-xdist`, provided by `requirements-dev.txt`.

### Local integration scripts

| Script | Purpose |
|---|---|
| `scripts/ci-local.ps1` | Full local checks on Windows |
| `scripts/ci-local.sh` | Full local checks on Unix |
| `scripts/ci-integration.sh` | Integration check running frontend test/build + backend pytest |

These scripts are for pre-commit self-checks, but they are **not a line-by-line mirror of current GitHub Actions jobs**; `.github/workflows/ci.yml` is the source of truth for exact CI commands.

## Actual GitHub Actions behavior

Triggers: `pull_request` or `push` to `dev` and `main`. New runs on the same ref cancel older in-progress runs.

Currently all jobs run unconditionally with **no path filtering**:

| Job | Runs every time | Actual steps |
|---|---|---|
| `frontend` | Yes | Node 22 → `npm ci --ignore-scripts` → `lint:ci` → `test:ci` → `build` |
| `backend` | Yes | Python version file → install `uv`/dev deps → Flake8 → `black==24.10.0 --check` → `pytest -n auto --dist worksteal` |
| `docs` | Yes | `python3 scripts/check_md_links.py` |
| `secrets` | Yes | `gitleaks` scan on commits added by the branch |
| `hygiene` | Yes | File-hygiene `pre-commit` hooks |
| `dependencies` | Yes (advisory) | `npm audit --omit=dev` + `pip-audit -r requirements.txt` |

Therefore, modifying `docs/**` alone still runs frontend and backend jobs. The repository **no longer** has the legacy `changes` or `backend-test` jobs described in older docs, nor automatic docs-only skipping.

## pre-commit

`.pre-commit-config.yaml` is the local hook configuration (CI runs only its file-hygiene hooks in the `hygiene` job):

```bash
pip install pre-commit
pre-commit install
pre-commit install --hook-type pre-push
pre-commit run --all-files
```

Main hooks include file-hygiene checks, Black, Flake8, frontend ESLint, frontend tests, and `ci-integration` at the `pre-push` stage. When changing CI, decide explicitly whether local hooks should also be updated rather than assuming automatic parity.

## Production image

```bash
docker build -f deploy/Dockerfile -t wave-cloud:latest .
docker compose -f deploy/docker-compose.prod.yml up -d
```

The current production image runs Gunicorn + 4 Uvicorn workers. Before deploying, you must:

- Set `WAVE_PRODUCTION=true`;
- Use a non-default JWT secret, non-wildcard CORS, and a non-SQLite database;
- Configure a real Nginx domain and TLS certificates;
- Address in-process rate limiting and background tasks starting per web worker.

See [production-readiness.md](production-readiness.md) for the full checklist.

## Copilot targeted tests

```bash
python -m pytest backend/tests/test_copilot_api.py backend/tests/test_copilot_intent.py backend/tests/test_copilot_llm.py backend/tests/test_copilot_tools.py -v
```

See [backend.md](backend.md) (`/api/copilot`) for features and configuration.

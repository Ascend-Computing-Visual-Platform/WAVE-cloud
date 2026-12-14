# WAVE-cloud

**English** · [简体中文](docs/i18n/zh-CN/README.md) · [繁體中文](docs/i18n/zh-TW/README.md) · [日本語](docs/i18n/ja/README.md) · [Français](docs/i18n/fr/README.md) · [Español](docs/i18n/es/README.md)

[Docs Index](docs/README.md) · [Getting Started](docs/getting-started.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Project Board (Linear)](https://linear.app/wave-cloud)

[![CI](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml/badge.svg)](https://github.com/Ascend-Computing-Visual-Platform/WAVE-cloud/actions/workflows/ci.yml)

Web console monorepo for WAVE — an end-to-end visual AI workspace covering datasets and annotation, workflow editing, training across local and cloud compute, model serving, a compute/resource marketplace, and an approval-gated AI agent: React 19 + TypeScript + Vite (`frontend/`) and FastAPI + SQLAlchemy (`backend/`). AutoDL, Huawei ModelArts, and local CPU ONNX Runtime have real end-to-end loops, while Aliyun PAI, a reliable task queue, platform billing, and production hardening remain open.

- **Documentation index**: [docs/README.md](docs/README.md)
- **Getting started (contributors)**: [docs/getting-started.md](docs/getting-started.md)
- **Current progress & production blockers**: [docs/project-progress.md](docs/project-progress.md)
- **System architecture**: [docs/architecture-overview.md](docs/architecture-overview.md)
- **WAVE Agent**: [docs/agent.md](docs/agent.md)
- **HarmonyOS client**: [Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)
- **Development, testing & CI**: [docs/development-and-ci.md](docs/development-and-ci.md)

> **Status: pre-release.** The table below states the honest capability boundary of the current `main` branch. It intentionally distinguishes *implemented*, *partial*, and *not closed* — a page existing, an API existing, a mock succeeding, a one-off POC, and a production-grade loop are five different things. [docs/project-progress.md](docs/project-progress.md) is the single source of truth and may be more detailed than this summary table.

## What works today

| Area | State | Reality |
|---|---|---|
| Login, workspace, members, roles, trash | implemented | Front/back entry points, permissions, and persistence are wired |
| Projects, datasets, bbox annotation, versions, analysis, COCO export | implemented | Main data loop works; large-scale lineage and distributed storage are out of scope |
| Training pages + architecture canvas | control plane | Tasks can be created and architectures configured; per-executor TaskSpec mapping still needs work |
| Workflow editor: validate, single-step, run | partial | Real handlers for COCO/training/model export; other blocks are explicit mock handlers; the DSL supports a linear `nn.Sequential` subset |
| Scenario workflow assistant | implemented (drafts) | Asks about DAG-affecting variables and emits a validated, editable draft |
| Model library / Marketplace | MVP | Browse, upload, and community flows exist; not a commercial marketplace |
| WAVE Agent (`/agent`) | partial | Fixed-schema tools, skills, PAT, MCP, proposals, human approval, and idempotent execution are in place; real DeepSeek/Pangu availability depends on your configuration |
| Local training agent | partial | Claims queued jobs, runs `tools/wave_train.py`, reports logs/metrics/terminal state; no reliable queue, cancellation recovery, or multi-worker coordination |
| AutoDL | real closed loop | Verified: balance, create, train, status, artifact, shutdown/release |
| Huawei ModelArts | real closed loop | Verified: create, status/logs, stop, OBS artifact, BSS balance |
| Aliyun PAI | **not closed** | Adapter and config exist; no real end-to-end account validation |
| Compute market and pricing | partial | Provider lifecycle and a real wallet partly work; SKUs, stock, and reference prices still include local catalogs |
| ONNX online serving | single-node loop | Persistent service, one-time API keys, CPU ONNX Runtime, real image inference; not HA, multi-instance, GPU, or Ascend Serving |
| Generic deploy/inference | **not closed** | Placeholder/fixed-result paths remain; do not conflate with real ONNX serving |
| Ascend 310 | partial | Eight model/algorithm classes have on-device POCs; not yet in a unified task/publish/rollback/monitoring lifecycle |
| Executor | **not closed** | A historical arbitrary-command POC that is deliberately unmounted; device credentials, queue, allowlist, and sandbox are incomplete |
| Payments, subscriptions, reconciliation | **not closed** | Schema and stubs only |

Cloud and cost claims are bounded the same way: AutoDL and ModelArts mean "minimal real training loop verified", never "production multi-cloud scheduler". Reference prices and simulated balances must always be labelled as such, and cloud secrets must never be persisted in the browser, TaskSpec, chat, database payloads, or logs.

## Runtime environment

- **Python**: [.python-version](.python-version); supported range in [pyproject.toml](pyproject.toml).
- **Node.js**: [.nvmrc](.nvmrc), matching `engines.node` in `frontend/package.json`.

## Quick start (Docker)

```bash
cp .env.example .env
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend | `http://127.0.0.1:5173` |
| API | `http://127.0.0.1:5000` |

Helper scripts for Windows and Linux/macOS:

```powershell
./scripts/docker-dev.ps1 --build
```

```bash
./scripts/docker-dev.sh --build
```

Stop containers:

```bash
docker compose down
```

See [docs/deploy-network.md](docs/deploy-network.md) for remote access, ports, and firewall rules, and [docs/configuration.md](docs/configuration.md) for environment variables, cloud providers, and production safeguards.

## Local development & testing

Requirements: Node.js 22 ([.nvmrc](.nvmrc)) and Python 3.12 ([.python-version](.python-version)). **The frontend uses npm only.**

```bash
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

cd ../frontend
npm ci
npm run test
npm run build
```

Local CI parity scripts live at `scripts/ci-local.*` and `scripts/ci-integration.*` (`bash scripts/ci-local.sh` or `.\scripts\ci-local.ps1`); full conventions are documented in [docs/development-and-ci.md](docs/development-and-ci.md).

First time contributing? Start with [docs/getting-started.md](docs/getting-started.md) for setup, local self-checks, PR workflow, and UI language scope.

## Repository layout

```
frontend/   React 19 + TypeScript SPA (Vite, Tailwind, Zustand, xyflow canvas)
backend/    FastAPI app: routers, services, compute providers, agent runtime (app/vela), tasks
services/   companion services (auto-annotator inference service)
plugins/    wave-agent: the agent's skills and plugin manifests
deploy/     production compose, nginx, systemd, cloud templates
k8s/        Kubernetes manifests used for the CCE/SWR test environment
tools/      device and cloud helper scripts (Ascend, AutoDL, ModelArts, Aliyun)
docs/       architecture, agent, configuration, deployment, and capability docs
scripts/    local CI, database backup, dev environment helpers
```

## Documentation

Start at [docs/README.md](docs/README.md). The four core documents to read first are the capability boundary ([docs/project-progress.md](docs/project-progress.md)), the system architecture ([docs/architecture-overview.md](docs/architecture-overview.md)), the agent boundary ([docs/agent.md](docs/agent.md)), and the development/CI contract ([docs/development-and-ci.md](docs/development-and-ci.md)).

## License

This project is released under **Apache-2.0**; the full text is in [LICENSE](LICENSE). Copyright © 2026 The WAVE-cloud Authors.

Third-party licenses and attribution requirements are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). One caveat is worth highlighting:

- `ultralytics` (YOLO training/inference) is distributed under **AGPL-3.0** and is **not included in the default install**. Install it explicitly when needed via `pip install -r requirements-yolo.txt`. Installing and using it means you accept AGPL-3.0 for `ultralytics` itself and for any combined work you distribute or provide over a network. The default install (`pip install -r requirements.txt`) contains no AGPL components, so a default deployment remains consistent with this repository's Apache-2.0 license.

## Security & contributing

- Report security vulnerabilities privately via [SECURITY.md](SECURITY.md) — never in a public issue.
- Development setup, commit conventions, and PR expectations: [CONTRIBUTING.md](CONTRIBUTING.md).
- This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).

## Languages

Repository entry points and core documentation default to **English**, with synchronized translations in Simplified Chinese, Traditional Chinese, Japanese, French, and Spanish under `docs/i18n/`. Specialized technical topic docs under `docs/` remain in Simplified Chinese for now. The web UI currently ships a `zh-CN` locale only. Issues and pull requests in English or Chinese are welcome.

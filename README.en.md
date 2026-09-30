# WAVE-cloud

Web console for WAVE — an end-to-end visual AI workspace: datasets and annotation, workflow editing, training across local and cloud compute, model serving, and an approval-gated AI agent. Monorepo: React 19 + TypeScript + Vite (`frontend/`) and FastAPI + SQLAlchemy (`backend/`).

[中文 README](README.md) · [Documentation index](docs/README.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

> **Status: pre-release.** The table below is the honest capability boundary of the current `main`. It distinguishes *implemented*, *partial* and *not closed* on purpose — a page existing, an API existing, a mock succeeding, a one-off POC and a production-grade loop are five different things. `docs/project-progress.md` is the single source of truth and may be newer than this table.

## What works today

| Area | State | Reality |
|---|---|---|
| Login, workspace, members, roles, trash | implemented | Front/back entry points, permissions and persistence are wired |
| Projects, datasets, bbox annotation, versions, analysis, COCO export | implemented | Main data loop works; large-scale lineage and distributed storage are out of scope |
| Training pages + architecture canvas | control plane | Tasks can be created and architectures configured; per-executor TaskSpec mapping still needs work |
| Workflow editor: validate, single-step, run | partial | Real handlers for COCO/training/model export; other blocks are explicit mock handlers; the DSL supports a linear `nn.Sequential` subset |
| Scenario workflow assistant | implemented | Asks about DAG-affecting variables and emits a validated, editable draft |
| Model library / Marketplace | MVP | Browse, upload and community flows exist; not a commercial marketplace |
| WAVE Agent (`/agent`) | partial | Fixed-schema tools, skills, PAT, MCP, proposals, human approval and idempotent execution are in place; real DeepSeek/Pangu availability depends on your configuration |
| Local training agent | partial | Claims queued jobs, runs `tools/wave_train.py`, reports logs/metrics/terminal state; no reliable queue, cancellation recovery or multi-worker coordination |
| AutoDL | real closed loop | Verified: balance, create, train, status, artifact, shutdown/release |
| Huawei ModelArts | real closed loop | Verified: create, status/logs, stop, OBS artifact, BSS balance |
| Aliyun PAI | **not closed** | Adapter and config exist, no real end-to-end account validation |
| Compute market and pricing | partial | Provider lifecycle and a real wallet partly work; SKUs, stock and reference prices still include local catalogs |
| ONNX online serving | single-node loop | Persistent service, one-time API keys, CPU ONNX Runtime, real image inference; not HA, multi-instance, GPU or Ascend Serving |
| Generic deploy/inference | **not closed** | Placeholder/fixed-result paths remain; do not conflate with real ONNX serving |
| Ascend 310 | partial | Eight model/algorithm classes have on-device POCs; not yet in a unified task/publish/rollback/monitoring lifecycle |
| Executor | **not shipped** | A historical arbitrary-command POC that is deliberately unmounted; device credentials, queue, allowlist and sandbox are incomplete |
| Payments, subscriptions, reconciliation | **not closed** | Schema and stubs only |

Cloud and cost claims are bounded the same way: AutoDL and ModelArts mean "minimal real training loop verified", never "production multi-cloud scheduler". Reference prices and simulated balances must always be labelled as such, and cloud secrets must never be persisted in the browser, TaskSpec, chat, database payloads or logs.

## Quick start (Docker)

```bash
cp .env.example .env
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend | `http://127.0.0.1:5173` |
| API | `http://127.0.0.1:5000` |

`./scripts/docker-dev.ps1 --build` and `./scripts/docker-dev.sh --build` are the same thing with platform handling. Environment variables, providers and the production safety checks are documented in [`docs/configuration.md`](docs/configuration.md); remote access and firewall notes in [`docs/deploy-network.md`](docs/deploy-network.md).

## Local development

Requirements: Node.js 22 (`.nvmrc`) and Python 3.12 (`.python-version`). **The frontend uses npm only.**

```bash
# backend
pip install -r requirements-dev.txt
cd backend && pytest tests/ -v

# frontend
cd frontend
npm ci
npm run dev
```

Full local CI (pre-commit + the same commands as GitHub Actions):

```bash
bash scripts/ci-local.sh          # Windows: .\scripts\ci-local.ps1
```

## Repository layout

```
frontend/   React 19 + TypeScript SPA (Vite, Tailwind, Zustand, xyflow canvas)
backend/    FastAPI app: routers, services, compute providers, agent runtime (app/vela), tasks
services/   companion services (auto-annotator inference service)
plugins/    wave-agent: the agent's skills and plugin manifests
deploy/     production compose, nginx, systemd, cloud templates
k8s/        Kubernetes manifests used for the CCE/SWR test environment
tools/      device and cloud helper scripts (Ascend, AutoDL, ModelArts, Aliyun)
docs/       architecture, agent, configuration, deployment and capability docs
scripts/    local CI, database backup, dev environment helpers
```

## License

This project is released under **Apache-2.0**; the full text is in [LICENSE](LICENSE). Copyright © 2026 The WAVE-cloud Authors.

Third-party licences and attribution requirements are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). One caveat is worth repeating:

- `ultralytics` (YOLO training/inference) is distributed under **AGPL-3.0** and is **not part of the default install**. Install it explicitly with `pip install -r requirements-yolo.txt`. Doing so means accepting AGPL-3.0 for ultralytics itself and for any combined work you distribute or offer over a network. The default install (`pip install -r requirements.txt`) contains no AGPL component, so a default deployment is consistent with this repository's Apache-2.0 licence.

## Documentation

Start at [`docs/README.md`](docs/README.md). The four documents worth reading first are the capability boundary ([`docs/project-progress.md`](docs/project-progress.md)), the architecture ([`docs/architecture-overview.md`](docs/architecture-overview.md)), the agent boundary ([`docs/agent.md`](docs/agent.md)) and the development/CI contract ([`docs/development-and-ci.md`](docs/development-and-ci.md)).

## Security and contributing

- Report vulnerabilities privately — see [SECURITY.md](SECURITY.md); never in a public issue.
- Development setup, commit conventions and PR expectations: [CONTRIBUTING.md](CONTRIBUTING.md).
- The project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).
- **License: not declared yet.** Until a `LICENSE` file is added, no rights are granted — treat this repository as all-rights-reserved. (Decision tracked in the publication checklist.)

## Language

Primary documentation is Chinese; this README is the English entry point, and every community file carries an English summary. The UI ships a Simplified Chinese locale only. English issues and pull requests are welcome.

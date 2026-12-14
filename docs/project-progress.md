# WAVE-cloud Current Progress

**English** · [简体中文](i18n/zh-CN/docs/project-progress.md) · [繁體中文](i18n/zh-TW/docs/project-progress.md) · [日本語](i18n/ja/docs/project-progress.md) · [Français](i18n/fr/docs/project-progress.md) · [Español](i18n/es/docs/project-progress.md)

| Attribute | Current value |
|---|---|
| Alignment date | 2026-07-31 |
| Code baseline | Public release baseline: `main` @ `08362e2`; release-prep changes accumulate in `dev` (branch policy tracked in #181). The capability matrix below was **last audited item-by-item** on `dev` @ `e5248b3` (2026-07-31); both `main` and `dev` have advanced since without a full item-by-item re-audit — matrix refresh tracked in #186 |
| Overall conclusion | A fairly complete control plane and several real execution closed loops are in place; **not yet production-ready, and must not be described as having all three clouds, edge-cloud, billing, and all workflows fully closed** |

This document is the single source of truth for project-level status and production risks. See [architecture-overview.md](architecture-overview.md) for architecture and [agent.md](agent.md) for the Agent.

## Capability matrix

| Area | Status | Current facts & boundaries |
|---|---|---|
| Login, workspaces, members, teams, roles, trash | Implemented | Frontend/backend entry points, permissions, and persistence are wired |
| Projects, datasets, bounding-box annotation, versions, analysis, COCO export | Implemented | Main data loop works; large-scale data lineage and distributed storage are outside current scope |
| Project training pages & training architecture canvas | Implemented (control plane) | Tasks can be created and architectures configured; full TaskSpec parameter mapping across different executors still needs verification |
| Workflows editing, validation, single-step & run | Partial | Real handlers exist for COCO, training, and model export; remaining blocks still contain explicit simulated handlers; the DSL supports only a linear `nn.Sequential` subset |
| Scenario workflow assistant | Implemented (draft generation) | Asks about key variables affecting the DAG and generates a validated, editable draft; does not mean all blocks inside a workflow can execute against real backends |
| Model library & Marketplace | Implemented (MVP) | Basic browsing, upload, and community flows exist; not a full commercial marketplace |
| WAVE Agent | Partial | `/agent`, 6 Skills, 16 fixed tools, PAT, MCP, Tier 2 proposals, human approval, and idempotent execution are wired; real DeepSeek/Pangu availability still depends on `/llm/test` and target environment acceptance |
| Local Training Agent | Partial | Claims queued Jobs, runs `tools/wave_train.py`, reports logs/metrics/terminal state; reliable queue, cancellation recovery, isolation, and multi-worker coordination are not closed |
| AutoDL | Implemented (real closed loop) | Verified: balance, create, train, status, artifact, shutdown/release; production-grade retries, compensation, and billing reconciliation still need hardening |
| Huawei ModelArts | Implemented (real closed loop) | Verified: create, status/log, stop, OBS artifact, and BSS balance; cross-region, disaster recovery, and exact billing are not closed |
| Aliyun PAI | Not closed | Adapter and independent `ALIYUN_*` config exist, but there is no real end-to-end account validation yet; cannot be marked available |
| Compute marketplace & pricing | Partial | Provider lifecycle and partial real wallet work; SKUs, stock, and reference prices still include local catalogs, and final charges follow provider bills |
| ONNX online serving | Implemented (single-node loop) | Persistent service, one-time API keys, CPU ONNX Runtime, and real image inference work; not HA, multi-instance, GPU, or Ascend Serving |
| Generic deployment & inference | Not closed | Placeholder/fixed-result paths remain; must not be conflated with real ONNX Serving |
| Ascend 310 | Partial | On-device POCs exist for eight model/algorithm classes; not yet integrated into a unified task, publish, rollback, and monitoring lifecycle |
| Executor | Not closed | Historical client can execute shell/python/docker, but the product router is unmounted and device credentials, command queue, allowlist, and sandbox are incomplete; isolated audit only |
| Payments, subscriptions & platform reconciliation | Not closed | Schemas/stubs exist; no real payment, refund, or reconciliation loop |
| Residual pages (Vision Events, project NAS/categories, etc.) | Not closed or removed | Actual `App.tsx` routes are the source of truth; never claim delivery based on leftover files |

## Verified real evidence

- AutoDL: 4090 + YOLO11n training run covering instance creation, logs/status, artifacts, and release.
- ModelArts: real training job, status/logs, stop, OBS artifacts, and BSS balance query.
- Local training: Training Agent launches real YOLO runner and writes back task state.
- Model publishing: single-node CPU ONNX Runtime loads models and runs real inference.
- Ascend 310: engineering POCs across eight classes including detection, classification, segmentation, and tracking.

A single acceptance run proves the corresponding minimal pipeline works — it does not prove production scheduling, disaster recovery, all regions/SKUs, or cost settlement are complete.

## Key boundaries

### Agent & executors

- WAVE Agent only calls fixed-schema tools; training and deployment first generate a proposal that must be approved by a logged-in human on the web UI.
- MCP has no proposal-approval, shell, Python, Docker, or Executor tools.
- Training Agent only executes already-created training tasks and does not accept natural language.
- Executor is an unmounted high-risk historical POC and is not part of the current product Agent.

### Cloud & costs

- AutoDL and ModelArts may be described as having "completed a minimal real training closed loop", never as a "production-grade multi-cloud scheduling platform".
- PAI may only be described as "Adapter awaiting real acceptance".
- Reference SKUs/prices, simulated balances, and payload previews must explicitly label their source.
- Cloud secrets must never be stored in the browser, TaskSpec, chat, database payloads, or logs.

### Training & workflows

- Page parameters, TaskSpec, runner command, and artifact metadata must agree; never silently fall back to `coco8.yaml` or default parameters.
- Workflow return values must label real, simulated, POC, or placeholder sources.
- What the scenario assistant generates is an editable draft; it does not mean the corresponding models, data sources, ROIs, or handlers are configured.

## Production blockers

| Priority | Blocker | Closure criterion |
|---|---|---|
| P0 | Rate limiting uses in-process state | Migrate to shared storage such as Redis and pass cross-worker concurrency tests |
| P0 | `lifespan` background workers spawn once per Gunicorn worker | Split into a standalone service or use distributed locking, proving each task runs only once |
| P0 | Cloud/local training lacks a unified reliable queue | Implement durable queue, idempotency, cancellation, timeouts, retries, recovery, failure compensation, and artifact validation |
| P0 | Multi-layer parameter mapping from TaskSpec to runner | End-to-end assertion that UI inputs, executed command, and artifact metadata match |
| P0 | Executor arbitrary command execution risk | Keep disabled until short-lived device identity, signing/allowlist, sandbox, quotas, and audit are complete |
| P0 | No real acceptance for PAI | Complete create/status/log/stop/OSS artifact/release and failure-scenario acceptance |
| P0 | Production config still relies on manual correctness | Enforce `WAVE_PRODUCTION=true`, real TLS, non-SQLite DB, secret injection, and migration/rollback acceptance |
| P1 | Insufficient observability & recovery | Complete metrics, tracing, alerting, on-call runbooks, encrypted backups, recovery, and fault drills |
| P1 | Missing payment & cost closed loop | Complete payments, refunds, quotas, budget alerts, provider billing, and platform reconciliation |
| P1 | Easy confusion between simulated and real paths | Explicitly label sources in API/UI and forbid accidental fallback to simulated paths in production |

Implemented (but not yet sufficient) safeguards include: production mode rejects default JWT secret, wildcard CORS, and SQLite; upload limits, login lockout, request rate limiting, Gunicorn image, Nginx TLS templates, and backup scripts are already in place.

## Next steps

1. Complete shared rate limiting, standalone task worker, reliable queue, and single-source TaskSpec mapping first.
2. Fix and run real acceptance for PAI; add idempotency, compensation, cost, and failure-scenario coverage for AutoDL/ModelArts.
3. Replace simulated workflow handlers one by one, and unify the publish lifecycle across models, artifacts, ONNX, and Ascend.
4. Complete production TLS, database, monitoring, backup/restore, and capacity/fault drills.
5. Complete human acceptance for Agent and billing against real DeepSeek/Pangu and billing provider environments.

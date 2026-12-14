# WAVE-cloud Architecture

**English** · [简体中文](i18n/zh-CN/docs/architecture-overview.md) · [繁體中文](i18n/zh-TW/docs/architecture-overview.md) · [日本語](i18n/ja/docs/architecture-overview.md) · [Français](i18n/fr/docs/architecture-overview.md) · [Español](i18n/es/docs/architecture-overview.md)

This document describes component responsibilities and data flows only; current maturity and risks are tracked centrally in [project-progress.md](project-progress.md).

## Key entry points

| Path | Responsibility |
|---|---|
| `frontend/src/App.tsx` | Browser routes and single source of truth for user entry points |
| `frontend/src/api/` | REST, SSE, and Socket.IO clients |
| `backend/app/main.py` | FastAPI app, middleware, routers, lifespan, and Socket.IO ASGI |
| `backend/app/routers/` | `/api` and `/api/v1` compatibility routers |
| `backend/app/services/` | Projects, storage, cloud providers, training, workflows, Agent, and deployment services |
| `backend/app/tasks/` | Training Agent and cloud task sync workers |
| `backend/app/vela/` | WAVE Agent skill selection, LLM, policies, and MCP protocol |
| `backend/app/services/agent_gateway.py` | Fixed-tool gateway shared by the built-in Agent and external MCP |
| `services/auto-annotator/` | Standalone GPU auto-annotation microservice (Ultralytics YOLO), called over HTTP by workflows |
| `plugins/wave-agent/` | Codex/Claude/MCP plugin and Skills publishing source; backend keeps a validated runtime mirror |
| `tools/wave_train.py` | Local YOLO runner |
| `tools/wave_executor.py` | Unmounted historical general-command POC |

## System layers

```mermaid
flowchart TD
  UI[React SPA]
  API[FastAPI + Socket.IO]
  DB[(SQL database)]
  Store[Local files / OBS]
  Exec[Workflow / Training Agent / ONNX]
  Cloud[AutoDL / ModelArts / PAI]
  Device[Ascend POC]
  Annot[Auto-Annotator GPU]

  UI -->|REST / SSE / Socket.IO| API
  API --> DB
  API --> Store
  API --> Exec
  API --> Cloud
  API --> Device
  Exec --> Annot
```

- Presentation layer: projects, datasets, annotation, workflows, training, models, deployment, Marketplace, Agent, and settings.
- Control layer: auth, workspace/project permissions, task states, providers, proposals, and auditing.
- Persistence layer: SQLAlchemy, SQLite/MySQL/PostgreSQL, local files or OBS.
- Execution layer: workflow handlers, Training Agent, cloud job sync, ONNX Runtime, GPU auto-annotator service.
- External systems: OAuth/OIDC, OBS, CodeArts, AutoDL, ModelArts, PAI, and device environments.

New clients use `/api/v1/*`; `/api/*` remains as a compatibility prefix. Production mode rejects SQLite, while multi-instance shared storage, task queues, and distributed rate limiting still must be solved at the deployment layer.

## Data and training

```mermaid
flowchart LR
  Data["Upload / Annotation / Versions"] --> Export["Immutable Snapshot / COCO"]
  Export --> Job[TrainingJob]
  Job --> Local[Training Agent]
  Job --> Provider[Cloud Provider]
  Local --> Artifact["Logs / Metrics / Model"]
  Provider --> Artifact
```

- Object storage and presigned access are used when OBS is fully configured; otherwise it falls back to local files.
- Local Training Agent claims jobs and runs `wave_train.py`.
- Cloud providers unify `submit`/`status`/`stop` via a registry; sync workers write back Job status and artifacts.
- UI, TaskSpec, executed command, and artifact metadata must use identical parameter semantics.

## Workflows and models

```mermaid
flowchart LR
  Canvas[Workflow canvas] --> Saved[SavedWorkflow]
  Saved --> Validate[validate/run-step/run]
  Validate --> Real[Real handlers]
  Validate --> Sim[Explicit simulated handlers]
```

The workflow editor and execution engine are separated. Model code generation covers only linear blocks mappable to `nn.Sequential`; unknown blocks must never be reported as an arbitrary DAG compiling cleanly.

## Agent

```mermaid
flowchart LR
  Builtin[/agent] --> Router[Conversation Router]
  Router --> Chat[Contextual LLM Chat]
  Router --> Runtime[Skill Runtime]
  External[Codex/Claude/MCP] --> MCP[/api/v1/mcp]
  Runtime --> Gateway[AgentToolGateway]
  MCP --> Gateway
  Gateway --> Policy[scope / tenant / tier]
  Policy --> Services[Application Services]
```

Built-in and external Agents share Skills, the tool gateway, permissions, proposals, and auditing. Training and deployment execution must pass human approval on the web UI. See [agent.md](agent.md) for details.

## Deployment and edition split

- WAVE-cloud: multi-user control plane, cloud providers, public Agent/MCP, and server deployment.
- WAVE-client: local private edition in a separate repository; fixed local storage, local compute, and loopback-only access.
- ONNX Serving: the current real pipeline is single-node CPU Runtime.
- Ascend 310: currently a device POC, not yet merged into the unified release lifecycle.

Sharing code does not mean the two Editions share the same runtime privileges or network boundaries.

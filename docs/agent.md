# WAVE Agent

**English** · [简体中文](i18n/zh-CN/docs/agent.md) · [繁體中文](i18n/zh-TW/docs/agent.md) · [日本語](i18n/ja/docs/agent.md) · [Français](i18n/fr/docs/agent.md) · [Español](i18n/es/docs/agent.md)

WAVE exposes a single user-facing product Agent. The Python package name `vela` is an internal implementation name; `/copilot` and older APIs are kept only for migration compatibility.

## Two entry points, one execution boundary

```mermaid
flowchart LR
  Builtin[WAVE /agent] --> Router[Conversation Router]
  Router --> Chat[Contextual LLM Chat]
  Router --> Runtime[Skill Runtime]
  External[Codex / Claude / MCP] --> MCP[/api/v1/mcp]
  Runtime --> Gateway[AgentToolGateway]
  MCP --> Gateway
  Gateway --> Policy["User / Workspace / Project / scope / tier"]
  Policy --> Services[Application Services]
```

- Skills publishing source: `plugins/wave-agent/skills/*/SKILL.md`; the backend mirror lives at `backend/app/plugins/wave-agent/skills`, and plugin validation requires both sides to match file-for-file.
- Built-in path: `backend/app/vela/runtime.py`.
- External path: Streamable HTTP MCP + workspace-bound PAT.
- Both paths call only `backend/app/services/agent_gateway.py`, with no direct database access or generic executor access.

## Current Skills

| Skill | Result & boundary |
|---|---|
| `wave-build-workflow` | Asks about key variables affecting the DAG and produces a validated, editable workflow marked `draft`; never executes arbitrary generated code |
| `wave-project-overview` | Summarizes project, data, versions, training, models, and deployments while preserving `real`/`simulation`/`poc`/`placeholder` provenance |
| `wave-dataset-audit` | Computes verifiable annotations, classes, splits, empty labels, and anomalous boxes from existing data; unprovable metrics are reported as `not measured` |
| `wave-train-yolo` | Validates immutable version, splits, valid boxes, provider/SKU/balance, and parameters to emit a Tier 2 proposal; creates no resources before approval |
| `wave-monitor-training` | Reads WAVE and provider statuses separately, returning a bounded log tail on demand |
| `wave-publish-onnx` | Accepts only models accessible to the current project that can actually load in production CPU ONNX Runtime, generating a Tier 2 proposal |

Explicit `$skill-name` takes priority; otherwise a configured LLM selects a Skill only under high confidence.
Greetings, general computer-vision questions, capability inquiries, and ambiguous requests enter natural conversation with recent session context; when intent is unclear, it asks one helpful clarifying question first without requiring users to memorize Skill names.
Natural conversation never invokes tools and never claims to have read or modified a project. When no LLM is available, it returns a friendly deterministic explanation; explicit platform requests can still fall back to limited bilingual (Chinese/English) rule-based routing.

## Fixed tool surface

There are currently **16** fixed-schema tools:

- Projects: `projects_list`, `projects_get`, `project_overview`, `workflow_create`
- Data: `datasets_list`, `datasets_get`, `dataset_audit`, `versions_list`
- Training: `training_prepare`, `training_status`, `training_logs`
- Models / Deployment: `models_list`, `models_get`, `deployment_prepare`, `deployment_status`
- Approval lookup: `proposals_get`

There are no tools for proposal approval, shell, arbitrary Python, Docker, generic Executor, or secret reads. List, log, and audit outputs are length-bounded and recursively redacted.
Read-only tools are marked read-only, idempotent, and non-destructive via standard MCP annotations; tools creating drafts or proposals are explicitly marked as write operations so clients can still ask for confirmation.

## API, PAT & LLM

| Path | Purpose |
|---|---|
| `/api/v1/agent/status` | Public-safe status |
| `/api/v1/agent/llm/status` | Configuration completeness; does not prove live connectivity |
| `/api/v1/agent/llm/test` | Sends a real test request to the selected provider/model |
| `/api/v1/agent/sessions*` | Sessions, messages, SSE, history, and approvals |
| `/api/v1/agent/tokens*` | PAT creation, rotation, revocation, and expiration |
| `/api/v1/mcp` | Streamable HTTP MCP |

Plaintext PATs are shown once; the database stores only the digest, prefix, scopes, expiration, and revocation status. Available scopes: `agent:read`, `agent:write`, `training:read`, `training:create`, `deployment:read`, `deployment:create`; any `create` scope also requires `agent:write`.

DeepSeek, Pangu, and OpenAI-compatible providers use isolated backend configurations. `status` indicates only that required fields are present; `test` or a real session is required as connectivity proof. Deterministic fallback never bypasses permissions, parameter validation, or approvals.

## Risk & approval

| Tier | Examples | Behavior |
|---|---|---|
| 0 | Querying projects, datasets, jobs, models | Reads directly after permission check and records trace |
| 1 | Non-billing writes such as creating an editable workflow draft | Requires explicit request, write scope, and audit |
| 2 | Creating training, compute, or deployment services | Emits an exact proposal only; executes idempotently after human approval in web UI |
| 3 | Releasing compute, deleting services, rotating keys | Currently not exposed to Agent/MCP |

Proposals hash canonicalized parameters and scope, and execution state is claimed atomically in the database. Duplicate approvals return the stored result instead of creating duplicate resources; plaintext deployment API keys appear only in the initial execution result. Fake Provider tests verify only the control plane and idempotency protocol, never real paid cloud training.

## Do not conflate the three "Agents"

| Component | Current role |
|---|---|
| WAVE Agent | Natural language, Skills, fixed tools, proposals, and result presentation |
| Training Agent | Claims existing `TrainingJob`, runs the runner, and reports status back |
| Executor | Unmounted historical arbitrary-command POC; device identity, queue, allowlist, and sandbox are not closed |

Executor must remain disabled — and must never be wired into Skills or MCP — until short-lived device credentials, durable command leases, replay protection, command signing/allowlists, container isolation, resource quotas, and full auditing are complete.

## Verification

```powershell
Set-Location backend
python -m pytest tests/test_vela_skills.py tests/test_agent_gateway.py tests/test_wave_agent_e2e.py tests/test_wave_mcp.py -q
Pop-Location
python plugins/wave-agent/scripts/validate_plugin.py
```

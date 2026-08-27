# Prompt 09 — WAVE Agent & MCP

> **Role:** Build the WAVE Agent control plane: the **vela** runtime (skill selection +
> contextual LLM chat + deterministic fallback), the **SkillRegistry** (mirrors
> `plugins/wave-agent/skills`), the **AgentToolGateway** (16 fixed tools, single
> entry for built-in agent, MCP, and REST adapters), **policy tiers + proposals**
> (idempotent human-approved execution), **PATs** (personal access tokens with scopes),
> the **Streamable HTTP MCP** server, LLM providers (DeepSeek / Pangu /
> OpenAI-compatible), recursive redaction, agent sessions/SSE, the legacy LangGraph
> **copilot** (kept for compat), and the `plugins/wave-agent` skill/plugin package
> with its validator. Follow `00-global-conventions.md`.
> **Needs from 01–08:** models (`AgentSession`, `AgentToken`, `AgentTurnTrace`,
> `AgentAuditEvent`, `AgentActionProposal`, `CopilotSession/Message/PendingAction`),
> vela schema tables, `permission_resolver`, jobs/datasets/deploy services (tools
> call them), workflow assistant, realtime emitters, `mcp_runtime_proxy` mount point
> (01). **Exports to:** 10 (agent chat UI, SSE, approval cards, PAT management),
> plugins/ package.

## 1. Deliverables

```
backend/app/
  vela/__init__.py, vela/runtime.py, vela/skills.py, vela/policy.py, vela/llm.py,
       vela/redaction.py, vela/feature.py, vela/mcp_server.py
  services/agent_gateway.py        AgentToolGateway + AgentPrincipal + 16 tools
  services/agent_tokens.py         PAT create/rotate/revoke (plaintext once)
  services/copilot_session.py      legacy copilot session persistence
  services/copilot_tools.py        legacy tool registry (compat)
  routers/copilot.py               /api/v1/agent/* + /api/v1/copilot/* (compat)
  routers/agent_tokens.py          /api/v1/agent/tokens*
  app/agent/*                      experimental agent package (api/context/graph/policy/runner/tools/executor)
  plugins/wave-agent/              skills + .mcp.json + .claude-plugin + .codex-plugin + validate_plugin.py
  tests/test_agent_api.py, test_agent_gateway.py, test_agent_policy.py, test_agent_tokens.py,
       test_wave_agent_e2e.py, test_wave_mcp.py, test_vela_llm.py, test_vela_skills.py,
       test_vela_migration.py, test_copilot_api.py, test_copilot_intent.py, test_copilot_llm.py,
       test_copilot_tools.py
```

## 2. Skills (`vela/skills.py` + `plugins/wave-agent/`)

- `SkillMetadata` parsed from `SKILL.md` frontmatter (name, description) + body
  sections: `## Required context`, `## Stop and ask`, `## Success criteria`
  (lowercase 'c' in 'criteria' — validator enforces).
- `SkillRegistry`: loads from BOTH `backend/app/plugins/wave-agent/skills`
  (validated runtime mirror) and `plugins/wave-agent/skills` (dev source);
  `get_skill(name)`, `list_skills()`, raises `SkillRegistryError` on parse failure.
- The six skills (recreate faithfully):
  1. `wave-build-workflow` — asks about DAG-critical variables; generates validated
     editable DRAFT workflows; never executes arbitrary generated code.
  2. `wave-project-overview` — summarizes project/data/versions/training/models/
     deployments, preserving `real/simulation/poc/placeholder` provenance.
  3. `wave-dataset-audit` — provable annotation/class/split/empty/abnormal-box stats;
     unprovable metrics listed as `not measured`.
  4. `wave-train-yolo` — validates immutable version, split, valid boxes,
     provider/SKU/balance/params; generates a **Tier-2 proposal**; creates nothing
     before approval.
  5. `wave-monitor-training` — reads WAVE + provider status separately, bounded log tail.
  6. `wave-publish-onnx` — accepts only models loadable by production CPU ONNX
     Runtime for the current project; generates Tier-2 proposal.
- Each skill dir: `SKILL.md` + optional `references/*.md` + `agents/openai.yaml`
  (tool/context hints for external agents).
- `plugins/wave-agent/scripts/validate_plugin.py`: validates frontmatter/sections,
  and **byte-equality of skill files between `plugins/` and `backend/app/plugins/`
  mirrors** (mirror check) + plugin manifests (`.claude-plugin/plugin.json`,
  `.codex-plugin/plugin.json`, `.mcp.json`).

## 3. Tool gateway (`services/agent_gateway.py`)

`AgentPrincipal` = identity (user, workspace, scopes, tier). `AgentToolGateway`
exposes EXACTLY these 16 tools (no more):

- projects: `projects_list`, `projects_get`, `project_overview`, `workflow_create`
- data: `datasets_list`, `datasets_get`, `dataset_audit`, `versions_list`
- training: `training_prepare`, `training_status`, `training_logs`
- model/deploy: `models_list`, `models_get`, `deployment_prepare`, `deployment_status`
- approval: `proposals_get`

Rules:
- No shell, no arbitrary Python, no Docker, no generic executor, no secret-read tools.
- List/log/audit outputs are length-bounded and recursively redacted
  (`vela.redaction.redact`).
- Read-only tools marked readonly/idempotent via MCP `annotations`; write tools
  (`workflow_create`, `training_prepare`, `deployment_prepare`) explicitly write-marked.
- Every call: scope check (`require_scopes`), permission resolution (03), tier gate
  (03), audit: `AgentTurnTrace` + `AgentAuditEvent` rows, realtime
  `emit_agent_proposal`/`emit_agent_message` for UI.
- Training/deployment tools do NOT create resources: they compute normalized params +
  scope hash → `AgentActionProposal(status="pending")`; execution happens only after
  `POST /agent/sessions/{id}/approve` by a logged-in web user (Tier 2). Execution is
  **idempotent**: re-approval returns the saved result, never re-creates resources.
- Deployment plaintext keys appear ONLY in the first execution result.

## 4. Policy (`vela/policy.py`)

| Tier | Examples | Behavior |
|---|---|---|
| 0 | query projects/data/jobs/models | direct read after permission, trace recorded |
| 1 | create editable workflow draft (non-paid write) | requires explicit request, write scope, audit |
| 2 | create training/compute/deployment service | proposal only; web human approval; idempotent execute |
| 3 | release compute / delete service / rotate keys | NOT exposed to Agent/MCP at all |

`policy_for(tool_name) -> ApprovalRequirement`; `ToolPolicyError` maps to 403
`{"ok": false, "error": "tool_policy_denied", "data": {...}}`.

## 5. Runtime (`vela/runtime.py`)

Conversation router:
1. Explicit `$skill-name` mention → run that skill.
2. Else if LLM configured → classify + select skill ONLY at high confidence; else
   general chat with recent session context. General chat NEVER calls tools and never
   claims to have read/modified projects.
3. No LLM → deterministic friendly explanation; explicit platform requests route via
   limited zh/en rules (intent keywords).
4. Ambiguous goals → ask ONE useful clarifying question (don't make the user memorize
   skill names).
5. Context builder injects workspace/project permissions; all LLM output passes
   `safe_error_message`/redaction before persisting.
- Sessions/messages persisted (`AgentSession`, `CopilotMessage` reuse for compat);
  SSE streaming via `sse-starlette` for chat responses; history endpoints paginated.

## 6. LLM (`vela/llm.py`)

- `SUPPORTED_PROVIDERS = {"deepseek", "pangu", "openai_compatible"}`; isolated config
  per provider: `vela_llm_provider`, `vela_deepseek_base_url/api_key/model`
  (defaults: `https://api.deepseek.com`, models `deepseek-v4-pro`/`deepseek-v4-flash`),
  `vela_pangu_*` (Pangu/盘古), `vela_openai_compatible_*`.
- `resolve_llm_config(provider, model)` validates server-side model allow-list —
  client-chosen models NOT in the configured list are rejected.
- `VelaLlmClient.chat(messages, ...)` (OpenAI-compatible HTTP), `test_llm(provider,
  model) -> {ok, latency_ms, error?}` for `/agent/llm/test`.
- `/agent/llm/status`: config completeness ONLY (fields present ≠ connectivity);
  `/agent/llm/test`: real request. Deterministic fallback never bypasses permission,
  param validation, or approval.

## 7. MCP server (`vela/mcp_server.py`)

- `create_wave_mcp_runtime() -> (runtime, asgi_app)`: FastMCP/`mcp` SDK Streamable
  HTTP server exposing the SAME 16 tools via the gateway; bound to workspace via PAT
  (Bearer `wave_...` PAT) — `mcp_runtime_proxy` (01) mounts at `/api/v1/mcp`.
- Session manager lifespan entered in `main.py` when `vela_enabled`.
- MCP tool `annotations`: readonly/idempotent on reads; write-marked on create tools.
- No approve/shell/python/docker/executor tools over MCP (same policy as §3).
- `test_wave_mcp.py`: end-to-end MCP handshake + tool call with mock gateway.

## 8. PATs (`services/agent_tokens.py` + `routers/agent_tokens.py`)

- `POST /agent/tokens` → `{plaintext: "wave_" + 32hex, prefix, name, scopes,
  expires_at}` — plaintext shown ONCE; DB stores only `token_hash` (sha256), prefix,
  name, scopes, workspace_id, expires_at, revoked_at, last_used_at.
- `GET /agent/tokens` (no plaintext), `DELETE /agent/tokens/{id}` (revoke),
  `POST /agent/tokens/{id}/rotate` (new plaintext once, old revoked).
- Scopes: `agent:read`, `agent:write`, `training:read`, `training:create`,
  `deployment:read`, `deployment:create`; ANY create scope requires `agent:write` too.
- Token auth middleware: Bearer PAT → principal (workspace binding checked).
- Expiry + revocation enforced on every gateway call; `last_used_at` updated.

## 9. Agent API (`routers/copilot.py` — mounted at `/agent` and `/copilot`)

| Endpoint | Behavior |
|---|---|
| `GET /agent/status` | Public safe status (agent enabled, LLM configured, skills count, MCP mounted). |
| `GET /agent/llm/status` · `GET /agent/llm/models` · `POST /agent/llm/test` | LLM config/completeness/real test. |
| `GET/POST /agent/sessions` · `GET/PATCH/DELETE /agent/sessions/{id}` | Session CRUD (title, archived). |
| `POST /agent/sessions/{id}/messages` | Send message → run runtime → persisted reply. |
| `POST /agent/sessions/{id}/messages/stream` | SSE stream of reply tokens + tool events + proposal cards. |
| `POST /agent/sessions/{id}/approve` | Human approves a pending proposal (idempotent execute). |
| `GET /agent/sessions/{id}/proposals` · `GET /agent/proposals` | Proposal list w/ status/summary. |
| `POST /agent/executor/*` | NOT mounted (executor dormant — keep the router file but never register it). |

## 10. Legacy copilot (keep, deprecated)

`app/copilot/` LangGraph graph: intent node → planner → nodes (chat, dataset, train,
workflow, deploy, model_config, compression) → tool registry; `CopilotPendingAction`
approval flow; SSE streaming; `llm_providers.py`. Mounted at `/copilot` with
`deprecated=True`. All new features go through vela; copilot is compat-only.

## 11. plugins/wave-agent package

- `skills/<skill>/{SKILL.md, references/*.md, agents/openai.yaml}` for the six skills.
- `.mcp.json` (MCP server URL + auth hint), `.claude-plugin/plugin.json`,
  `.codex-plugin/plugin.json`, `README.md`, `assets/icon.png`.
- `scripts/validate_plugin.py` — run in CI: parses every SKILL.md, checks required
  sections, checks mirror byte-equality with `backend/app/plugins/wave-agent/skills`,
  validates plugin manifests JSON. Exit non-zero on any failure.

## 12. Acceptance criteria

1. `python plugins/wave-agent/scripts/validate_plugin.py` passes on a fresh checkout
   (skills + mirrors + manifests).
2. Gateway: all 16 tools callable with correct scopes; `training_prepare` returns a
   proposal (never creates a job); approve → executes once; approve again → same
   result id, no second resource; tool list has no shell/executor/secret tools.
3. Runtime: `$wave-project-overview` route works; ambiguous message → one clarifying
   question; LLM-off mode returns deterministic fallback; general chat never calls tools.
4. MCP: streamable HTTP handshake + `tools/list` returns exactly 16; `tools/call`
   `datasets_list` works with a PAT; write tool over MCP requires scopes.
5. PAT: create → plaintext once; DB contains no plaintext (assert substring absent);
   revoke → 401 on use; rotate works; expiry honored.
6. `POST /agent/llm/test` with a mocked provider returns latency + ok; with unset key
   returns `{ok: false, error: "llm_not_configured"}` — no crash.
7. Tier 3 actions (release/delete/rotate) return `tool_policy_denied` from every
   entry point (agent, MCP, REST).
8. `pytest tests/test_agent_api.py tests/test_agent_gateway.py tests/test_agent_policy.py
   tests/test_agent_tokens.py tests/test_wave_agent_e2e.py tests/test_wave_mcp.py
   tests/test_vela_llm.py tests/test_vela_skills.py tests/test_vela_migration.py
   tests/test_copilot_api.py tests/test_copilot_intent.py tests/test_copilot_llm.py
   tests/test_copilot_tools.py -q` green (the vela migration test must be updated when
   you touch `saved_workflows`-adjacent migrations — see 00 §3 quirks).

## 13. Non-goals

- No autonomous (unapproved) training/deployment creation — Tier 2 approval is a hard rule.
- Executor stays unmounted; no skills for it; no MCP tools for it.
- No multi-tenant LLM key management UI beyond server-side config.

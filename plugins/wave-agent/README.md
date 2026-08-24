# WAVE Agent plugin

WAVE Agent exposes one shared set of computer-vision Skills to Codex, Claude
Code, Cursor-compatible MCP clients, and WAVE's built-in Agent.

The plugin never stores credentials. It connects to the existing WAVE backend
over Streamable HTTP MCP and uses a scoped, revocable WAVE Agent Token.
Read-only tools publish standard MCP `readOnlyHint`/non-destructive annotations
so clients such as Codex can distinguish inspection from proposal or draft writes.

## Local installation

From a checkout of this repository:

```text
codex plugin marketplace add <path-to-WAVE-cloud>
codex /plugins
```

Select **WAVE Agent**, then configure the token in the Codex host environment:

```text
WAVE_AGENT_TOKEN=<one-time-token-from-WAVE-settings>
```

The Codex manifest uses the current direct Streamable HTTP server map with
`url` and `bearer_token_env_var`. Its default URL targets
`http://localhost:5000/api/v1/mcp/`. For a remote WAVE installation, override
the installed `wave` MCP server URL in Codex MCP settings. Never put the token
in Git, plugin files, command transcripts, or issue/PR text.

After installation, validation must include an MCP `initialize`, `tools/list`,
and one authenticated read-only call such as `projects_get`. Static manifest
validation alone does not prove that a WAVE backend or token is reachable.

Claude Code keeps its own tool permission boundary. Interactive sessions can
approve the requested WAVE tool normally; non-interactive checks should allow
only the exact read tool, for example
`--permission-mode dontAsk --allowedTools mcp__plugin_wave-agent_wave__projects_list`.
Do not use a global permission bypass for routine WAVE access.

## Skills

- `$wave-build-workflow`
- `$wave-project-overview`
- `$wave-dataset-audit`
- `$wave-train-yolo`
- `$wave-monitor-training`
- `$wave-publish-onnx`

The workflow Skill asks only for architecture-changing information, provides
scenario advice, and creates a validated editable DAG draft from registered
blocks. Generated custom blocks contain non-executable configuration
placeholders. The read-only Skills call live WAVE services directly. Training
and deployment Skills create proposals; only an authenticated user in the WAVE
UI can approve them. External MCP clients have no approval tool.

`plugins/wave-agent/skills` is the distributable source. The backend image keeps
an embedded runtime mirror under `backend/app/plugins/wave-agent/skills`; plugin
validation requires both trees to match byte-for-byte.

Training preparation verifies the immutable version image snapshot and
annotation readiness. ONNX publication verifies that the stored file can
actually be loaded by WAVE's CPU ONNX Runtime before a proposal is created.

## Capability boundary

WAVE's current persisted ONNX service is a single-machine ONNX Runtime CPU
service. Fake Provider and simulation modes create no paid cloud resources.
An Agent-generated canvas is a draft and may still require a model, data source,
ROI, threshold, or block handler configuration.
PAI, Ascend lifecycle orchestration, and the generic Executor are not exposed
as executable Skills.

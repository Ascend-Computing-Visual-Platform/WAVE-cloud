# WAVE Agent plugin

WAVE Agent exposes one shared set of computer-vision Skills to Codex, Claude
Code, Cursor-compatible MCP clients, and WAVE's built-in Agent.

The plugin never stores credentials. It connects to the existing WAVE backend
over Streamable HTTP MCP and uses a scoped, revocable WAVE Agent Token.

## Local installation

From a checkout of this repository:

```text
codex plugin marketplace add <path-to-WAVE-cloud>
codex /plugins
```

Select **WAVE Agent**, then configure these environment variables in the host:

```text
WAVE_MCP_URL=http://localhost:5000/api/v1/mcp
WAVE_AGENT_TOKEN=<one-time-token-from-WAVE-settings>
```

The default URL already targets a local WAVE backend. Never put the token in
Git, plugin files, command transcripts, or issue/PR text.

## Skills

- `$wave-project-overview`
- `$wave-dataset-audit`
- `$wave-train-yolo`
- `$wave-monitor-training`
- `$wave-publish-onnx`

The read-only Skills call live WAVE services directly. Training and deployment
Skills create proposals; only an authenticated user in the WAVE UI can approve
them. External MCP clients have no approval tool.

Training preparation verifies the immutable version image snapshot and
annotation readiness. ONNX publication verifies that the stored file can
actually be loaded by WAVE's CPU ONNX Runtime before a proposal is created.

## Capability boundary

WAVE's current persisted ONNX service is a single-machine ONNX Runtime CPU
service. Fake Provider and simulation modes create no paid cloud resources.
PAI, Ascend lifecycle orchestration, and the generic Executor are not exposed
as executable Skills.

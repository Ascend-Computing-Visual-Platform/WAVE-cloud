# Prompt 08 — Workflow Engine

> **Role:** Build the workflow subsystem: `SavedWorkflow` persistence (draft/published,
> versioned, soft-delete), the **step-handler engine** (validate / run-step / run with
> explicit real vs. simulation handlers), the **workflow chat assistant** (asks
> clarifying questions, generates validated editable drafts), pipeline templates +
> preview (linear `nn.Sequential` DSL), and workflow runs. Follow
> `00-global-conventions.md`.
> **Needs from 01–07:** model `SavedWorkflow`, `permission_resolver`,
> datasets/versions services (dataset import handlers), TaskSpec + jobs (training
> config handler), model deployment (api_deploy handler), realtime, activity.
> **Exports to:** 09 (agent tool `workflow_create` + assistant reply reuse), 10
> (canvas/editor/run UI, block registry mirrors backend handler registry).

## 1. Deliverables

```
backend/app/
  routers/workflows_api.py        /api/v1/workflows/* (CRUD, chat, publish)
  routers/workflow_runs.py        /api/v1/workflows/{url_slug}/run|run/step|validate
  routers/pipelines.py            /api/v1/pipelines/* (from 05; shared surface)
  services/workflow_engine.py     StepResult/WorkflowRunResult, register_step_handler, handlers
  services/workflow_assistant.py  validate_workflow_draft, build_workflow_assistant_reply, is_workflow_choice_answer
  services/pipeline_config.py     pipeline spec → config normalization
  services/pipeline_templates/    preview.py + __init__ (linear DSL validation)
  models/workflow.py              SavedWorkflow (from 01; refine fields here)
  tests/test_workflow_assistant.py, test_workflow_dataset_integration.py,
       test_pipelines(→ merged), test_editor.py (DSL), plus handler unit tests
```

## 2. Data model — `SavedWorkflow`

`id` (int PK), `workspace_id`, `url_slug` (unique per workspace, slugified from name),
`name`, `description`, `definition_json` (the canvas JSON: nodes with `type`, `params`,
`inputs/outputs` refs; edges), `version` (int, bumped on each save), `status`
(`draft` | `published` | `archived`), `is_draft` bool (assistant-generated drafts),
`folder_id` nullable, `deleted_at` nullable, `created_by`, `created_at`, `updated_at`.

## 3. Endpoint surface

| Endpoint | Behavior |
|---|---|
| `GET /workflows` | List (status filter, search, workspace-scoped). |
| `POST /workflows` | Create/update from `{name, description, definition_json}`; validates via `validate_workflow_draft`; bumps version; returns `{ok, workflow}`. |
| `POST /workflows/chat` | **Assistant:** message in → either a clarifying question (when key DAG variables are missing: dataset source, task type, model, split, provider) or a validated draft workflow + summary. See §4. |
| `GET /workflows/{url_slug}` · `PATCH /workflows/{url_slug}` | Detail incl. definition + version history; update (version bump, draft→published via `POST /publish`). |
| `POST /workflows/{url_slug}` | Full replace (same as create path; keeps slug). |
| `POST /workflows/{url_slug}/publish` | Publish draft (validate first; reject with errors). |
| `DELETE /workflows/{url_slug}` | Soft delete (`deleted_at`) → trash (part 03). |
| `POST /workflows/{url_slug}/validate` | Validate definition: node types known, required params present, refs resolve, types match; returns `{ok, errors: [{node_id, message}], warnings}`. |
| `POST /workflows/{url_slug}/run/step` | Execute ONE step with provided inputs (or from context cache); returns `StepResult {ok, step_type, outputs, source: "real"|"simulation"|"poc"|"placeholder", latency_ms, error?}`. |
| `POST /workflows/{url_slug}/run` | Execute full workflow: resolve inputs (project/dataset refs, literal values), run steps in topological order, collect results; returns `WorkflowRunResult {ok, step_results: [...], artifacts, status}`. |
| `GET /workflows/{url_slug}/runs` (workflow_runs.py) | Run history (persisted rows: run_id, status, step results summary, created_at). |

## 4. Engine (`services/workflow_engine.py`)

```python
@dataclass StepResult: ok, step_type, outputs: dict, source: str, latency_ms, error
@dataclass WorkflowRunResult: ok, step_results: list[StepResult], status, artifacts
def register_step_handler(step_type: str)  # decorator: fn(step_def, inputs, *, _db=None) -> StepResult
```

Handlers to implement (step_type → behavior, source label):

| step_type | behavior | source |
|---|---|---|
| `dataset_import` | Import images/annotations into a target dataset (uses 04 services; bulk path for >1k images) | real |
| `video_stream` | Video source handler: extracts frames → dataset (ffmpeg-free: document needs; implement frame sampling via Pillow/opencv if available, else honest `source: placeholder`) | real/placeholder |
| `api_datasource` | Pull images from an HTTP(S) JSON API (bounded count, timeout) | real |
| `bbox_annotation` | Batch-apply rectangle annotations from config | real |
| `polygon_annotation` / `semseg_annotation` / `keypoint_annotation` | Batch-apply respective shapes (schema supports them; rectangle is the verified one — others real-if-tested else `source: placeholder`) | real/placeholder |
| `auto_annotation` | Run ONNX preview model over images → draft annotations (uses 07 `run_inference`; writes `status=draft` tasks) | real |
| `training_config` | Build TaskSpec + CLI args from block params via `_build_training_task_spec` / `_build_train_cli_args`; creates TrainingJob (05); optional background docker run (`_run_docker_training_background` with file-based stdout + completion tracking) | real |
| `data_augmentation` | Apply augmentation recipe to dataset (04 registry) → new version | real |
| `hyperparameter_tuning` | Grid/random sweep over TrainConfig (bounded trials) — honest: creates N jobs; if sweep engine absent → `source: placeholder` with explanation | placeholder unless built |
| `training_monitor` | Poll job status/logs → metrics summary (05 jobs service) | real |
| `model_export` | Export trained model to onnx/torchscript (05 runner exports / 07 validation) | real |
| `api_deploy` | Create ONNX deployment service (07) | real |
| `edge_deploy` | Edge deployment → explicit `source: placeholder` + reason (not closed) | placeholder |
| `performance_optimize` | Benchmark + latency report on CPU (07) or `placeholder` | real/placeholder |
| `conditional_branch` / `loop` / `parallel` | Control-flow steps: evaluate condition / iterate with bounded max iterations / fan-out-fan-in | real |

Rules:
- Every `StepResult` MUST carry `source`; UI (10) renders a badge. No silent
  simulation — a handler that can't execute returns `ok=False` with
  `source: placeholder` and a clear reason, or `ok=True` with `source: simulation`
  ONLY when the block explicitly declares `simulate: true` in its params.
- `resolve_dataset_path(project, version, format)` shared helper (used by 04/05 too):
  materializes version snapshot to a filesystem path (YOLO/ImageFolder/COCO).
- `_resolve_inputs` / `_resolve_ref(ref, context)` resolve `$ref` syntax:
  `{project: slug}`, `{dataset: id}`, `{version: id}`, `{step: id.output}`.
- Run execution: topological order (DFS with cycle detection → validation error),
  per-step try/except → failed step marks run failed with partial results retained.
- Concurrency guard: one active run per workflow (409 `workflow_run_in_progress`).

## 5. Workflow assistant (`services/workflow_assistant.py`)

- `validate_workflow_draft(definition_json) -> (ok, errors, warnings)` — shared by
  create/update/publish/agent tool.
- `build_workflow_assistant_reply(db, user, message, session) -> dict`:
  1. classify intent: is it a workflow-building request? (keyword + LLM when
     configured — same LLM client as 09's `vela.llm`; deterministic fallback when LLM
     unavailable: rule-based choice answers);
  2. if key variables missing (dataset source, task type, model, split, provider) →
     return ONE clarifying question (single-select options where possible);
  3. else → generate `definition_json` (linear training pipeline blocks:
     data-input → annotation/transform → model-training → model-export → api-deploy,
     with a TrainingPipelineNode carrying the TaskSpec params), validate it, persist as
     `status=draft, is_draft=true` SavedWorkflow, reply with summary + `workflow_id`.
- `is_workflow_choice_answer(message) -> bool` — detects user picking an option.
- Assistant output must state: draft ≠ executed; blocks may be `source: placeholder`.
- No code generation beyond the validated workflow JSON; no arbitrary code execution.

## 6. Pipeline templates & linear DSL (`pipeline_config.py`, `pipeline_templates/`)

- `POST /pipelines/preview`: `{pipeline: {...}, task_spec}` → renders the exact
  training command + dataset layout + expected artifact list (single source of truth
  for "page params → CLI" — reuse 05 `_build_train_cli_args`).
- `POST /pipelines/dry-run`: validate pipeline spec (node types, refs, TaskSpec
  validity) without executing; returns normalized spec + warnings.
- `POST /pipelines/jobs`: pipeline spec → TrainingJob (05).
- DSL: linear `nn.Sequential` only. `editor.py` (04) shares the validator. Reject
  anything non-linear with explicit errors (part of the honesty contract).

## 7. Acceptance criteria

1. Create → validate → run-step → run round-trip on a linear pipeline
   (dataset_import → bbox_annotation → training_config → model_export → api_deploy)
   with a tiny fixture dataset: every step result carries `source`; run persisted.
2. Cycle in definition → validation error listing the cycle nodes; unknown node type
   → error; missing param → error with node_id.
3. `run/step` executes a single step against context; `auto_annotation` writes draft
   annotation tasks (04) with boxes from a fixture ONNX.
4. Assistant: "build a yolo detection training workflow on project X" → one clarifying
   question (dataset/version/split) → after answer → draft workflow created, validated,
   `is_draft=true`, summary returned; LLM-off path works deterministically.
5. `hyperparameter_tuning` without a sweep engine returns `source: placeholder` +
   reason — and the test asserts it does NOT silently create jobs.
6. Preview endpoint output matches `wave_train.py` CLI semantics for the same TaskSpec.
7. `pytest tests/test_workflow_assistant.py tests/test_workflow_dataset_integration.py
   tests/test_editor.py -q` green (plus handler unit tests you add).

## 8. Non-goals

- No arbitrary-code step types; no node-based Python execution.
- No visual DSL compilation beyond linear `nn.Sequential`.
- No workflow scheduler/cron (runs are manual or API-triggered).

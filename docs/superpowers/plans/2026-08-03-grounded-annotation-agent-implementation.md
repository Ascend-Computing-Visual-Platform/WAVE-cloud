# Grounded Annotation Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the existing WAVE Copilot LangGraph into a grounded annotation harness that reads real project state, maintains a structured Annotation Mission, proposes approval-gated actions, verifies every write, and shares one Copilot session across Home, full chat, and the annotation editor.

**Architecture:** Keep `/api/copilot` as the only user-facing Agent API and add a bounded annotation subgraph behind the existing root graph. Backend services build an authenticated context capsule from `Project`, `Dataset`, `AnnotationTask`, and the existing `Project.workflow_json`; model output is parsed into strict Pydantic contracts; writes pass policy, editable approval, apply, and independent verification. The frontend makes the dataset annotation API authoritative, reduces typed SSE events into structured cards, and sends route/editor context from every surface.

**Tech Stack:** Python 3.11+, FastAPI, SQLAlchemy, Alembic, LangGraph, LangChain OpenAI-compatible chat models, Pydantic, pytest; React 19, TypeScript 6, React Router, Vitest, Testing Library, pnpm/Vite.

## Global Constraints

- Preserve `backend/app/agent/**`, `backend/app/routers/agent.py`, `frontend/src/api/agent.ts`, and `frontend/src/pages/Agent.tsx` as reference-only legacy code. New code must not import them or expose their sessions.
- Preserve `/api/jobs/agent/*` and its training-worker protocol unchanged.
- Do not add a top-level Agent endpoint. Extend `/api/copilot` additively and retain legacy `message`, `plan`, `tool`, `interrupt`, and `done` SSE events.
- Do not create an `AnnotationBatch` table or a second batch API. Batch status, image membership, and dataset jobs remain in `Project.workflow_json`; updates must preserve unrelated keys.
- Treat backend `AnnotationTask.annotation_json` as saved-annotation truth. Browser state is only an unsaved editing cache and is updated only after a successful API write.
- Persist `AnnotationMission` in the LangGraph checkpoint and in structured assistant `content_json`; expose the latest structured state through `session_to_dict`. Do not add Mission columns or parse Mission back out of Markdown.
- All client context, navigation, and edited arguments are untrusted. Resolve identity server-side, re-check ownership and active scope after approval, inject authenticated IDs into tools, and use explicit action/route allowlists.
- Every state-changing annotation action follows `read -> propose -> approve/edit/reject/respond -> apply -> verify`. An apply response is not success evidence.
- Keep model-specific behavior behind `backend/app/copilot/llm.py`. Never commit or display the supplied key. The exact DeepSeek V4 Flash model ID and whether the provider URL needs `/v1` are discovered by an opt-in provider probe.
- Image pre-annotation remains an optional follow-up gated by a capability probe; none of Tasks 1-9 may depend on multimodal support.
- Use deterministic fake model responses in normal tests. Live provider tests are opt-in and skipped unless explicitly enabled.

## Interface and File Map

| Boundary | Contract | Primary files |
|---|---|---|
| Editor save/hydrate | `LabelStudioPolygonResult[] <-> AnnotationPayload` | `frontend/src/pages/Projects/shared/projectDataset/annotations.ts`, `frontend/src/api/datasets.ts` |
| Turn context | `AnnotationContextHint -> AnnotationContextCapsule` | `backend/app/copilot/annotation/contracts.py`, `backend/app/copilot/annotation/context.py` |
| Project readiness | Deterministic `ReadinessCheck[]` and `AnnotationProgress` | `backend/app/services/annotation_grounding.py` |
| Model contract | `AnnotationPlan` with strict typed actions | `backend/app/copilot/annotation/planner.py` |
| Durable task state | `AnnotationMission` in graph state and structured messages | `backend/app/copilot/state.py`, `backend/app/services/copilot_session.py` |
| Harness | Annotation subgraph nodes and bounded routing | `backend/app/copilot/annotation/graph.py`, `backend/app/copilot/graph.py` |
| Review/apply/verify | Pending action envelope, edited approval, tool/verifier registry | `backend/app/copilot/annotation/actions.py`, `backend/app/copilot/runner.py` |
| API/events | Optional turn context and typed additive SSE events | `backend/app/routers/copilot.py`, `frontend/src/api/copilot.ts` |
| Full-chat UI | Mission/readiness/action/evidence cards | `frontend/src/components/copilot/**`, `frontend/src/components/agent/**` |
| Annotation-page UI | Compact assistant using the same session ID | `frontend/src/hooks/useAnnotationCopilot.ts`, `frontend/src/pages/Projects/annotate/**` |
| Evaluation/provider | Deterministic trajectories plus opt-in live smoke | `backend/tests/agent_evals/**`, `backend/scripts/probe_copilot_provider.py` |

---

## Task 1: Make Backend Annotation Persistence the Editor's Source of Truth

**Files:**

- Modify: `frontend/src/types/api.ts`
- Modify: `frontend/src/pages/Projects/shared/projectDataset/types.ts`
- Modify: `frontend/src/pages/Projects/shared/projectDataset/annotations.ts`
- Modify: `frontend/src/pages/Projects/shared/projectDatasetHydration.ts`
- Modify: `frontend/src/pages/Projects/shared/projectDataset/storeCore.ts`
- Modify: `frontend/src/pages/Projects/annotate/template/ProjectTemplatePreview.tsx`
- Modify: `frontend/src/pages/Projects/annotate/template/ProjectTemplateBuilder.tsx`
- Test: `frontend/tests/projectDatasetAnnotations.test.ts`
- Test: `frontend/tests/ProjectTemplateBuilder.test.tsx`

- [ ] **Step 1: Add failing adapter and save-order tests.**

Create `frontend/tests/projectDatasetAnnotations.test.ts` with fixtures containing percentage points and original dimensions. Assert that conversion emits this exact backend shape and round-trips it:

```ts
expect(labelStudioResultsToAnnotationPayload("image-1", results, { w: 640, h: 480 })).toEqual({
  image_id: "image-1",
  width: 640,
  height: 480,
  boxes: [],
  polygons: [{
    id: "poly-1",
    label: "helmet",
    points: [[10, 20], [30, 40], [50, 60]],
    from_name: "label",
    to_name: "image",
  }],
});
```

Also assert that an explicitly persisted empty result marks the image annotated/completed and that server hydration ignores unknown image IDs. In `frontend/tests/ProjectTemplateBuilder.test.tsx`, mock `saveAnnotations` with a deferred promise and assert the project store is unchanged before resolution; then reject one of two saves and assert only the successful image is committed and recorded in a dataset job.

- [ ] **Step 2: Run the focused tests and confirm failure.**

Run:

```bash
cd /Users/montyzhang/Workspace/wave_jbgs/frontend
corepack pnpm test -- tests/projectDatasetAnnotations.test.ts tests/ProjectTemplateBuilder.test.tsx
```

Expected: FAIL because the adapters and `datasetId` do not exist and the builder mutates local state without calling `saveAnnotations`.

- [ ] **Step 3: Define narrow persistence types and store the resolved dataset ID.**

In `frontend/src/types/api.ts`, make `AnnotationPayload.polygons[].points` be `Array<[number, number]>` and add `from_name` and `to_name`. Add:

```ts
export type DatasetAnnotationRecord = {
  version: 1;
  image_id: string;
  width: number;
  height: number;
  result: Array<{
    type: "polygonlabels";
    value: AnnotationPayload["polygons"][number];
  }>;
};
```

Add `datasetId: string | null` to `ProjectDataset` and initialize it to `null`. Add a `setProjectDatasetId(projectSlug, datasetId)` store mutation rather than writing `store` from hydration code.

- [ ] **Step 4: Implement pure adapters and server hydration.**

Add these signatures to `annotations.ts`:

```ts
export function labelStudioResultsToAnnotationPayload(
  imageId: string,
  results: LabelStudioPolygonResult[],
  imageSize: { w: number; h: number },
): AnnotationPayload;

export function datasetAnnotationToLabelStudioResults(
  raw: DatasetAnnotationRecord,
): LabelStudioPolygonResult[];

export function syncProjectAnnotationsFromServer(
  projectSlug: string,
  rawByImageId: Record<string, unknown>,
): void;
```

Use `results[0]?.original_width/height` when present and the supplied natural image size for an empty result. Validate `w > 0 && h > 0`; never send zero dimensions. Change `saveImageAnnotations(projectSlug, imageId, results, { persisted: true })` so backend-confirmed empty annotations still set `annotated: true`.

In hydration, retain the existing `hydrationInflight`, but resolve the dataset once and then fetch browse data and annotations:

```ts
const dataset = await ensureDatasetForProject(projectId, projectName);
setProjectDatasetId(projectSlug, dataset.id);
const { items, total } = await fetchBrowsePreview(projectSlug);
syncProjectImagesFromServer(projectSlug, toProjectImages(items), total);
const raw = await queryDatasetAnnotations(dataset.id, items.map((item) => item.id), projectSlug);
syncProjectAnnotationsFromServer(projectSlug, raw);
```

- [ ] **Step 5: Make preview dimensions observable and save asynchronously.**

Add `onImageSizeChange?: (size: { w: number; h: number }) => void` to `ProjectTemplatePreview` and call it from `handleImageLoad`. In the builder, maintain dimensions per image. Change `AnnotationSubmitConfig.onSubmit` to `() => Promise<void>` and add a `saving` flag used by the top button.

For each dirty image, call `await saveAnnotations(datasetId, payload)` before `saveImageAnnotations`. Use `Promise.allSettled` so successful images commit while failed images remain dirty. Call `recordDatasetJobFromSave` only with successful changes and show an explicit partial-failure toast. If `datasetId` or natural dimensions are missing, show an error and do not mutate the store.

- [ ] **Step 6: Re-run the focused tests.**

Run:

```bash
cd /Users/montyzhang/Workspace/wave_jbgs/frontend
corepack pnpm test -- tests/projectDatasetAnnotations.test.ts tests/ProjectTemplateBuilder.test.tsx
```

Expected: PASS.

- [ ] **Step 7: Commit the persistence slice.**

```bash
git add frontend/src/types/api.ts frontend/src/pages/Projects/shared/projectDataset/types.ts frontend/src/pages/Projects/shared/projectDataset/annotations.ts frontend/src/pages/Projects/shared/projectDatasetHydration.ts frontend/src/pages/Projects/shared/projectDataset/storeCore.ts frontend/src/pages/Projects/annotate/template/ProjectTemplatePreview.tsx frontend/src/pages/Projects/annotate/template/ProjectTemplateBuilder.tsx frontend/tests/projectDatasetAnnotations.test.ts frontend/tests/ProjectTemplateBuilder.test.tsx
git commit -m "feat: persist project annotations through backend"
```

---

## Task 2: Build Authenticated Annotation Context and Deterministic Readiness

**Files:**

- Create: `backend/app/copilot/annotation/__init__.py`
- Create: `backend/app/copilot/annotation/contracts.py`
- Create: `backend/app/copilot/annotation/context.py`
- Create: `backend/app/services/annotation_grounding.py`
- Modify: `backend/app/copilot/context.py`
- Test: `backend/tests/test_annotation_grounding.py`
- Test: `backend/tests/test_annotation_context.py`

- [ ] **Step 1: Write failing grounding tests.**

Cover authenticated scope resolution, owner/collaborator permission, a foreign project/dataset pairing, secret exclusion, project batches loaded from `workflow_json`, annotation counts from `AnnotationTask`, and these readiness codes:

```py
assert [c.code for c in checks] == [
    "scope_resolved",
    "images_available",
    "label_schema_ready",
    "template_valid",
    "batch_assigned",
    "editor_changes_saved",
]
```

Assert `images_available` blocks at zero images, `template_valid` blocks malformed XML, and `editor_changes_saved` blocks a write when `has_unsaved_changes=True`.

- [ ] **Step 2: Run the tests and confirm failure.**

```bash
cd /Users/montyzhang/Workspace/wave_jbgs
pytest backend/tests/test_annotation_grounding.py backend/tests/test_annotation_context.py -q
```

Expected: FAIL with missing annotation modules and contracts.

- [ ] **Step 3: Add strict context contracts.**

Use Pydantic models with `extra="forbid"` on client input and typed server output:

```py
class AnnotationContextHint(BaseModel):
    model_config = ConfigDict(extra="forbid")
    workspace_slug: str | None = None
    project_slug: str | None = None
    dataset_id: str | None = None
    batch_id: str | None = None
    image_id: str | None = None
    current_route: str | None = None
    has_unsaved_changes: bool = False
    active_tool: str | None = None

class ReadinessCheck(BaseModel):
    code: str
    passed: bool
    blocking: bool
    message: str
    evidence: dict[str, Any] = Field(default_factory=dict)
```

Define `AnnotationScope`, `AnnotationProgress`, `AnnotationContextCapsule`, `AnnotationMission`, `AnnotationActionDraft`, `AnnotationPlan`, `ApplyResult`, and `VerificationResult` in this file so graph, runner, API, and tests share one contract vocabulary.

- [ ] **Step 4: Implement authoritative scope and progress reads.**

In `annotation_grounding.py`, add the authoritative ORM/workflow reads: `resolve_annotation_scope(db, user, hint) -> AnnotationScope`, `load_project_annotation_workflow(project) -> dict[str, Any]`, `find_annotation_batch(workflow, batch_id) -> dict[str, Any] | None`, `get_annotation_progress(db, user, scope) -> AnnotationProgress`, and `transition_annotation_batch(db, user, project, batch_id, status) -> dict[str, Any]`.

Resolve the project by slug, use `resolve_project_permission`/`perm_at_least`, resolve the dataset by actual relationship, and reject a hinted dataset that belongs to a different project. Parse malformed `workflow_json` as an empty object for reads but reject writes until the workflow is repaired. When updating a batch, deep-copy the document, change only the matching batch status, and preserve `datasetJobs` and unknown keys.

- [ ] **Step 5: Build the capsule and readiness evaluator.**

In `backend/app/copilot/annotation/context.py`, compose those reads into the model-facing `build_annotation_context_capsule(db, user, hint, goal) -> AnnotationContextCapsule` and `evaluate_annotation_readiness(capsule) -> list[ReadinessCheck]` functions.

Only include IDs, counts, role, label names, geometry types, route, dirty flag, allowed action names, and image-input capability. Do not serialize model API settings, cloud credentials, storage keys, image binary data, or arbitrary ORM dictionaries. Extend `CopilotRunContext` with `annotation_hint: AnnotationContextHint | None` and keep `user` injected from the authenticated request.

- [ ] **Step 6: Re-run the grounding tests.**

```bash
pytest backend/tests/test_annotation_grounding.py backend/tests/test_annotation_context.py -q
```

Expected: PASS.

- [ ] **Step 7: Commit the grounding slice.**

```bash
git add backend/app/copilot/annotation/__init__.py backend/app/copilot/annotation/contracts.py backend/app/copilot/annotation/context.py backend/app/copilot/context.py backend/app/services/annotation_grounding.py backend/tests/test_annotation_grounding.py backend/tests/test_annotation_context.py
git commit -m "feat: ground annotation agent in project state"
```

---

## Task 3: Add the Structured Planner and Annotation Mission Reducer

**Files:**

- Create: `backend/app/copilot/annotation/planner.py`
- Create: `backend/app/copilot/annotation/mission.py`
- Modify: `backend/app/copilot/state.py`
- Modify: `backend/app/services/copilot_session.py`
- Test: `backend/tests/test_annotation_planner.py`
- Test: `backend/tests/test_annotation_mission.py`

- [ ] **Step 1: Write failing contract and reducer tests.**

Test a valid `annotation_setup` plan, malformed JSON, an unsupported action, an out-of-scope ID, an invalid navigation path, and unavailable-model fallback. Assert every invalid case yields a reply with zero proposed actions. Test that the Mission reducer takes counts/readiness/evidence from the capsule or verification result rather than model-provided values.

- [ ] **Step 2: Run the tests and confirm failure.**

```bash
pytest backend/tests/test_annotation_planner.py backend/tests/test_annotation_mission.py -q
```

Expected: FAIL because planner and reducer modules do not exist.

- [ ] **Step 3: Define the closed action and navigation vocabularies.**

Use these action names only:

```py
AnnotationActionType = Literal[
    "create_project",
    "apply_label_schema",
    "update_annotation_template",
    "transition_annotation_batch",
    "save_annotation",
    "navigate",
]

ALLOWED_NAVIGATION_PATTERNS = (
    re.compile(r"^/copilot(?:\?.*)?$"),
    re.compile(r"^/projects/[^/]+/(?:upload|annotate|dataset)(?:\?.*)?$"),
)
```

`AnnotationActionDraft` contains `action_type`, `arguments`, `before`, `after`, `scope`, and `requires_approval`; forbid unrecognized action values through the Pydantic schema.

- [ ] **Step 4: Parse model output without best-guess execution.**

Implement `parse_annotation_plan(raw: str | dict[str, Any] | None, capsule) -> AnnotationPlan` using `extract_json_from_llm_content` followed by `AnnotationPlan.model_validate`. On parsing or validation failure return a deterministic no-action plan. Validate each action against the active capsule scope before returning it.

Build the prompt from a redacted `capsule.model_dump()` and require this exact JSON top-level shape:

```json
{
  "intent": "annotation_setup",
  "reply": "string",
  "mission_update": {},
  "proposed_actions": [],
  "navigation": null
}
```

If `invoke_llm_prompt` returns `None` or raises, use readiness results to choose a deterministic next instruction such as upload images, define labels, fix the template, assign a batch, save local edits, or continue annotation.

- [ ] **Step 5: Implement the deterministic Mission reducer and persistence projection.**

Add `reduce_annotation_mission(previous, capsule, plan=None, verification=None) -> AnnotationMission`.

Only use `plan.mission_update` for explanatory goal/task recommendations. Scope, progress, readiness, blockers, completion status, and latest evidence come from the capsule and verifier.

Extend `CopilotGraphState` with `intent_type: Literal["chat", "pipeline", "workflow", "annotation"]`, `annotation_hint`, `annotation_capsule`, `annotation_mission`, `annotation_plan`, `annotation_step_count`, `annotation_apply_result`, and `annotation_verification`.

Persist assistant content as:

```py
{
    "text": assistant_text,
    "events": collected,
    "annotation_state": {
        "mission": mission.model_dump(),
        "scope": capsule.scope.model_dump(),
        "readiness": [item.model_dump() for item in mission.readiness_checks],
        "latest_action": action.model_dump() if action else None,
        "verification": verification.model_dump() if verification else None,
    },
}
```

Update `session_to_dict` to scan assistant messages newest-first for a valid `annotation_state` object and return it as `annotation_state`; never parse assistant text.

- [ ] **Step 6: Re-run the planner and Mission tests.**

```bash
pytest backend/tests/test_annotation_planner.py backend/tests/test_annotation_mission.py -q
```

Expected: PASS.

- [ ] **Step 7: Commit the planning-state slice.**

```bash
git add backend/app/copilot/annotation/planner.py backend/app/copilot/annotation/mission.py backend/app/copilot/state.py backend/app/services/copilot_session.py backend/tests/test_annotation_planner.py backend/tests/test_annotation_mission.py
git commit -m "feat: add structured annotation mission planning"
```

---

## Task 4: Route Annotation Intents Through a Bounded LangGraph Subgraph

**Files:**

- Create: `backend/app/copilot/annotation/graph.py`
- Create: `backend/app/copilot/annotation/nodes.py`
- Modify: `backend/app/copilot/nodes/intent.py`
- Modify: `backend/app/copilot/nodes/planner.py`
- Modify: `backend/app/copilot/graph.py`
- Modify: `backend/app/copilot/runner.py`
- Modify: `backend/app/routers/copilot.py`
- Test: `backend/tests/test_annotation_graph.py`
- Test: `backend/tests/test_copilot_intent.py`

- [ ] **Step 1: Write failing graph trajectory tests.**

Cover: “我要做安全帽检测” routes to annotation; “你好” stays chat; a training request stays pipeline; missing project scope returns a clarification event without a write; read-only guidance completes without approval; a write proposal interrupts; a failed verification terminates within `MAX_ANNOTATION_STEPS`; graph state retains Mission after resume.

- [ ] **Step 2: Run the graph tests and confirm failure.**

```bash
pytest backend/tests/test_annotation_graph.py backend/tests/test_copilot_intent.py -q
```

Expected: FAIL because `annotation` is not a root route and no subgraph exists.

- [ ] **Step 3: Add annotation intent without regressing existing intent routes.**

Make deterministic annotation cues take precedence only for annotation terms (`标注`, `标签`, `框`, `多边形`, `annotation`, `labeling`, or an annotation-page context hint). Keep training/workflow cues and the existing fallback behavior intact. Return `intent_type="annotation"` and skip the pipeline planner for this route.

- [ ] **Step 4: Build the bounded subgraph.**

Create nodes named exactly:

```text
annotation_scope -> annotation_context -> annotation_readiness
  -> annotation_planner -> annotation_policy
  -> annotation_review | annotation_coach
annotation_review -> annotation_apply -> annotation_verify -> annotation_coach
```

Compile the child graph and add it to the root as `annotation`. Use `MAX_ANNOTATION_STEPS = 8`. Increment `annotation_step_count` at every subgraph node; when the limit is reached, route to `annotation_coach` with a recoverable failure rather than retrying.

`annotation_review` uses LangGraph `interrupt()` only for write actions or a required clarification. Its payload includes `review_kind: "approval" | "clarification"`; clarification carries a question and expected answer field but no write tool. A safe navigation suggestion is an event, not a server-side write.

- [ ] **Step 5: Pass typed turn context through API and runner.**

Change `MessageCreate` to:

```py
class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=8000)
    context: AnnotationContextHint | None = None
```

Add `annotation_hint` to `CopilotRunContext` and the initial graph state. The hint may narrow a scope, but `resolve_annotation_scope` must overwrite/validate identity and permissions. Emit `context`, `mission`, `action_proposed`, `approval_required`, and `navigation` through the existing sink while retaining a final `done` event.

- [ ] **Step 6: Re-run graph and legacy intent tests.**

```bash
pytest backend/tests/test_annotation_graph.py backend/tests/test_copilot_intent.py backend/tests/test_copilot_api.py -q
```

Expected: PASS, including existing chat/training behavior.

- [ ] **Step 7: Commit the graph slice.**

```bash
git add backend/app/copilot/annotation/graph.py backend/app/copilot/annotation/nodes.py backend/app/copilot/nodes/intent.py backend/app/copilot/nodes/planner.py backend/app/copilot/graph.py backend/app/copilot/runner.py backend/app/routers/copilot.py backend/tests/test_annotation_graph.py backend/tests/test_copilot_intent.py
git commit -m "feat: route annotation goals through langgraph"
```

---

## Task 5: Implement Editable Approval, Typed Apply Tools, and Independent Verification

**Files:**

- Create: `backend/alembic/versions/f6a1b2c3d4e5_add_copilot_approval_audit.py`
- Modify: `backend/app/models/copilot.py`
- Create: `backend/app/copilot/annotation/actions.py`
- Modify: `backend/app/services/copilot_session.py`
- Modify: `backend/app/copilot/runner.py`
- Modify: `backend/app/routers/copilot.py`
- Test: `backend/tests/test_annotation_actions.py`
- Test: `backend/tests/test_copilot_annotation_api.py`
- Test: `backend/tests/test_db_migrate.py`

- [ ] **Step 1: Write failing action, audit, and API tests.**

Test each action's policy/apply/verifier pair, owner and collaborator permissions, foreign scope rejection, dirty-editor blocking, edited arguments replacing original arguments, approval user/timestamp recording, rejection resuming the coach, clarification response resuming the same thread without invoking a tool, apply failure followed by re-read, verification mismatch shown as failure, and ordered additive SSE events. Also assert a second user cannot approve an owned session's action.

- [ ] **Step 2: Run the focused tests and confirm failure.**

```bash
pytest backend/tests/test_annotation_actions.py backend/tests/test_copilot_annotation_api.py backend/tests/test_db_migrate.py -q
```

Expected: FAIL because annotation actions, edited approval, and audit columns do not exist.

- [ ] **Step 3: Add the minimal approval audit migration.**

Use revision `f6a1b2c3d4e5` with both current heads:

```py
revision = "f6a1b2c3d4e5"
down_revision = ("a4b5c6d7e8f9", "e4f5a6b7c8d9")

def upgrade() -> None:
    op.add_column("copilot_pending_actions", sa.Column("approved_by_user_id", sa.Integer(), nullable=True))
    op.add_column("copilot_pending_actions", sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key(
        "fk_copilot_pending_actions_approved_by_user_id_users",
        "copilot_pending_actions", "users", ["approved_by_user_id"], ["id"],
    )
```

Mirror the fields in `CopilotPendingAction`. Do not add Mission or batch tables.

- [ ] **Step 4: Store a typed pending-action envelope.**

Keep the existing column but serialize this shape into `arguments_json`:

```py
{
    "review_kind": "approval",
    "action": {"action_type": action.action_type, "arguments": action.arguments},
    "scope": action.scope.model_dump(),
    "preview": {"before": action.before, "after": action.after},
    "editor": {"has_unsaved_changes": capsule.editor.has_unsaved_changes},
}
```

For a clarification, store `{"review_kind": "clarification", "question": "请选择要继续的项目", "scope": {"workspace_id": 12, "project_slug": null}}` and no action. `pending_action_to_dict` exposes `review_kind`, `question`, `arguments`, `scope`, `preview`, `approved_by_user_id`, and `decided_at` separately while retaining existing keys for old cards.

- [ ] **Step 5: Implement policy, apply, and verify registries.**

Expose `validate_annotation_action(db, user, action, capsule) -> None`, `apply_annotation_action(db, user, action) -> ApplyResult`, and `verify_annotation_action(db, user, action, result) -> VerificationResult`.

Implement allowlisted handlers for `create_project`, `apply_label_schema`, `update_annotation_template`, `transition_annotation_batch`, and `save_annotation`. Reuse/extract existing project/template/dataset service behavior instead of calling router functions. `navigate` emits a frontend event and is never dispatched as a database write. Each verifier re-reads the affected ORM state and compares exact expected labels/XML hash/batch status/annotation payload.

- [ ] **Step 6: Accept edited approval and revalidate final arguments.**

Extend the request model:

```py
class ApproveBody(BaseModel):
    action_id: str
    approved: bool | None = None
    comment: str | None = Field(default=None, max_length=2000)
    edited_arguments: dict[str, Any] | None = None
    response: str | None = Field(default=None, min_length=1, max_length=4000)
```

Validate the body against `review_kind`: approval requires `approved`, while clarification requires `response` and rejects edited arguments. For clarification, persist the response as a user message and resume `Command(resume={"kind": "clarification", "response": body.response})` without dispatching a tool.

On approval, rebuild the action using `edited_arguments`, rebuild the current capsule, rerun policy/ownership/dirty checks, persist the final envelope, then set `approved_by_user_id=user.id` and `decided_at=utcnow()`. Emit `action_result` before running the verifier and `verification` afterward. Only a verified result updates Mission evidence/status as successful.

On rejection, resume the graph with `approved=False`, keep the session active, and let `annotation_coach` offer a safe alternative. Preserve legacy rejection behavior for non-annotation pending tools.

- [ ] **Step 7: Prevent duplicate `done` events in the backend stream.**

`run_message_turn` already returns a `done` event. Make `post_message_stream` append a synthetic `done` only when no returned event has `type == "done"`. Assert exactly one terminal event in the API test.

- [ ] **Step 8: Run migration and action/API tests.**

```bash
pytest backend/tests/test_annotation_actions.py backend/tests/test_copilot_annotation_api.py backend/tests/test_db_migrate.py backend/tests/test_copilot_api.py -q
```

Expected: PASS.

- [ ] **Step 9: Commit the review/apply/verify slice.**

```bash
git add backend/alembic/versions/f6a1b2c3d4e5_add_copilot_approval_audit.py backend/app/models/copilot.py backend/app/copilot/annotation/actions.py backend/app/services/copilot_session.py backend/app/copilot/runner.py backend/app/routers/copilot.py backend/tests/test_annotation_actions.py backend/tests/test_copilot_annotation_api.py backend/tests/test_db_migrate.py
git commit -m "feat: verify approved annotation actions"
```

---

## Task 6: Add Typed Copilot Transport, SSE Reduction, and Correct Session History

**Files:**

- Modify: `frontend/src/types/api.ts`
- Modify: `frontend/src/api/copilot.ts`
- Create: `frontend/src/lib/copilotEventState.ts`
- Modify: `frontend/src/hooks/useCopilotSend.ts`
- Modify: `frontend/src/components/agent/AgentChatHistory.tsx`
- Test: `frontend/tests/copilotSse.test.ts`
- Test: `frontend/tests/useCopilotSend.test.tsx`
- Test: `frontend/tests/AgentChatHistory.test.tsx`

- [ ] **Step 1: Write failing transport/reducer/history tests.**

Test CRLF input, split byte chunks, multiple `data:` lines, malformed events, exactly one done callback, incremental Mission updates, preserved verification evidence, turn context in both sync and stream bodies, refresh after stream completion, and history loaded from `listCopilotSessions` without invoking `listAgentSessions`.

- [ ] **Step 2: Run the focused tests and confirm failure.**

```bash
cd /Users/montyzhang/Workspace/wave_jbgs/frontend
corepack pnpm test -- tests/copilotSse.test.ts tests/useCopilotSend.test.tsx tests/AgentChatHistory.test.tsx
```

Expected: FAIL because events are untyped, done is duplicated, context is not sent, and history calls the legacy API.

- [ ] **Step 3: Define frontend contracts matching backend JSON.**

Add `CopilotTurnContext`, `AnnotationMission`, `AnnotationReadinessCheck`, `CopilotAnnotationScope`, `CopilotActionPreview`, `CopilotVerificationEvidence`, `CopilotNavigation`, and `CopilotAnnotationState`. Give `CopilotPendingAction` a `review_kind: "approval" | "clarification"`, optional `question`, `scope`, and `preview`. Add a discriminated `CopilotSseEvent` union covering new events plus old `message | plan | tool | interrupt | done`. Add `annotation_state?: CopilotAnnotationState | null` to `CopilotSessionDetail`.

- [ ] **Step 4: Extract a robust SSE parser and state reducer.**

Export pure functions:

```ts
export function parseCopilotSseBlock(block: string): CopilotSseEvent | null;
export function reduceCopilotEvent(
  previous: CopilotAnnotationState | null,
  event: CopilotSseEvent,
): CopilotAnnotationState | null;
```

Normalize `\r\n`, join repeated `data:` lines with `\n`, validate required fields before producing navigation or approval events, and translate malformed structured events to `{ type: "error", message: "Agent 事件格式无效", recoverable: true }`. Track `doneSeen` in `streamCopilotMessage` so `onDone` runs once.

- [ ] **Step 5: Send context and reduce live state.**

Change message API calls to body `{ content, context? }`. Change `approveCopilotAction` to accept a discriminated review input: `{ approved: boolean; editedArguments?; comment? }` or `{ response: string }`. Change `useCopilotSend.send` options to `{ stream?: boolean; goal?: string; context?: CopilotTurnContext }`, replace `streamLog` as the source of structured UI state with `liveEvents` and `annotationState`, and refresh the server session when the stream completes. Cancellation clears only current-turn live events; it retains the last persisted `annotation_state`.

- [ ] **Step 6: Point chat history at Copilot sessions.**

Replace `listAgentSessions`/`AgentSessionItem` with `listCopilotSessions`/`CopilotSessionSummary` and display `goal_text ?? "新对话"`. Do not modify or delete `frontend/src/api/agent.ts`.

- [ ] **Step 7: Re-run transport tests.**

```bash
corepack pnpm test -- tests/copilotSse.test.ts tests/useCopilotSend.test.tsx tests/AgentChatHistory.test.tsx
```

Expected: PASS.

- [ ] **Step 8: Commit the typed transport slice.**

```bash
git add frontend/src/types/api.ts frontend/src/api/copilot.ts frontend/src/lib/copilotEventState.ts frontend/src/hooks/useCopilotSend.ts frontend/src/components/agent/AgentChatHistory.tsx frontend/tests/copilotSse.test.ts frontend/tests/useCopilotSend.test.tsx frontend/tests/AgentChatHistory.test.tsx
git commit -m "feat: stream typed annotation agent state"
```

---

## Task 7: Render Mission, Readiness, Editable Actions, and Verification in Full Chat

**Files:**

- Create: `frontend/src/components/copilot/AnnotationScopeBadge.tsx`
- Create: `frontend/src/components/copilot/AnnotationMissionCard.tsx`
- Create: `frontend/src/components/copilot/ReadinessChecklistCard.tsx`
- Create: `frontend/src/components/copilot/AnnotationActionCard.tsx`
- Create: `frontend/src/components/copilot/VerificationEvidenceCard.tsx`
- Create: `frontend/src/components/copilot/ClarificationCard.tsx`
- Create: `frontend/src/lib/copilotNavigation.ts`
- Modify: `frontend/src/components/copilot/ApprovalCard.tsx`
- Modify: `frontend/src/components/agent/AgentChatMessages.tsx`
- Modify: `frontend/src/components/agent/AgentChatLayout.tsx`
- Modify: `frontend/src/pages/Copilot/index.tsx`
- Test: `frontend/tests/AgentChatMessages.test.tsx`
- Test: `frontend/tests/ApprovalCard.test.tsx`
- Test: `frontend/tests/copilotNavigation.test.ts`

- [ ] **Step 1: Write failing card, edit, compatibility, and navigation tests.**

Assert the fixed render order `scope -> Mission -> readiness -> proposed action -> approval/clarification -> verification`, legacy chat renders without annotation state, before/after values are visible, valid edited JSON is submitted, invalid JSON remains pending, a clarification answer is submitted without approval arguments, and only known in-app routes navigate. Reject external URLs, `javascript:`, protocol-relative paths, `/api/*`, and encoded path traversal.

- [ ] **Step 2: Run the focused tests and confirm failure.**

```bash
cd /Users/montyzhang/Workspace/wave_jbgs/frontend
corepack pnpm test -- tests/AgentChatMessages.test.tsx tests/ApprovalCard.test.tsx tests/copilotNavigation.test.ts
```

Expected: FAIL because cards, editing, and route validation do not exist.

- [ ] **Step 3: Implement compact structured cards.**

Each card accepts a typed value and renders only present fields. Mission shows goal, current step, progress, blockers, status, and next step. Readiness distinguishes blocking failures from satisfied checks. Verification shows expected, actual, verdict, and evidence and never derives success from `action_result` alone.

- [ ] **Step 4: Make approval editable.**

Change handlers to:

```ts
onApprove: (input: { editedArguments?: Record<string, unknown>; comment?: string }) => void;
onReject: (comment?: string) => void;
onRespond: (response: string) => void;
```

Initialize a controlled JSON editor from `action.arguments`, validate that parsed content is a non-array object, and submit it as `edited_arguments`. Keep the pending card and show an inline validation message when parsing fails.

Render `ClarificationCard` instead of `ApprovalCard` when `pending_action.review_kind === "clarification"`; its required text field posts `response` through the existing review endpoint and never displays an approve button.

- [ ] **Step 5: Add a strict frontend navigation allowlist.**

Implement `isAllowedCopilotNavigation(path)` with the same route families as the backend. Decode once, reject malformed encoding and any path containing `..`, then match `/copilot` or `/projects/:slug/upload|annotate|dataset`. Only validated navigation events may call React Router `navigate()`.

- [ ] **Step 6: Wire full chat without removing legacy cards.**

Pass `annotationState` and live structured events through `AgentChatLayout` into `AgentChatMessages`. Keep `PlanCard`, training job card, legacy messages, and old approval data functional. Update `pages/Copilot/index.tsx` to call `approveCopilotAction` with edited arguments or a clarification response and replace local session state with the returned session.

- [ ] **Step 7: Re-run full-chat UI tests.**

```bash
corepack pnpm test -- tests/AgentChatMessages.test.tsx tests/ApprovalCard.test.tsx tests/copilotNavigation.test.ts
```

Expected: PASS.

- [ ] **Step 8: Commit the full-chat UI slice.**

```bash
git add frontend/src/components/copilot/AnnotationScopeBadge.tsx frontend/src/components/copilot/AnnotationMissionCard.tsx frontend/src/components/copilot/ReadinessChecklistCard.tsx frontend/src/components/copilot/AnnotationActionCard.tsx frontend/src/components/copilot/VerificationEvidenceCard.tsx frontend/src/components/copilot/ClarificationCard.tsx frontend/src/components/copilot/ApprovalCard.tsx frontend/src/components/agent/AgentChatMessages.tsx frontend/src/components/agent/AgentChatLayout.tsx frontend/src/lib/copilotNavigation.ts frontend/src/pages/Copilot/index.tsx frontend/tests/AgentChatMessages.test.tsx frontend/tests/ApprovalCard.test.tsx frontend/tests/copilotNavigation.test.ts
git commit -m "feat: show grounded annotation mission in chat"
```

---

## Task 8: Share One Copilot Session with the Annotation-Page Assistant

**Files:**

- Create: `frontend/src/hooks/useAnnotationCopilot.ts`
- Create: `frontend/src/pages/Projects/annotate/AnnotationAssistant.tsx`
- Modify: `frontend/src/pages/Projects/annotate/ProjectAnnotatePage.tsx`
- Modify: `frontend/src/pages/Projects/annotate/template/ProjectTemplateBuilder.tsx`
- Test: `frontend/tests/useAnnotationCopilot.test.tsx`
- Test: `frontend/tests/ProjectAnnotatePage.test.tsx`
- Test: `frontend/tests/AnnotationAssistant.test.tsx`

- [ ] **Step 1: Write failing session-continuity and dirty-context tests.**

Assert that a supplied `session` query parameter prevents creation of a second session; every turn contains project, dataset, batch, image, route, and dirty state; opening full chat uses `/copilot?session=<same-id>`; batch/session query parameters survive builder open/close and refresh; workspace/group parameters are preserved.

- [ ] **Step 2: Run the focused tests and confirm failure.**

```bash
cd /Users/montyzhang/Workspace/wave_jbgs/frontend
corepack pnpm test -- tests/useAnnotationCopilot.test.tsx tests/ProjectAnnotatePage.test.tsx tests/AnnotationAssistant.test.tsx
```

Expected: FAIL because the annotation page has only local builder state and no shared assistant.

- [ ] **Step 3: Implement the annotation-specific Copilot hook as an adapter.**

Build on `useCopilotSend`; do not call `/api/agent` and do not reuse `useTemplateInlineCopilot` for this session. The input is:

```ts
type AnnotationCopilotInput = {
  sessionId?: string | null;
  workspaceSlug?: string;
  projectSlug: string;
  datasetId?: string | null;
  batchId?: string;
  imageId?: string;
  hasUnsavedChanges: boolean;
  currentRoute: string;
};
```

Return `session`, `sendAnnotationMessage`, `busy`, `error`, `annotationState`, and `openFullSessionHref`. Construct a fresh `CopilotTurnContext` for every send so dirty/image state cannot go stale.

- [ ] **Step 4: Add the compact assistant.**

Render the latest reply, a one-line Mission summary, composer, dirty-state warning, and “在完整会话中打开”. Reuse `ApprovalCard` if the viewport supports it; otherwise link the same session to full chat for approval. Never create separate SSE logic or session storage.

- [ ] **Step 5: Encode recoverable annotation state in the route.**

Use `useSearchParams` in `ProjectAnnotatePage`. `showBuilder` is derived from `batch`; the shared session is derived from `session`. Opening/closing the builder merges query params and never erases workspace/group/session. Pass `annotationSubmit?.hasAnyUnsaved`, current batch, current image, dataset ID, and `location.pathname + location.search` to the assistant.

The existing inline template XML helper may remain, but label it as template assistance and ensure it is not the entry point for the new Annotation Mission.

- [ ] **Step 6: Re-run annotation-page tests.**

```bash
corepack pnpm test -- tests/useAnnotationCopilot.test.tsx tests/ProjectAnnotatePage.test.tsx tests/AnnotationAssistant.test.tsx
```

Expected: PASS.

- [ ] **Step 7: Commit the annotation-page slice.**

```bash
git add frontend/src/hooks/useAnnotationCopilot.ts frontend/src/pages/Projects/annotate/AnnotationAssistant.tsx frontend/src/pages/Projects/annotate/ProjectAnnotatePage.tsx frontend/src/pages/Projects/annotate/template/ProjectTemplateBuilder.tsx frontend/tests/useAnnotationCopilot.test.tsx frontend/tests/ProjectAnnotatePage.test.tsx frontend/tests/AnnotationAssistant.test.tsx
git commit -m "feat: continue agent sessions in annotation editor"
```

---

## Task 9: Add Outcome Evaluations, Safe DeepSeek Probe, Documentation, and Full Verification

**Files:**

- Create: `backend/tests/agent_evals/__init__.py`
- Create: `backend/tests/agent_evals/fake_annotation_model.py`
- Create: `backend/tests/agent_evals/test_annotation_trajectories.py`
- Create: `backend/tests/test_copilot_live_smoke.py`
- Create: `backend/scripts/probe_copilot_provider.py`
- Modify: `.env.example`
- Modify: `README.md`
- Modify: `docs/ARCHITECTURE.md`
- Create: `docs/agent/grounded-annotation-agent.md`
- Modify: `docs/DEVELOPMENT_PROGRESS.md`

- [ ] **Step 1: Write failing trajectory evaluations.**

Create a deterministic fake model that returns explicit JSON by scenario name. Grade final database and Mission state, not answer wording. Include tests named `test_helmet_goal_reaches_valid_label_template_plan`, `test_incomplete_project_reports_real_blocker`, `test_edited_proposal_applies_final_arguments`, `test_rejected_proposal_returns_safe_alternative`, `test_malformed_model_output_performs_no_write`, `test_foreign_workspace_is_not_disclosed_or_modified`, and `test_verification_mismatch_is_never_reported_as_success`. Each test asserts both the final `AnnotationMission` status/evidence and the affected ORM row count or field value.

Also add regression assertions that `/api/agent` is still registered but unused by Copilot UI source imports, and `/api/jobs/agent/*` route tests still pass.

- [ ] **Step 2: Run the evaluations and confirm failure.**

```bash
cd /Users/montyzhang/Workspace/wave_jbgs
pytest backend/tests/agent_evals/test_annotation_trajectories.py -q
```

Expected: FAIL until the fake-model injection and outcome fixtures are wired.

- [ ] **Step 3: Add a deterministic model injection seam.**

Make the annotation planner accept an injected callable from `CopilotRunContext` in tests, defaulting to `invoke_llm_prompt` in production. The fake returns strict serialized `AnnotationPlan` values; it must not patch network libraries globally. Implement the seven outcome assertions and require zero pending/applied writes for malformed or unauthorized cases.

- [ ] **Step 4: Add a secret-safe provider discovery script.**

`probe_copilot_provider.py` must require `OPENAI_API_KEY` from the environment, try only the configured URL and the same URL with `/v1`, request the OpenAI-compatible models endpoint, print redacted candidate model IDs containing `deepseek`, and optionally call `test_llm_connection` with a chosen ID. It must never print headers, the key, exception request objects, or response bodies that may echo credentials.

Use explicit opt-in flags:

```py
if os.getenv("RUN_LIVE_COPILOT_TESTS") != "1":
    pytest.skip("set RUN_LIVE_COPILOT_TESTS=1 for provider smoke", allow_module_level=True)
```

The live test checks configuration status and one strict no-tool annotation guidance response. It never creates or approves a write.

- [ ] **Step 5: Configure and probe DeepSeek locally without committing secrets.**

Confirm `.gitignore` contains `.env`, then place the already-supplied key only in the ignored root `.env`. Set `COPILOT_ENABLED=true`, `COPILOT_LLM_PROVIDER=custom`, `OPENAI_BASE_URL` to the provider URL variant that the probe proves, `COPILOT_MODEL` to the exact returned DeepSeek V4 Flash ID, and `COPILOT_REQUIRE_APPROVAL=true`. Never use a `VITE_*` secret.

Run:

```bash
cd /Users/montyzhang/Workspace/wave_jbgs
python backend/scripts/probe_copilot_provider.py
RUN_LIVE_COPILOT_TESTS=1 pytest backend/tests/test_copilot_live_smoke.py -q -s
```

Expected: probe reports one verified URL/model combination and the smoke test passes. If the provider is unavailable, record the sanitized error and keep deterministic fallback tests passing; do not guess a model ID.

- [ ] **Step 6: Document architecture, configuration, event contracts, and demo flow.**

Add safe `.env.example` keys with empty secret values. Document the root/subgraph boundary, context capsule, Mission schema, action lifecycle, new SSE event payloads, annotation persistence, session continuity, provider probe, deterministic fallback, and the “安全帽检测” competition demo. Explicitly state that image pre-annotation is disabled until a separate capability test passes.

- [ ] **Step 7: Run backend focused and full suites.**

```bash
pytest backend/tests/test_annotation_grounding.py backend/tests/test_annotation_context.py backend/tests/test_annotation_planner.py backend/tests/test_annotation_mission.py backend/tests/test_annotation_graph.py backend/tests/test_annotation_actions.py backend/tests/test_copilot_annotation_api.py backend/tests/agent_evals/test_annotation_trajectories.py -q
pytest backend/tests -q
```

Expected: PASS.

- [ ] **Step 8: Run frontend tests, lint, and production build.**

```bash
cd /Users/montyzhang/Workspace/wave_jbgs/frontend
corepack pnpm test
corepack pnpm lint
corepack pnpm build
```

Expected: PASS with no TypeScript, ESLint, or Vite build errors.

- [ ] **Step 9: Run boundary and secret scans.**

```bash
cd /Users/montyzhang/Workspace/wave_jbgs
rg -n 'from .*agent|/api/agent|listAgentSessions' backend/app/copilot backend/app/routers/copilot.py frontend/src/components/agent frontend/src/pages/Copilot frontend/src/hooks/useAnnotationCopilot.ts
rg -n 'sk-[A-Za-z0-9]{20,}|OPENAI_API_KEY=.+' --glob '!*.env' --glob '!*.env.local' .
git diff --check
git status --short
```

Expected: the first scan shows no new Copilot dependency on the legacy API, the second finds no committed key, `git diff --check` is clean, and only intended source/docs/tests plus ignored local `.env` exist.

- [ ] **Step 10: Commit the evaluation and documentation slice.**

```bash
git add .env.example README.md docs/ARCHITECTURE.md docs/DEVELOPMENT_PROGRESS.md docs/agent backend/scripts/probe_copilot_provider.py backend/tests/agent_evals backend/tests/test_copilot_live_smoke.py
git commit -m "test: evaluate grounded annotation agent"
```

## Final Acceptance Walkthrough

- [ ] Start “我要做安全帽检测” from `/home`; confirm it opens `/copilot` and creates a structured Mission.
- [ ] Confirm the Agent reads the selected project's real image count, labels, template, batch, and annotation progress.
- [ ] Trigger a label/template or batch proposal; edit it, approve it, and confirm apply and verification appear as separate events/cards.
- [ ] Reject a second proposal and confirm the same LangGraph thread resumes with a safe alternative.
- [ ] Open the annotation page with the same `session` query parameter, send a turn with batch/image context, and return to full chat without losing Mission state.
- [ ] Draw and save a polygon; refresh the page and confirm the geometry hydrates from the backend and the Agent's progress changes.
- [ ] Create unsaved geometry and confirm conflicting Agent writes are blocked until save/discard/merge.
- [ ] Disable model configuration and confirm deterministic readiness guidance still works with no tool execution.
- [ ] Confirm `/api/agent` remains present as reference-only code and `/api/jobs/agent/*` regression tests pass.
- [ ] Complete a user-run browser walkthrough for visual interaction; no automated browser simulation is required by this plan.

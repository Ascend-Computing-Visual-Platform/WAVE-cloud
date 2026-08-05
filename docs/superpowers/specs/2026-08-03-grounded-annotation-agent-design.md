# Grounded Annotation Agent Design

**Date:** 2026-08-03

**Status:** Approved design

**Product surface:** WAVE Agent (`/home` and `/copilot`)
**Runtime:** Existing FastAPI + LangGraph Copilot stack

## 1. Purpose

Build a competition-ready WAVE Agent that guides a user from a natural-language computer-vision goal to a usable annotation workflow. The primary demonstration starts with a request such as “我要做安全帽检测” and helps the user locate or create the right project, prepare data, define labels, configure an annotation template, enter the annotation workspace, answer annotation questions, and verify progress.

The feature is a grounded agent rather than a generic chatbot: it reads real platform state, proposes explicit changes, waits for human approval, applies changes through typed tools, and verifies the resulting state before claiming success.

## 2. Binding decisions

1. The user-facing product remains **WAVE Agent**. The homepage Agent entry and the full conversation page remain the primary surfaces.
2. The implementation extends the existing `backend/app/copilot/` LangGraph, session, approval, SSE, and persistence stack.
3. Annotation behavior is isolated in an annotation subgraph. It does not turn the root Copilot graph into one large node.
4. The experimental `/api/agent` implementation is retained unchanged as reference material during this project. New code must not depend on it, extend it, or expose its sessions in the new Agent UI.
5. `/api/jobs/agent/*` is a separate Training Agent protocol and remains in scope only as an existing downstream system; it must not be removed or renamed.
6. Every state-changing operation requires an explicit review surface. The user can approve, edit, reject, or answer a clarification request.
7. DeepSeek V4 Flash is the initial model through the existing OpenAI-compatible custom provider. Model-specific behavior must remain behind the current LLM abstraction.
8. Image-based automatic boxes or polygons are optional. They are enabled only after a capability probe demonstrates stable image-input support and never block the core delivery.

## 3. Goals and non-goals

### Goals

- Guide a new user through an end-to-end annotation setup from natural language.
- Ground every answer in the current workspace, project, dataset, batch, template, and annotation progress.
- Maintain a durable, structured Annotation Mission alongside the conversation.
- Offer safe, typed actions for label schemas, templates, workflow transitions, and navigation.
- Reuse one session across the homepage, full conversation page, and annotation-page assistant.
- Make the Agent observable and testable through structured events, traces, and outcome-based evaluations.
- Make backend annotation data the shared source of truth so the Agent can verify work completed in the UI.

### Non-goals

- Rebuilding or repairing the experimental `/api/agent` and Executor POC.
- Removing legacy Agent code in this delivery.
- Autonomous writes without review.
- Automatic upload of local user files through chat.
- Making image pre-annotation a required feature.
- Replacing the existing training runner, Training Agent, cloud provider, or deployment systems.
- Introducing a general-purpose multi-agent framework when a bounded annotation subgraph is sufficient.

## 4. Existing-system assessment

The current product already has a mature Copilot path:

- `/home` presents WAVE Agent and starts a Copilot session.
- `/copilot` renders the full chat experience.
- `/api/copilot` provides session CRUD, message turns, SSE events, LLM status, approval, and resume.
- `backend/app/copilot/` provides LangGraph state, checkpointing, nodes, tools, and runner behavior.
- The annotation template editor already has an inline Copilot entry tied to a Copilot session.

The experimental `/api/agent` contains real scaffolding but is not a usable Agent runtime. Its LLM configuration is disconnected, its graph does not invoke an LLM, its old frontend page is not routed, and its proposal/Executor path is an incomplete POC. It remains reference-only per the binding decision above.

The most important annotation gap is data authority. The current project annotation editor keeps working annotations in the frontend project store and does not consistently persist them through the backend dataset annotation API. The new Agent cannot verify annotation progress until this gap is closed.

## 5. Architecture

```mermaid
flowchart LR
  UI[Home / Full chat / Annotation assistant]
  API[/api/copilot]
  Root[Copilot root graph]
  Context[Context capsule builder]
  Router[Intent and scope router]
  Annotation[Annotation subgraph]
  Read[Read tools]
  Propose[Action proposal]
  Approval[Edit / approve / reject / respond]
  Apply[Apply tools]
  Verify[State verification]
  Mission[Annotation Mission]
  DB[(Platform database)]

  UI --> API --> Root --> Context --> Router
  Router --> Annotation
  Annotation --> Read --> DB
  Read --> Propose --> Approval --> Apply --> DB
  Apply --> Verify --> DB
  Verify --> Mission --> API --> UI
```

The root graph continues to handle general chat, workflow, and training intents. A new annotation route delegates to the annotation subgraph. The subgraph has per-invocation internal state while inheriting the parent thread checkpoint so an interrupted action can resume safely without creating a second session system.

## 6. Grounded Action Loop

Every annotation turn follows the same harness contract:

1. **Understand** — classify the goal and resolve the active workspace/project scope.
2. **Read** — load a minimal context capsule from authoritative services.
3. **Assess** — compute deterministic readiness checks and identify blockers.
4. **Plan** — generate a concise response and zero or more typed action drafts.
5. **Review** — interrupt for user approval when an action changes state.
6. **Apply** — execute only the approved or edited action arguments.
7. **Verify** — re-read the affected resources and compare expected versus actual state.
8. **Coach** — update the Annotation Mission and recommend the next useful step.

The Agent may claim an action succeeded only after step 7 produces matching evidence.

## 7. Context capsule

The model receives a compact, high-signal context object built for each turn. It must not receive unrestricted database dumps or rely only on conversational memory.

```text
AnnotationContextCapsule
  identity
    workspace_id
    user_role
  scope
    project_slug
    dataset_id
    batch_id
    image_id
    current_route
  task
    task_type
    user_goal
  data
    image_count
    annotation_counts
    batch_status
  schema
    template_version
    label_names
    geometry_types
  editor
    has_unsaved_changes
    active_tool
  capabilities
    allowed_read_tools
    allowed_write_tools
    image_input_available
```

User identity and ownership are injected by server-side context. They are never accepted as model-controlled tool arguments.

## 8. Annotation Mission

Each annotation-oriented session maintains a structured artifact in graph/session state:

```text
AnnotationMission
  goal
  task_type
  scope
  label_schema
  readiness_checks[]
  progress
  blockers[]
  current_step
  next_recommended_step
  latest_evidence[]
  status: planning | ready | annotating | blocked | completed
```

The Mission is rendered as a card in chat and can be refreshed from backend state. It is not free-form model memory: deterministic fields such as counts, identifiers, readiness, and completion status come from tools. The model may propose explanatory text and recommendations but cannot invent evidence.

## 9. Annotation subgraph

The subgraph contains focused nodes with narrow contracts:

- `annotation_scope`: resolve or request the workspace, project, dataset, and batch.
- `annotation_context`: build the context capsule.
- `annotation_readiness`: run deterministic checks for images, label schema, template validity, batch assignment, and unsaved work.
- `annotation_planner`: use the LLM to produce a structured response and action drafts.
- `annotation_policy`: validate action type, scope, ownership, risk, and preconditions.
- `annotation_review`: interrupt when user input or approval is required.
- `annotation_apply`: call one approved typed write tool.
- `annotation_verify`: re-read affected state and produce evidence.
- `annotation_coach`: update the Mission and final response.

The graph has an explicit maximum number of steps. A failed apply or verification mismatch routes to `annotation_coach` with a recoverable failure, not back into an unbounded retry loop.

## 10. Tool model

Tools are divided into four capability layers.

### Read

Examples:

- Resolve workspace/project/dataset scope.
- Read project summary and current route.
- Read dataset and batch image counts.
- Read the label template and supported geometry types.
- Read annotation status and progress.
- Read the current user's allowed operations.

Read tools do not require approval but must enforce tenant ownership.

### Propose

Examples:

- Draft a new project with an explicit name and task type when no suitable project exists.
- Draft a label schema.
- Draft a template update.
- Draft a batch assignment or workflow transition.
- Draft a navigation action, including opening the upload page when data is missing.
- Draft a candidate annotation only when image input is supported.

Proposal tools return typed before/after previews and perform no write.

### Apply

Examples:

- Create an approved project from the reviewed name and task type.
- Update a project annotation template.
- Apply an approved label schema.
- Move a batch into the annotating state.
- Save or merge approved annotation data.

Apply tools require an approval interrupt. Approval records include action type, resource scope, before/after summary, edited arguments, and the approving user.

### Verify

Each apply tool has a corresponding verifier that re-reads the affected resource and returns machine-checkable evidence. Verification is separate from the apply result so “request accepted” cannot be mistaken for “state changed.”

## 11. Structured model contract

DeepSeek output is parsed into a strict schema:

```json
{
  "intent": "annotation_setup",
  "reply": "string",
  "mission_update": {},
  "proposed_actions": [],
  "navigation": null
}
```

Unknown fields are ignored only when safe. Invalid required fields, malformed JSON, unsupported actions, or arguments outside the active scope cause a no-action response. The Agent never attempts to repair malformed output by executing a best guess.

The existing LLM abstraction remains the only model gateway. Environment configuration uses:

```env
COPILOT_ENABLED=true
COPILOT_LLM_PROVIDER=custom
OPENAI_API_KEY=<local-secret>
OPENAI_BASE_URL=https://oapi.obdo.cc
COPILOT_MODEL=<verified-deepseek-v4-flash-model-id>
COPILOT_REQUIRE_APPROVAL=true
```

The implementation phase probes the provider to determine the exact model identifier and whether the base URL requires `/v1`. Neither value is guessed or embedded in production source. The API key is stored only in an ignored local `.env`, never in a `VITE_*` variable, response, trace, or committed file.

## 12. UI design

### Homepage

The existing WAVE Agent composer remains the starting point. Starting a request creates a Copilot session and opens the full conversation. Example prompts include annotation-oriented goals.

### Full conversation

The `/copilot` route remains the canonical session view. It adds:

- Annotation Mission card.
- Context scope badge showing the active project and batch.
- Readiness checklist.
- Action preview with before/after values.
- Edit, approve, reject, and answer controls.
- Verification evidence and next-step navigation.

### Annotation page

The annotation page exposes a compact assistant tied to the same session ID. It sends route, project, batch, image, and unsaved-change context with each turn. It can open the full session without losing the Mission.

Navigation is an explicit structured UI event. The model proposes a known application route; the frontend validates it against a route allowlist before navigating.

When image data is missing, the Agent can navigate to the existing upload page and explain the required input, but the user selects and submits local files through the normal upload UI. The Agent never receives arbitrary local filesystem access through chat.

## 13. Annotation persistence

The backend dataset annotation API becomes the authoritative persistence boundary.

- The editor may keep unsaved working geometry locally for responsiveness.
- Saving calls the backend annotation API and updates the local project store only after success.
- Hydration reads backend annotations into editor-compatible geometry.
- The Agent reads progress from backend state, not from browser-only storage.
- Existing unsaved changes block Agent writes to the same template or annotation scope until the user saves, discards, or explicitly merges them.

This work is required for grounded verification and is part of the Agent delivery, not an unrelated annotation refactor.

## 14. Events and API compatibility

No new top-level Agent API is introduced. Existing `/api/copilot` endpoints are extended compatibly with new event payloads:

- `context` — resolved annotation scope and readiness summary.
- `mission` — full or incremental Mission update.
- `action_proposed` — typed before/after action preview.
- `approval_required` — interrupt metadata and allowed decisions.
- `action_result` — apply result without success claim.
- `verification` — expected/actual evidence and final verdict.
- `navigation` — allowlisted route suggestion.
- `error` — sanitized recoverable failure.

The server continues to persist user and assistant messages. Structured Mission and action state live in graph/session state and approval records, not inside Markdown that must later be parsed.

## 15. Safety and error handling

- Model timeout, rate limit, provider failure, or invalid structured output produces no tool execution.
- Tool ownership checks use authenticated server context.
- All writes are typed, allowlisted, scope-checked, and approved.
- A write failure is recorded as failure and followed by a state re-read.
- A verification mismatch is visible to the user and cannot be converted into a success statement by the model.
- Unsaved editor changes block conflicting Agent writes.
- Agent loops have step limits and cancellation support.
- LLM errors, logs, traces, SSE events, and API responses redact secrets and sensitive tool arguments.
- When the model is unavailable, deterministic context and readiness checks still provide rule-based next-step guidance.

## 16. Optional image pre-annotation

Image pre-annotation is added only if a provider capability probe and contract tests show stable image input and structured geometry output.

When enabled:

- The model receives a bounded image reference and the active label schema.
- Output is treated as an untrusted candidate overlay.
- Candidates render differently from saved annotations.
- The user can remove, edit, accept, or reject candidates.
- Accepted candidates enter the normal unsaved editor state and still require an explicit save.

Failure or lack of multimodal support leaves the rest of the Agent fully functional.

## 17. Testing and evaluation

### Backend unit tests

- Context capsule selection and secret exclusion.
- Annotation intent and scope routing.
- Readiness checks.
- Structured model output parsing.
- Action policy, ownership, and tool argument injection.
- Apply/verify separation and mismatch behavior.
- Mission state reduction.

### Graph tests

- General chat remains outside the annotation subgraph.
- Missing scope produces a clarification interrupt.
- Read-only guidance completes without approval.
- Proposed writes support edit, approve, reject, and resume.
- A resumed run retains thread and Mission state.
- Failures terminate within the maximum step count.

### API tests

- Home, full chat, and annotation assistant share a Copilot session.
- SSE events are ordered and backward compatible.
- Approval decisions are owner-scoped.
- Errors and status endpoints expose no key.

### Frontend tests

- Mission, readiness, context, action, and evidence cards.
- Edited action submission.
- Navigation allowlist.
- Unsaved-change protection.
- Session continuity across surfaces.

### Agent evaluation suite

The evaluation harness records the full trajectory and grades the final environment state. Core scenarios include:

1. Start from “我要做安全帽检测” and reach a valid label/template plan.
2. Resume an existing project with incomplete setup and identify the true blocker.
3. Edit an Agent proposal before applying it.
4. Reject a proposal and receive a safe alternative.
5. Recover from malformed model output without any write.
6. Prevent access to another user's workspace or dataset.
7. Detect a failed write or verification mismatch instead of claiming success.

Common CI uses a deterministic fake chat model. A separate opt-in smoke test checks DeepSeek V4 Flash connectivity and one real annotation-guidance response.

## 18. Acceptance criteria

The delivery is accepted when:

- A user can start an annotation goal from `/home` and continue it in `/copilot`.
- The Agent reads real project state and shows an Annotation Mission.
- It can guide label/template setup and propose at least one meaningful state change.
- The change can be edited, approved, rejected, and resumed through LangGraph persistence.
- Approved changes are verified by re-reading backend state.
- The annotation page can continue the same session with project/batch context.
- Saved annotations are available to backend progress queries.
- Model failures, invalid output, and permission failures cause no unauthorized writes.
- Legacy `/api/agent` remains present but unused by the new implementation.
- `/api/jobs/agent/*` continues to work unchanged.
- Backend tests pass, frontend lint/tests/build pass, Agent eval scenarios pass, and the opt-in DeepSeek smoke test succeeds with a local secret.

## 19. Delivery boundaries

Implementation should proceed in small test-driven slices:

1. Establish authoritative annotation persistence.
2. Add context capsule and deterministic readiness services.
3. Add Mission state and annotation subgraph routing.
4. Add structured planning and typed read/propose tools.
5. Add approval-gated apply and verification tools.
6. Add Mission/action/evidence UI across full chat and annotation page.
7. Add evaluation scenarios and live provider smoke test.
8. Update architecture, Copilot, configuration, frontend, and progress documentation.

The detailed implementation plan is written only after this design document is reviewed and approved.

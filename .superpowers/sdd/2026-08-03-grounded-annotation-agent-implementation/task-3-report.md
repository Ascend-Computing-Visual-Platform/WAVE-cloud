# Task 3 — Structured Planner and Annotation Mission Reducer

## Delivered

- Added strict, no-best-guess annotation plan parsing and LLM planning in
  `backend/app/copilot/annotation/planner.py`.
- Added deterministic Mission reduction in
  `backend/app/copilot/annotation/mission.py`; only explanatory goal/task
  recommendations come from model output. Scope, readiness, progress,
  blockers, completion and evidence come from the authenticated capsule or
  verification result.
- Closed action vocabulary with Pydantic `Literal` types, required draft/plan
  fields and `extra="forbid"` contracts.
- Extended LangGraph state with the requested annotation fields, without any
  Mission database schema change.
- Added structured assistant-content serialization and newest-valid-assistant
  `annotation_state` projection in session responses. Assistant text is never
  parsed.
- Added focused planner and Mission tests.

## TDD evidence

### RED

Command:

```sh
backend/.venv/bin/pytest backend/tests/test_annotation_planner.py backend/tests/test_annotation_mission.py -q
```

Result before implementation: collection failed with
`ModuleNotFoundError: No module named 'app.copilot.annotation.planner'` and
`ModuleNotFoundError: No module named 'app.copilot.annotation.mission'`.

### GREEN

Command:

```sh
backend/.venv/bin/pytest backend/tests/test_annotation_planner.py backend/tests/test_annotation_mission.py -q
```

Result: `11 passed, 3 warnings in 0.36s`.

Coverage includes valid `annotation_setup`, malformed JSON, unsupported action,
unknown action field, foreign scope, invalid navigation, unavailable LLM,
capsule-over-model Mission values, verifier evidence, content serialization and
newest structured session projection.

### Full backend suite

Command:

```sh
backend/.venv/bin/pytest backend/tests -q
```

Result: `457 passed, 422 warnings in 108.55s (0:01:48)`.

## Self-review

- `git diff --check` passed.
- No database model or migration changed.
- No legacy `Agent` or training `Agent` code changed.
- No annotation write route or executor was introduced; plans remain drafts.

## Concerns

- Existing suite warnings remain, including the pre-existing Pydantic warning
  that `AnnotationContextCapsule.schema` shadows `BaseModel.schema`, and
  third-party deprecation warnings. No new test failures occurred.

## Fix round 1 — approval and argument-scope hardening

### RED

Command:

```sh
backend/.venv/bin/pytest backend/tests/test_annotation_planner.py -q
```

Result: `3 failed, 7 passed, 3 warnings in 0.37s`.

The failing tests demonstrated that the parser accepted a `save_annotation`
draft with `requires_approval: false`, an unknown `target_dataset_id` alias,
and a nested foreign `annotation.image_id`.

### GREEN

Command:

```sh
backend/.venv/bin/pytest backend/tests/test_annotation_planner.py backend/tests/test_annotation_mission.py -q
```

Result: `14 passed, 3 warnings in 0.39s`.

The planner now rejects write drafts without approval and uses a strict,
per-action flat argument schema with required resource IDs, type checks and
scope matching. Unknown aliases and nested payloads are rejected as no-action
plans. No executor or write route was added.

### Diff check

Command:

```sh
git diff --check
```

Result: exit 0 with no output.

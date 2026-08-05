"""Shared, serialisable contracts for the grounded annotation Copilot path."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


AnnotationActionType = Literal[
    "create_project",
    "apply_label_schema",
    "update_annotation_template",
    "transition_annotation_batch",
    "save_annotation",
    "navigate",
]


class AnnotationContextHint(BaseModel):
    """Untrusted UI scope hint; server code resolves every identifier again."""

    model_config = ConfigDict(extra="forbid")

    workspace_slug: str | None = None
    project_slug: str | None = None
    dataset_id: str | None = None
    batch_id: str | None = None
    image_id: str | None = None
    current_route: str | None = None
    has_unsaved_changes: bool = False
    active_tool: str | None = None


class AnnotationScope(BaseModel):
    model_config = ConfigDict(extra="forbid")

    workspace_id: int | None = None
    workspace_slug: str | None = None
    project_id: int | None = None
    project_slug: str | None = None
    dataset_id: str | None = None
    batch_id: str | None = None
    image_id: str | None = None
    user_role: str | None = None


class AnnotationProgress(BaseModel):
    image_count: int = 0
    completed_count: int = 0
    in_progress_count: int = 0
    pending_count: int = 0
    skipped_count: int = 0
    annotation_count: int = 0
    batch_status: str | None = None


class AnnotationIdentity(BaseModel):
    user_id: int
    user_role: str | None = None
    workspace_id: int | None = None


class AnnotationTaskContext(BaseModel):
    task_type: str | None = None
    user_goal: str


class AnnotationDataContext(BaseModel):
    image_count: int = 0
    annotation_counts: AnnotationProgress = Field(default_factory=AnnotationProgress)
    batch_status: str | None = None


class AnnotationSchemaContext(BaseModel):
    template_version: int = 1
    label_names: list[str] = Field(default_factory=list)
    geometry_types: list[str] = Field(default_factory=list)
    template_valid: bool = False


class AnnotationEditorContext(BaseModel):
    current_route: str | None = None
    has_unsaved_changes: bool = False
    active_tool: str | None = None


class AnnotationCapabilities(BaseModel):
    allowed_read_tools: list[str] = Field(default_factory=list)
    allowed_write_tools: list[str] = Field(default_factory=list)
    image_input_available: bool = False


class AnnotationContextCapsule(BaseModel):
    identity: AnnotationIdentity
    scope: AnnotationScope
    task: AnnotationTaskContext
    data: AnnotationDataContext
    schema: AnnotationSchemaContext
    editor: AnnotationEditorContext
    capabilities: AnnotationCapabilities


class ReadinessCheck(BaseModel):
    code: str
    passed: bool
    blocking: bool
    message: str
    evidence: dict[str, Any] = Field(default_factory=dict)


class AnnotationMission(BaseModel):
    goal: str = ""
    task_type: str | None = None
    scope: AnnotationScope = Field(default_factory=AnnotationScope)
    label_schema: dict[str, Any] = Field(default_factory=dict)
    readiness_checks: list[ReadinessCheck] = Field(default_factory=list)
    progress: AnnotationProgress = Field(default_factory=AnnotationProgress)
    blockers: list[str] = Field(default_factory=list)
    current_step: str = "scope"
    next_recommended_step: str | None = None
    latest_evidence: list[dict[str, Any]] = Field(default_factory=list)
    status: Literal["planning", "ready", "annotating", "blocked", "completed"] = "planning"


class AnnotationActionDraft(BaseModel):
    """A proposed, never-yet-executed annotation operation.

    The planner only has this deliberately small vocabulary.  Keeping this
    contract closed prevents an LLM response from inventing an executable
    operation that has not been explicitly designed and reviewed.
    """

    model_config = ConfigDict(extra="forbid")

    action_type: AnnotationActionType
    arguments: dict[str, Any]
    before: dict[str, Any]
    after: dict[str, Any]
    scope: AnnotationScope
    requires_approval: bool


class AnnotationPlan(BaseModel):
    """Strict structured output from the annotation planner."""

    model_config = ConfigDict(extra="forbid")

    intent: Literal["annotation_setup"]
    reply: str
    mission_update: dict[str, Any]
    proposed_actions: list[AnnotationActionDraft]
    navigation: dict[str, str] | None


class ApplyResult(BaseModel):
    action_type: AnnotationActionType
    changed: bool
    detail: dict[str, Any] = Field(default_factory=dict)


class VerificationResult(BaseModel):
    action_type: AnnotationActionType
    verified: bool
    expected: dict[str, Any] = Field(default_factory=dict)
    actual: dict[str, Any] = Field(default_factory=dict)
    evidence: list[dict[str, Any]] = Field(default_factory=list)

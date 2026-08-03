"""Shared, serialisable contracts for the grounded annotation Copilot path."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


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
    action_type: str
    arguments: dict[str, Any] = Field(default_factory=dict)
    before: dict[str, Any] = Field(default_factory=dict)
    after: dict[str, Any] = Field(default_factory=dict)


class AnnotationPlan(BaseModel):
    intent: str
    reply: str
    mission_update: dict[str, Any] = Field(default_factory=dict)
    proposed_actions: list[AnnotationActionDraft] = Field(default_factory=list)
    navigation: dict[str, str] | None = None


class ApplyResult(BaseModel):
    action_type: str
    changed: bool
    detail: dict[str, Any] = Field(default_factory=dict)


class VerificationResult(BaseModel):
    action_type: str
    verified: bool
    expected: dict[str, Any] = Field(default_factory=dict)
    actual: dict[str, Any] = Field(default_factory=dict)
    evidence: list[dict[str, Any]] = Field(default_factory=list)

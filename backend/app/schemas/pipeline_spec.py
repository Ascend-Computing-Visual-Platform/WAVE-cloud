from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


PipelineStatus = Literal["preview", "queued", "running", "succeeded", "failed"]
PipelineStepStatus = Literal["pending", "running", "succeeded", "failed", "skipped"]


class PipelineArtifact(BaseModel):
    name: str
    kind: str
    path: str | None = None


class PipelineStep(BaseModel):
    id: str
    type: str
    name: str
    status: PipelineStepStatus = "pending"
    inputs: dict[str, Any] = Field(default_factory=dict)
    outputs: dict[str, Any] = Field(default_factory=dict)
    logs: list[str] = Field(default_factory=list)
    artifacts: list[PipelineArtifact] = Field(default_factory=list)


class PipelineSpec(BaseModel):
    id: str
    status: PipelineStatus = "preview"
    task_type: str
    provider: str
    steps: list[PipelineStep]
    estimated: dict[str, Any] = Field(default_factory=dict)


class DryRunCommand(BaseModel):
    provider: str
    command: str
    commands: list[str]
    working_directory: str | None = None
    required_profile_fields: list[str] = Field(default_factory=list)
    safety_notes: list[str] = Field(default_factory=list)
    submit_payload_preview: dict[str, Any] = Field(default_factory=dict)


class YoloSplitCheck(BaseModel):
    name: str
    image_dir: str | None = None
    label_dir: str | None = None
    image_count: int = 0
    label_count: int = 0
    missing_label_count: int = 0


class YoloDatasetCheck(BaseModel):
    valid: bool
    root: str
    data_yaml_found: bool
    data_yaml_path: str | None = None
    splits: list[YoloSplitCheck] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class DatasetSplitCheck(BaseModel):
    name: str
    image_dir: str | None = None
    image_count: int = 0
    class_count: int = 0
    classes: list[str] = Field(default_factory=list)


class DatasetStructureCheck(BaseModel):
    valid: bool
    task_type: str
    format: str
    root: str
    image_count: int = 0
    class_count: int = 0
    classes: list[str] = Field(default_factory=list)
    splits: list[DatasetSplitCheck] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)

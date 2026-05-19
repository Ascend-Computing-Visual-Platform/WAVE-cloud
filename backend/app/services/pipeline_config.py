"""Pipeline configuration schema for Copilot sessions."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field


class DslNode(BaseModel):
    id: str
    type: str
    params: dict[str, Any] = Field(default_factory=dict)


class DslEdge(BaseModel):
    id: str
    source: str
    target: str


class DslDocument(BaseModel):
    version: int = 1
    nodes: list[DslNode] = Field(default_factory=list)
    edges: list[DslEdge] = Field(default_factory=list)


class TrainConfig(BaseModel):
    name: str | None = None
    epochs: int = 10
    lr: float = 0.001
    batch_size: int = 32
    repo_binding_id: str | None = None
    git_commit: str | None = None


class CompressionConfig(BaseModel):
    distill: bool = False
    prune: bool = False
    quantize: bool = False
    distill_teacher: str | None = None
    prune_ratio: float | None = None
    quantize_bits: int | None = 8
    notes: str | None = None


class DeployConfig(BaseModel):
    target: Literal["local", "cloud", "endpoint_stub"] = "local"
    endpoint_name: str | None = None
    notes: str | None = None


class PipelineConfig(BaseModel):
    dataset_id: str | None = None
    dsl: DslDocument | None = None
    train: TrainConfig | None = None
    compression: CompressionConfig | None = None
    deploy: DeployConfig | None = None
    dsl_preview: str | None = None

    def to_json(self) -> str:
        return self.model_dump_json()

    @classmethod
    def from_json(cls, raw: str | None) -> PipelineConfig:
        if not raw or not raw.strip():
            return cls()
        return cls.model_validate_json(raw)

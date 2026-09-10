from __future__ import annotations

from pydantic import BaseModel, Field


class ModelSource(BaseModel):
    source: str | None = None  # ultralytics hub name, local path, or URL
    download_url: str | None = None  # presigned URL to .pt file


class PredictRequest(BaseModel):
    image_url: str | None = None
    image_base64: str | None = None
    model: ModelSource
    task: str = "detect"
    confidence_threshold: float | None = Field(default=None, ge=0, le=1)
    iou_threshold: float | None = Field(default=None, ge=0, le=1)
    imgsz: int | None = Field(default=None, ge=32, le=4096)
    classes: list[int] | None = None


class ImageItem(BaseModel):
    image_url: str | None = None
    image_base64: str | None = None
    image_id: str | None = None


class BatchPredictRequest(BaseModel):
    images: list[ImageItem]
    model: ModelSource
    task: str = "detect"
    confidence_threshold: float | None = Field(default=None, ge=0, le=1)
    iou_threshold: float | None = Field(default=None, ge=0, le=1)
    imgsz: int | None = Field(default=None, ge=32, le=4096)
    classes: list[int] | None = None


class Annotation(BaseModel):
    type: str
    class_id: int
    class_name: str
    confidence: float
    x: float
    y: float
    w: float
    h: float


class ImageMeta(BaseModel):
    width: int
    height: int


class ModelInfo(BaseModel):
    name: str
    task: str
    class_names: dict[int, str]


class PredictResponse(BaseModel):
    ok: bool
    image: ImageMeta
    annotations: list[Annotation]
    model_info: ModelInfo
    latency_ms: float
    error: str | None = None


class ImageResult(BaseModel):
    image_id: str | None
    image: ImageMeta
    annotations: list[Annotation]
    latency_ms: float
    error: str | None = None


class BatchPredictResponse(BaseModel):
    ok: bool
    results: list[ImageResult]
    total_latency_ms: float

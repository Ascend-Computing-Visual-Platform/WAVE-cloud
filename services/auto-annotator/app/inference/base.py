from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class Detection:
    class_id: int
    class_name: str
    confidence: float
    x: float  # top-left pixel x
    y: float  # top-left pixel y
    w: float  # width in pixels
    h: float  # height in pixels


@dataclass
class InferenceResult:
    image_width: int
    image_height: int
    annotations: list[Detection]
    latency_ms: float


class InferenceBackend(ABC):
    @abstractmethod
    def predict(
        self,
        image_bytes: bytes,
        conf: float,
        iou: float,
        imgsz: int,
        classes: list[int] | None = None,
    ) -> InferenceResult: ...

    @abstractmethod
    def class_names(self) -> dict[int, str]: ...

    @abstractmethod
    def task_type(self) -> str: ...

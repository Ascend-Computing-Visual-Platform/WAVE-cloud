from __future__ import annotations

import io
import time

import numpy as np
from PIL import Image

from app.inference.base import Detection, InferenceBackend, InferenceResult


class YOLOBackend(InferenceBackend):
    def __init__(self, source: str, task: str = "detect", device: str = "0"):
        from ultralytics import YOLO

        self._model = YOLO(source)
        self._task = task
        self._device = device

    def predict(
        self,
        image_bytes: bytes,
        conf: float,
        iou: float,
        imgsz: int,
        classes: list[int] | None = None,
    ) -> InferenceResult:
        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        w, h = img.size

        start = time.perf_counter()
        results = self._model.predict(
            img,
            conf=conf,
            iou=iou,
            imgsz=imgsz,
            classes=classes,
            device=self._device,
            verbose=False,
        )
        elapsed_ms = (time.perf_counter() - start) * 1000

        annotations: list[Detection] = []
        for r in results:
            if r.boxes is None:
                continue
            for box in r.boxes:
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                annotations.append(
                    Detection(
                        class_id=int(box.cls[0]),
                        class_name=r.names[int(box.cls[0])],
                        confidence=round(float(box.conf[0]), 4),
                        x=round(x1, 1),
                        y=round(y1, 1),
                        w=round(x2 - x1, 1),
                        h=round(y2 - y1, 1),
                    )
                )

        return InferenceResult(
            image_width=w,
            image_height=h,
            annotations=annotations,
            latency_ms=round(elapsed_ms, 2),
        )

    def class_names(self) -> dict[int, str]:
        return dict(self._model.names)

    def task_type(self) -> str:
        return self._task

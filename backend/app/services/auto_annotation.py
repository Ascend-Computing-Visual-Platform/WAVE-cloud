"""AI-assisted dataset annotation using a cached Ultralytics detector."""

from __future__ import annotations

import io
import os
from pathlib import Path
from threading import Lock
from typing import TYPE_CHECKING, Any

import httpx
from PIL import Image

from app.storage_local import local_path_for_key

if TYPE_CHECKING:
    from app.services.user_storage import UserStorage

_MODEL: Any | None = None
_MODEL_PATH: str | None = None
_MODEL_LOCK = Lock()


class AutoAnnotationError(RuntimeError):
    pass


def resolve_detector_path() -> Path:
    configured = os.environ.get("WAVE_AUTO_LABEL_MODEL_PATH", "").strip()
    if not configured:
        raise AutoAnnotationError(
            "未配置无人机预标注模型。请设置 WAVE_AUTO_LABEL_MODEL_PATH。"
        )
    path = Path(configured).expanduser()
    if path.is_file():
        return path
    raise AutoAnnotationError("WAVE_AUTO_LABEL_MODEL_PATH 指向的模型文件不存在。")


def _get_detector() -> tuple[Any, Path]:
    global _MODEL, _MODEL_PATH
    path = resolve_detector_path().resolve()
    path_text = str(path)
    with _MODEL_LOCK:
        if _MODEL is not None and _MODEL_PATH == path_text:
            return _MODEL, path
        try:
            from ultralytics import YOLO
        except ImportError as exc:
            raise AutoAnnotationError(
                "AI 预标注依赖未安装：缺少 ultralytics。请安装后重启 WAVE 后端。"
            ) from exc
        try:
            model = YOLO(path_text)
        except Exception as exc:  # pragma: no cover - depends on model runtime
            raise AutoAnnotationError(f"无人机检测模型加载失败：{exc}") from exc
        _MODEL = model
        _MODEL_PATH = path_text
        return model, path


def _read_image_bytes(storage: UserStorage, storage_key: str) -> bytes:
    local_path = local_path_for_key(storage_key)
    if local_path.is_file():
        return local_path.read_bytes()
    url = storage.presign_get_url(storage_key, 600)
    if url:
        try:
            response = httpx.get(url, timeout=60.0)
            response.raise_for_status()
            return response.content
        except httpx.HTTPError as exc:
            raise AutoAnnotationError(f"读取数据集图片失败：{exc}") from exc
    raise AutoAnnotationError(f"数据集图片不存在或不可访问：{storage_key}")


def predict_image(
    storage: UserStorage,
    storage_key: str,
    *,
    confidence: float = 0.25,
    iou: float = 0.45,
) -> dict[str, Any]:
    model, model_path = _get_detector()
    raw = _read_image_bytes(storage, storage_key)
    try:
        image = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception as exc:
        raise AutoAnnotationError(f"无法解析图片：{exc}") from exc

    confidence = max(0.01, min(float(confidence), 0.99))
    iou = max(0.01, min(float(iou), 0.99))
    try:
        results = model.predict(source=image, conf=confidence, iou=iou, verbose=False)
    except Exception as exc:  # pragma: no cover - depends on inference runtime
        raise AutoAnnotationError(f"无人机检测推理失败：{exc}") from exc

    detections: list[dict[str, Any]] = []
    for result in results:
        boxes = getattr(result, "boxes", None)
        if boxes is None:
            continue
        names = getattr(result, "names", {}) or {}
        for index, box in enumerate(boxes):
            xyxy = box.xyxy[0].tolist()
            cls_id = int(box.cls[0]) if getattr(box, "cls", None) is not None else 0
            score = (
                float(box.conf[0]) if getattr(box, "conf", None) is not None else 0.0
            )
            detections.append(
                {
                    "id": f"ai-{index}",
                    "label": str(names.get(cls_id, "drone")),
                    "confidence": round(score, 6),
                    "x1": float(xyxy[0]),
                    "y1": float(xyxy[1]),
                    "x2": float(xyxy[2]),
                    "y2": float(xyxy[3]),
                }
            )

    return {
        "width": image.width,
        "height": image.height,
        "detections": detections,
        "model": model_path.name,
        "confidence": confidence,
        "iou": iou,
    }

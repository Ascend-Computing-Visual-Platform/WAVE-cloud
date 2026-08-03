from __future__ import annotations

import ast
import hashlib
import hmac
import io
import json
import secrets
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx
from PIL import Image, UnidentifiedImageError

from app.db_models import DeploymentApiKey, ModelFile
from app.config import get_settings
from app.services import obs as obs_service
from app.storage_local import local_path_for_key

MAX_IMAGE_BYTES = 20 * 1024 * 1024


class DeploymentRuntimeError(RuntimeError):
    pass


@dataclass(frozen=True)
class InferenceResult:
    predictions: list[dict[str, Any]]
    image: dict[str, int]
    runtime: str
    latency_ms: float
    output_shape: list[int]


@dataclass(frozen=True)
class ModelHealth:
    ready: bool
    runtime: str
    input_shape: list[Any]
    output_shapes: list[list[Any]]
    storage: str
    latency_ms: float


_session_cache: dict[str, tuple[float, Any]] = {}
_session_lock = threading.RLock()


def create_api_key() -> tuple[str, str, str]:
    plain = f"wave_sk_{secrets.token_urlsafe(32)}"
    return plain, plain[:16], hash_api_key(plain)


def hash_api_key(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def api_key_matches(value: str, row: DeploymentApiKey) -> bool:
    return hmac.compare_digest(hash_api_key(value), row.key_hash)


def clear_model_cache(model_id: str | None = None) -> None:
    with _session_lock:
        if model_id is None:
            _session_cache.clear()
        else:
            _session_cache.pop(model_id, None)


def _materialize_model(model: ModelFile) -> Path:
    if not model.filename.lower().endswith(".onnx"):
        raise DeploymentRuntimeError(
            "Online deployment supports ONNX models only. Export the trained "
            "weights to .onnx and upload that file first."
        )
    settings = get_settings()
    if settings.wave_local_only and model.storage_key.startswith(("obs://", "oss://")):
        raise DeploymentRuntimeError("WAVE-client 仅允许部署保存在本机的模型文件")
    if model.storage_key.startswith("obs://"):
        raw = model.storage_key.removeprefix("obs://")
        bucket, separator, key = raw.partition("/")
        if not separator or not bucket or not key:
            raise DeploymentRuntimeError("Invalid OBS model artifact URI")
        cache_name = (
            hashlib.sha256(model.storage_key.encode("utf-8")).hexdigest()[:20]
            + "-"
            + Path(key).name
        )
        path = Path(settings.data_dir).resolve() / "model-cache" / cache_name
        url = obs_service.presign_bucket_get_url(
            bucket,
            key,
            900,
            region=settings.hw_region,
        )
    elif model.storage_key.startswith("oss://"):
        from app.services.aliyun_project_training import (
            presign_aliyun_oss_get_url,
        )

        key = model.storage_key.rstrip("/").rsplit("/", 1)[-1]
        cache_name = (
            hashlib.sha256(model.storage_key.encode("utf-8")).hexdigest()[:20]
            + "-"
            + key
        )
        path = Path(settings.data_dir).resolve() / "model-cache" / cache_name
        url = presign_aliyun_oss_get_url(model.storage_key, 900)
    else:
        path = local_path_for_key(model.storage_key)
        url = obs_service.presign_get_url(model.storage_key, 900)
    if path.is_file():
        return path
    if settings.wave_local_only:
        raise DeploymentRuntimeError("本机模型文件不存在，已拒绝联网下载")
    if not url:
        raise DeploymentRuntimeError(
            "Model file is unavailable in local or configured cloud storage"
        )
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = path.with_name(f"{path.name}.{secrets.token_hex(8)}.part")
    try:
        with httpx.stream("GET", url, timeout=120.0) as response:
            response.raise_for_status()
            with temporary_path.open("wb") as output:
                for chunk in response.iter_bytes():
                    output.write(chunk)
        temporary_path.replace(path)
    except (httpx.HTTPError, OSError) as exc:
        temporary_path.unlink(missing_ok=True)
        raise DeploymentRuntimeError(
            f"Failed to download model from cloud storage: {exc}"
        ) from exc
    return path


def _load_session(model: ModelFile) -> Any:
    try:
        import onnxruntime as ort
    except ImportError as exc:
        raise DeploymentRuntimeError(
            "ONNX Runtime is not installed. Install backend requirements and restart the API."
        ) from exc
    path = _materialize_model(model)
    modified = path.stat().st_mtime
    with _session_lock:
        cached = _session_cache.get(model.id)
        if cached and cached[0] == modified:
            return cached[1]
        try:
            session = ort.InferenceSession(
                str(path), providers=["CPUExecutionProvider"]
            )
        except Exception as exc:
            raise DeploymentRuntimeError(f"Unable to load ONNX model: {exc}") from exc
        _session_cache[model.id] = (modified, session)
        return session


def validate_onnx_model(model: ModelFile) -> dict[str, Any]:
    """Materialize and load the exact model through the production CPU runtime."""

    session = _load_session(model)

    def tensor_info(value: Any) -> dict[str, Any]:
        return {
            "name": str(value.name),
            "shape": [
                (
                    dimension
                    if dimension is None or isinstance(dimension, (int, str))
                    else str(dimension)
                )
                for dimension in value.shape
            ],
            "type": str(value.type),
        }

    return {
        "runtime": "onnxruntime-cpu",
        "inputs": [tensor_info(value) for value in session.get_inputs()[:20]],
        "outputs": [tensor_info(value) for value in session.get_outputs()[:20]],
    }


def check_model_health(model: ModelFile) -> ModelHealth:
    started = time.perf_counter()
    session = _load_session(model)
    model_path = _materialize_model(model)
    is_cloud_uri = model.storage_key.startswith(("obs://", "oss://"))
    return ModelHealth(
        ready=True,
        runtime="onnxruntime-cpu",
        input_shape=list(session.get_inputs()[0].shape),
        output_shapes=[list(output.shape) for output in session.get_outputs()],
        storage=(
            "cloud-cache"
            if is_cloud_uri
            else ("local" if model_path.is_file() else "cloud")
        ),
        latency_ms=round((time.perf_counter() - started) * 1000, 2),
    )


def _decode_image(raw: bytes) -> Image.Image:
    if not raw:
        raise DeploymentRuntimeError("Uploaded image is empty")
    if len(raw) > MAX_IMAGE_BYTES:
        raise DeploymentRuntimeError("Image exceeds the 20 MB upload limit")
    try:
        image = Image.open(io.BytesIO(raw))
        image.load()
        return image.convert("RGB")
    except (UnidentifiedImageError, OSError) as exc:
        raise DeploymentRuntimeError("Uploaded file is not a valid image") from exc


def _prepare_input(image: Image.Image, session: Any) -> tuple[Any, dict[str, float]]:
    import numpy as np

    shape = session.get_inputs()[0].shape
    if len(shape) != 4:
        raise DeploymentRuntimeError(f"Expected a 4D image input, got {shape}")
    nchw = shape[1] == 3 or shape[-1] != 3
    raw_h, raw_w = (shape[2], shape[3]) if nchw else (shape[1], shape[2])
    input_h = int(raw_h) if isinstance(raw_h, int) and raw_h > 0 else 640
    input_w = int(raw_w) if isinstance(raw_w, int) and raw_w > 0 else 640
    original_w, original_h = image.size
    scale = min(input_w / original_w, input_h / original_h)
    resized_w, resized_h = round(original_w * scale), round(original_h * scale)
    resized = image.resize((resized_w, resized_h), Image.Resampling.BILINEAR)
    canvas = Image.new("RGB", (input_w, input_h), (114, 114, 114))
    pad_x, pad_y = (input_w - resized_w) // 2, (input_h - resized_h) // 2
    canvas.paste(resized, (pad_x, pad_y))
    tensor = np.asarray(canvas, dtype=np.float32) / 255.0
    if nchw:
        tensor = np.transpose(tensor, (2, 0, 1))
    return np.expand_dims(tensor, axis=0), {
        "scale": scale,
        "pad_x": float(pad_x),
        "pad_y": float(pad_y),
        "original_w": float(original_w),
        "original_h": float(original_h),
    }


def _class_names(session: Any) -> dict[int, str]:
    try:
        raw = session.get_modelmeta().custom_metadata_map.get("names")
    except Exception:
        return {}
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        try:
            parsed = ast.literal_eval(raw)
        except (ValueError, SyntaxError):
            return {}
    if isinstance(parsed, list):
        return {index: str(value) for index, value in enumerate(parsed)}
    if isinstance(parsed, dict):
        result: dict[int, str] = {}
        for key, value in parsed.items():
            try:
                result[int(key)] = str(value)
            except (TypeError, ValueError):
                continue
        return result
    return {}


def _iou(box: Any, boxes: Any) -> Any:
    import numpy as np

    x1, y1 = np.maximum(box[:2], boxes[:, :2]).T
    x2, y2 = np.minimum(box[2:], boxes[:, 2:]).T
    intersection = np.maximum(0, x2 - x1) * np.maximum(0, y2 - y1)
    box_area = max(0, box[2] - box[0]) * max(0, box[3] - box[1])
    areas = np.maximum(0, boxes[:, 2] - boxes[:, 0]) * np.maximum(
        0, boxes[:, 3] - boxes[:, 1]
    )
    return intersection / np.maximum(box_area + areas - intersection, 1e-7)


def _nms(boxes: Any, scores: Any, classes: Any) -> list[int]:
    import numpy as np

    kept: list[int] = []
    for class_id in np.unique(classes):
        indices = np.where(classes == class_id)[0]
        order = indices[np.argsort(scores[indices])[::-1]]
        while order.size:
            current = int(order[0])
            kept.append(current)
            if order.size == 1:
                break
            remaining = order[1:]
            order = remaining[_iou(boxes[current], boxes[remaining]) <= 0.45]
    return sorted(kept, key=lambda index: float(scores[index]), reverse=True)[:100]


def _restore_box(box: Any, info: dict[str, float]) -> list[float]:
    values = [
        (float(box[0]) - info["pad_x"]) / info["scale"],
        (float(box[1]) - info["pad_y"]) / info["scale"],
        (float(box[2]) - info["pad_x"]) / info["scale"],
        (float(box[3]) - info["pad_y"]) / info["scale"],
    ]
    return [
        max(0.0, min(values[0], info["original_w"])),
        max(0.0, min(values[1], info["original_h"])),
        max(0.0, min(values[2], info["original_w"])),
        max(0.0, min(values[3], info["original_h"])),
    ]


def _parse_detection(
    output: Any,
    session: Any,
    info: dict[str, float],
    confidence: float,
) -> list[dict[str, Any]]:
    import numpy as np

    rows = np.asarray(output)
    while rows.ndim > 2 and rows.shape[0] == 1:
        rows = rows[0]
    if rows.ndim != 2:
        raise DeploymentRuntimeError(
            f"Unsupported detection output shape: {rows.shape}"
        )
    if rows.shape[0] <= 256 and rows.shape[1] > rows.shape[0]:
        rows = rows.T
    if rows.shape[1] < 6:
        raise DeploymentRuntimeError(
            f"Unsupported detection output shape: {rows.shape}"
        )

    names = _class_names(session)
    if rows.shape[1] == 6:
        boxes = rows[:, :4].astype(np.float32)
        scores = rows[:, 4].astype(np.float32)
        classes = rows[:, 5].astype(np.int64)
    else:
        center_boxes = rows[:, :4].astype(np.float32)
        has_objectness = bool(names) and rows.shape[1] == len(names) + 5
        class_scores = rows[:, 5:] if has_objectness else rows[:, 4:]
        classes = np.argmax(class_scores, axis=1)
        scores = class_scores[np.arange(class_scores.shape[0]), classes]
        if has_objectness:
            scores = scores * rows[:, 4]
        boxes = np.empty_like(center_boxes)
        boxes[:, 0] = center_boxes[:, 0] - center_boxes[:, 2] / 2
        boxes[:, 1] = center_boxes[:, 1] - center_boxes[:, 3] / 2
        boxes[:, 2] = center_boxes[:, 0] + center_boxes[:, 2] / 2
        boxes[:, 3] = center_boxes[:, 1] + center_boxes[:, 3] / 2

    mask = scores >= confidence
    boxes, scores, classes = boxes[mask], scores[mask], classes[mask]
    if not len(boxes):
        return []
    predictions: list[dict[str, Any]] = []
    for index in _nms(boxes, scores, classes):
        restored = _restore_box(boxes[index], info)
        class_id = int(classes[index])
        predictions.append(
            {
                "class_id": class_id,
                "class_name": names.get(class_id, f"class_{class_id}"),
                "confidence": round(float(scores[index]), 6),
                "bbox": {
                    "x": round(restored[0], 2),
                    "y": round(restored[1], 2),
                    "width": round(max(0.0, restored[2] - restored[0]), 2),
                    "height": round(max(0.0, restored[3] - restored[1]), 2),
                },
            }
        )
    return predictions


def _parse_output(
    output: Any,
    session: Any,
    info: dict[str, float],
    confidence: float,
) -> list[dict[str, Any]]:
    import numpy as np

    array = np.asarray(output)
    squeezed = np.squeeze(array)
    if squeezed.ndim == 1:
        names = _class_names(session)
        scores = squeezed.astype(np.float64)
        if (
            np.any(scores < 0)
            or np.any(scores > 1)
            or not np.isclose(scores.sum(), 1.0, atol=1e-3)
        ):
            shifted = scores - np.max(scores)
            exponentials = np.exp(shifted)
            scores = exponentials / np.maximum(exponentials.sum(), 1e-12)
        top = np.argsort(scores)[::-1][:5]
        return [
            {
                "class_id": int(index),
                "class_name": names.get(int(index), f"class_{int(index)}"),
                "confidence": round(float(scores[index]), 6),
                "bbox": None,
            }
            for index in top
        ]
    return _parse_detection(array, session, info, confidence)


def run_inference(
    model: ModelFile, raw_image: bytes, confidence_threshold: float
) -> InferenceResult:
    session = _load_session(model)
    image = _decode_image(raw_image)
    tensor, info = _prepare_input(image, session)
    input_name = session.get_inputs()[0].name
    started = time.perf_counter()
    try:
        outputs = session.run(None, {input_name: tensor})
    except Exception as exc:
        raise DeploymentRuntimeError(f"ONNX inference failed: {exc}") from exc
    latency_ms = (time.perf_counter() - started) * 1000
    if not outputs:
        raise DeploymentRuntimeError("ONNX model returned no outputs")
    predictions = _parse_output(outputs[0], session, info, confidence_threshold)
    return InferenceResult(
        predictions=predictions,
        image={"width": image.width, "height": image.height},
        runtime="onnxruntime-cpu",
        latency_ms=round(latency_ms, 2),
        output_shape=list(outputs[0].shape),
    )

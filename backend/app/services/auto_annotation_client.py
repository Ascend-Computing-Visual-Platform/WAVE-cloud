"""Client for the auto-annotation GPU service.

Converts internal image_ref / model_id references to URLs that the remote
annotator service can fetch, calls the service, and maps the response back
to the workflow engine's expected format.
"""

from __future__ import annotations

import logging
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.auth_utils import create_media_token

logger = logging.getLogger(__name__)


def _media_base() -> str:
    """Origin the GPU service can reach this backend on, for /api/media/*."""
    settings = get_settings()
    return (settings.wave_annotator_media_base or settings.vela_public_base_url).rstrip(
        "/"
    )


def _presign_image_url(
    storage_key: str, db: Session | None, expires: int = 3600
) -> str:
    """Generate a fetchable URL for a dataset image."""
    from app.services import obs as obs_service
    from app.services.user_storage import UserStorage

    # Try OBS presign
    if storage_key.startswith("obs://"):
        raw = storage_key.removeprefix("obs://")
        bucket, sep, key = raw.partition("/")
        if sep and bucket and key:
            url = obs_service.presign_bucket_get_url(bucket, key, expires)
            if url:
                return url

    # Try OSS presign
    if storage_key.startswith("oss://"):
        from app.services.aliyun_project_training import presign_aliyun_oss_get_url

        url = presign_aliyun_oss_get_url(storage_key, expires)
        if url:
            return url

    # Try user storage presign (if db available)
    if db:
        try:
            url = UserStorage(db, None).presign_get_url(storage_key, expires)
            if url:
                return url
        except Exception:
            pass

    # Fallback: media token URL — the annotator service will hit our media endpoint
    tk = create_media_token(storage_key, expires)
    return f"{_media_base()}/api/media/dataset-image?tk={tk}"


def resolve_image_urls(
    images: list[dict[str, Any]],
    *,
    db: Session | None = None,
) -> list[dict[str, str]]:
    """Convert image_ref dicts to {image_url, image_id} for the annotator.

    Each image_ref may have:
    - id: DatasetImage.id -> look up storage_key in DB
    - url: already a URL
    - path: local file path (skip, not usable remotely)
    """
    from app.models.dataset import DatasetImage

    result: list[dict[str, str]] = []

    for idx, img_ref in enumerate(images):
        image_id = img_ref.get("id") or img_ref.get("image_id") or f"img_{idx}"

        # If it already has a URL, pass through
        if img_ref.get("url"):
            result.append({"image_url": img_ref["url"], "image_id": str(image_id)})
            continue

        # Try to resolve from DB
        ref_id = img_ref.get("id")
        if ref_id and db:
            img = db.get(DatasetImage, ref_id)
            if img and img.storage_key:
                url = _presign_image_url(img.storage_key, db)
                result.append({"image_url": url, "image_id": str(image_id)})
                continue

        logger.warning("Could not resolve image ref: %s", img_ref)

    return result


def resolve_model_source(
    model_id: str,
    *,
    db: Session | None = None,
) -> dict[str, str]:
    """Convert model_id to {source} or {download_url} for the annotator.

    - If model_id matches a ModelFile.id in DB, generate presigned download URL
    - Otherwise pass model_id as-is (ultralytics hub name like "yolov8n")
    """
    if not model_id:
        return {"source": get_settings().wave_annotator_default_model}

    if db:
        from app.models.ml import ModelFile

        mf = db.get(ModelFile, model_id)
        if mf and mf.storage_key:
            from app.services import obs as obs_service
            from app.services.user_storage import UserStorage

            url = None
            if mf.storage_key.startswith("obs://"):
                raw = mf.storage_key.removeprefix("obs://")
                bucket, sep, key = raw.partition("/")
                if sep and bucket and key:
                    url = obs_service.presign_bucket_get_url(bucket, key, 3600)
            elif mf.storage_key.startswith("oss://"):
                from app.services.aliyun_project_training import (
                    presign_aliyun_oss_get_url,
                )

                url = presign_aliyun_oss_get_url(mf.storage_key, 3600)
            else:
                try:
                    url = UserStorage(db, None).presign_get_url(mf.storage_key, 3600)
                except Exception:
                    pass

            if not url:
                tk = create_media_token(mf.storage_key, 3600)
                url = f"{_media_base()}/api/media/model-file?tk={tk}"

            return {"download_url": url}

    # Treat as ultralytics hub name or local path on GPU server
    return {"source": model_id}


def run_auto_annotation(
    images: list[dict[str, Any]],
    model_id: str,
    confidence_threshold: float = 0.5,
    task: str = "detect",
    *,
    db: Session | None = None,
) -> dict[str, Any]:
    """Call the auto-annotation service and return workflow-compatible output.

    Returns dict with keys: annotations, annotated_count, review_queue,
    image_sizes. Each entry in ``annotations`` carries an ``image_id`` so
    callers can group detections per image, and ``image_sizes`` maps
    image_id -> {width, height} for converting pixel boxes to percent coords.
    """
    settings = get_settings()

    if not settings.wave_annotator_url:
        raise RuntimeError("wave_annotator_url is not configured")

    image_items = resolve_image_urls(images, db=db)
    if not image_items:
        return {"annotations": [], "annotated_count": 0, "review_queue": []}

    model_source = resolve_model_source(model_id, db=db)

    # Build batch request
    batch_body = {
        "images": image_items,
        "model": model_source,
        "task": task,
        "confidence_threshold": confidence_threshold,
    }

    headers = {}
    if settings.wave_annotator_token:
        headers["Authorization"] = f"Bearer {settings.wave_annotator_token}"

    resp = httpx.post(
        f"{settings.wave_annotator_url}/api/predict/batch",
        json=batch_body,
        headers=headers,
        timeout=settings.wave_annotator_timeout,
    )
    resp.raise_for_status()
    data = resp.json()

    # Map response to workflow format
    annotations: list[dict[str, Any]] = []
    review_queue: list[dict[str, Any]] = []
    image_sizes: dict[str, dict[str, int]] = {}
    annotated_count = 0

    for result in data.get("results", []):
        if result.get("error"):
            logger.warning(
                "Image %s failed: %s", result.get("image_id"), result["error"]
            )
            continue

        image_id = str(result.get("image_id"))
        dims = result.get("image") or {}
        image_sizes[image_id] = {
            "width": int(dims.get("width") or 0),
            "height": int(dims.get("height") or 0),
        }

        for ann in result.get("annotations", []):
            mapped = {
                "type": "auto_bbox",
                "image_id": image_id,
                "class": ann["class_name"],
                "confidence": ann["confidence"],
                "x": ann["x"],
                "y": ann["y"],
                "w": ann["w"],
                "h": ann["h"],
            }
            annotations.append(mapped)

            # Low-confidence detections go to review queue
            if ann["confidence"] < confidence_threshold + 0.1:
                review_queue.append(
                    {
                        "image_id": result.get("image_id"),
                        "class": ann["class_name"],
                        "confidence": ann["confidence"],
                        "status": "pending",
                    }
                )

        annotated_count += 1

    return {
        "annotations": annotations,
        "annotated_count": annotated_count,
        "review_queue": review_queue,
        "image_sizes": image_sizes,
    }

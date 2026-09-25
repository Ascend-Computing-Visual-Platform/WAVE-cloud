from __future__ import annotations

import asyncio
import base64
import time

import httpx
from fastapi import APIRouter, Depends, HTTPException
from starlette.concurrency import run_in_threadpool

from app.auth import verify_token
from app.config import Settings, get_settings
from app.inference import registry
from app.net_guard import FetchError, fetch_bytes
from app.schemas import (
    Annotation,
    BatchPredictRequest,
    BatchPredictResponse,
    ImageItem,
    ImageMeta,
    ImageResult,
    ModelInfo,
    PredictRequest,
    PredictResponse,
)

router = APIRouter(dependencies=[Depends(verify_token)])


async def _fetch_image_bytes(
    image_url: str | None,
    image_base64: str | None,
    settings: Settings,
) -> bytes:
    max_bytes = settings.max_image_bytes

    if image_base64:
        # Reject before decoding so a huge payload cannot be materialised.
        if len(image_base64) * 3 // 4 > max_bytes:
            raise HTTPException(413, f"Image exceeds max size ({max_bytes} bytes)")
        data = base64.b64decode(image_base64)
        if len(data) > max_bytes:
            raise HTTPException(413, f"Image exceeds max size ({max_bytes} bytes)")
        return data

    if not image_url:
        raise HTTPException(400, "Provide either image_url or image_base64")

    try:
        return await fetch_bytes(
            image_url,
            max_bytes=max_bytes,
            timeout=settings.request_timeout,
            allowed_hosts=settings.allowed_host_list,
        )
    except FetchError as exc:
        raise HTTPException(400, str(exc)) from exc
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            502, f"Failed to fetch image: HTTP {exc.response.status_code}"
        ) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(502, f"Failed to fetch image: {exc}") from exc


def _resolve_inference_params(
    req: PredictRequest | BatchPredictRequest, settings: Settings
) -> tuple[float, float, int]:
    conf = (
        req.confidence_threshold
        if req.confidence_threshold is not None
        else settings.default_confidence
    )
    iou = (
        req.iou_threshold
        if req.iou_threshold is not None
        else settings.default_iou
    )
    imgsz = req.imgsz if req.imgsz is not None else settings.default_imgsz
    return conf, iou, imgsz


def _build_response(
    result, source: str, backend, classes: list[int] | None
) -> PredictResponse:
    annotations = [
        Annotation(
            type="bbox",
            class_id=a.class_id,
            class_name=a.class_name,
            confidence=a.confidence,
            x=a.x,
            y=a.y,
            w=a.w,
            h=a.h,
        )
        for a in result.annotations
        if classes is None or a.class_id in classes
    ]
    return PredictResponse(
        ok=True,
        image=ImageMeta(width=result.image_width, height=result.image_height),
        annotations=annotations,
        model_info=ModelInfo(
            name=source,
            task=backend.task_type(),
            class_names=backend.class_names(),
        ),
        latency_ms=result.latency_ms,
    )


@router.post("/predict", response_model=PredictResponse)
async def predict(req: PredictRequest, settings: Settings = Depends(get_settings)):
    source = req.model.source or "yolov8n"
    conf, iou, imgsz = _resolve_inference_params(req, settings)

    image_bytes = await _fetch_image_bytes(
        req.image_url, req.image_base64, settings
    )

    # Model load and inference are both blocking (CPU download + GPU work);
    # run them in a threadpool so the event loop keeps serving /health and
    # concurrent image fetches.
    backend = await run_in_threadpool(
        registry.get_or_load,
        source,
        task=req.task,
        device=settings.device,
        download_url=req.model.download_url,
        settings=settings,
    )

    result = await run_in_threadpool(
        backend.predict, image_bytes, conf, iou, imgsz, classes=req.classes
    )

    return _build_response(result, source, backend, req.classes)


async def _fetch_one(
    item: ImageItem, settings: Settings, sem: asyncio.Semaphore
) -> bytes:
    async with sem:
        return await _fetch_image_bytes(
            item.image_url, item.image_base64, settings
        )


@router.post("/predict/batch", response_model=BatchPredictResponse)
async def predict_batch(req: BatchPredictRequest, settings: Settings = Depends(get_settings)):
    if not req.images:
        raise HTTPException(400, "images list is empty")
    if len(req.images) > 200:
        raise HTTPException(400, "Batch size limited to 200 images")

    source = req.model.source or "yolov8n"
    conf, iou, imgsz = _resolve_inference_params(req, settings)

    # Download all images concurrently, but bound the fan-out so a large batch
    # cannot exhaust sockets/file descriptors on the GPU host.
    sem = asyncio.Semaphore(max(1, settings.max_concurrent_fetches))
    tasks = [_fetch_one(img, settings, sem) for img in req.images]
    image_bytes_list = await asyncio.gather(*tasks, return_exceptions=True)

    backend = await run_in_threadpool(
        registry.get_or_load,
        source,
        task=req.task,
        device=settings.device,
        download_url=req.model.download_url,
        settings=settings,
    )

    total_start = time.perf_counter()
    results: list[ImageResult] = []

    for i, img_bytes in enumerate(image_bytes_list):
        item = req.images[i]
        if isinstance(img_bytes, Exception):
            detail = img_bytes.detail if isinstance(img_bytes, HTTPException) else str(img_bytes)
            results.append(
                ImageResult(
                    image_id=item.image_id,
                    image=ImageMeta(width=0, height=0),
                    annotations=[],
                    latency_ms=0,
                    error=str(detail),
                )
            )
            continue

        try:
            # Still sequential — one GPU — but off the event loop.
            r = await run_in_threadpool(
                backend.predict, img_bytes, conf, iou, imgsz, classes=req.classes
            )
            results.append(
                ImageResult(
                    image_id=item.image_id,
                    image=ImageMeta(width=r.image_width, height=r.image_height),
                    annotations=[
                        Annotation(
                            type="bbox",
                            class_id=a.class_id,
                            class_name=a.class_name,
                            confidence=a.confidence,
                            x=a.x,
                            y=a.y,
                            w=a.w,
                            h=a.h,
                        )
                        for a in r.annotations
                        if req.classes is None or a.class_id in req.classes
                    ],
                    latency_ms=r.latency_ms,
                )
            )
        except Exception as exc:
            results.append(
                ImageResult(
                    image_id=item.image_id,
                    image=ImageMeta(width=0, height=0),
                    annotations=[],
                    latency_ms=0,
                    error=str(exc),
                )
            )

    total_ms = round((time.perf_counter() - total_start) * 1000, 2)
    return BatchPredictResponse(ok=True, results=results, total_latency_ms=total_ms)

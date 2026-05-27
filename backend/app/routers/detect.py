from __future__ import annotations

from fastapi import APIRouter, File, UploadFile

router = APIRouter()


@router.post("/detect")
async def detect_image(file: UploadFile = File(...)) -> dict:
    raw = await file.read()
    if not raw:
        return {"ok": False, "error": "empty_file"}

    return {
        "ok": True,
        "data": {
            "filename": file.filename or "image.bin",
            "content_type": file.content_type,
            "size_bytes": len(raw),
            "detections": [
                {
                    "label": "person",
                    "confidence": 0.92,
                    "bbox": {
                        "x": 120,
                        "y": 80,
                        "width": 180,
                        "height": 340,
                    },
                }
            ],
            "stub": True,
        },
    }

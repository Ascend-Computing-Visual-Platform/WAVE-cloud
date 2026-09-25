from __future__ import annotations

from fastapi import APIRouter

from app.config import Settings, get_settings
from app.inference.registry import loaded_models

router = APIRouter()


def _gpu_info() -> dict:
    try:
        import torch

        if torch.cuda.is_available():
            idx = torch.cuda.current_device()
            name = torch.cuda.get_device_name(idx)
            total = torch.cuda.get_device_properties(idx).total_memory / 1024 / 1024
            used = torch.cuda.memory_allocated(idx) / 1024 / 1024
            return {
                "gpu_available": True,
                "gpu_name": name,
                "gpu_memory_used_mb": round(used),
                "gpu_memory_total_mb": round(total),
            }
    except Exception:
        pass
    return {"gpu_available": False}


@router.get("/health")
async def health():
    info = _gpu_info()
    return {"status": "ok", "version": "0.1.0", **info}


@router.get("/ready")
async def ready():
    info = _gpu_info()
    models = loaded_models()
    return {"ready": True, "loaded_models": models, **info}

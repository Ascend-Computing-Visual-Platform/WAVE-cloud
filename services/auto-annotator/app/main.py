from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import health, predict


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Pre-create model cache directory
    import os
    from pathlib import Path

    settings = get_settings()
    Path(settings.model_cache_dir).mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title="WAVE Auto-Annotator",
    description="GPU inference service for auto-annotation using YOLO models",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(predict.router, prefix="/api")

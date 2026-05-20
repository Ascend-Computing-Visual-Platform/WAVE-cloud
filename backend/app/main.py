from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import db_models  # noqa: F401
from app.database import Base, engine
from app.routers import auth, datasets, editor, jobs, media, models, train
from app.agent.api import router as agent_router
from app.storage_local import ensure_data_dirs


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_data_dirs()
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="WAVE-cloud API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api")
api.include_router(auth.router, prefix="/auth", tags=["auth"])
api.include_router(datasets.router, prefix="/datasets", tags=["datasets"])
api.include_router(models.router, prefix="/models", tags=["models"])
api.include_router(train.router, prefix="/train", tags=["train"])
api.include_router(jobs.router, prefix="/jobs", tags=["jobs"])
api.include_router(editor.router, prefix="/model", tags=["model"])
api.include_router(media.router, prefix="/media", tags=["media"])
api.include_router(agent_router, prefix="/agent", tags=["agent"])
app.include_router(api)


@app.get("/health")
def health() -> dict:
    return {"ok": True}

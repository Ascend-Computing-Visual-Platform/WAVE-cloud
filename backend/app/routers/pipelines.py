from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app.db_models import User
from app.dependencies import get_current_user
from app.schemas.task_spec import TaskSpec
from app.services.compute_providers import build_dry_run_command
from app.services.pipeline_templates import build_pipeline_preview

router = APIRouter()


@router.post("/pipelines/preview")
def preview_pipeline(
    body: TaskSpec,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    preview = build_pipeline_preview(body)
    return {"ok": True, "data": preview.model_dump()}


@router.post("/pipelines/dry-run")
def dry_run_pipeline(
    body: TaskSpec,
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    command = build_dry_run_command(body)
    return {"ok": True, "data": command.model_dump()}

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import CodeArtsBinding, User
from app.dependencies import get_current_user
from app.services import codearts as codearts_service

router = APIRouter()


class BindingCreate(BaseModel):
    name: str
    repo_url: str
    default_branch: str = "main"
    project_id: str | None = None


@router.get("/repos")
async def list_bindings(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    rows = (
        db.execute(select(CodeArtsBinding).where(CodeArtsBinding.owner_id == user.id))
        .scalars()
        .all()
    )
    out = []
    for r in rows:
        meta = await codearts_service.fetch_repo_metadata(r.repo_url)
        out.append(
            {
                "id": r.id,
                "name": r.name,
                "repo_url": r.repo_url,
                "default_branch": r.default_branch,
                "project_id": r.project_id,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "meta": meta,
            }
        )
    return {"ok": True, "data": out}


@router.post("/repos")
def create_binding(
    body: BindingCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    b = CodeArtsBinding(
        owner_id=user.id,
        name=body.name.strip() or "训练仓库",
        repo_url=body.repo_url.strip(),
        default_branch=body.default_branch.strip() or "main",
        project_id=body.project_id,
    )
    db.add(b)
    db.commit()
    db.refresh(b)
    return {"ok": True, "data": {"id": b.id}}

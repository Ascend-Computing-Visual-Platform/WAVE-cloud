from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import Project, User, Workspace, WorkspaceMember
from app.dependencies import get_current_user

router = APIRouter()


class ProjectCreate(BaseModel):
    name: str
    project_type: str = "object-detection"
    workspace_id: str | None = None


def _ensure_member(db: Session, user_id: int, workspace_id: str) -> None:
    m = db.scalar(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    if not m:
        raise HTTPException(status_code=403, detail="无权访问该工作区")


@router.get("/")
def list_projects(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    workspace_id: Annotated[str | None, Query()] = None,
) -> dict:
    if workspace_id:
        _ensure_member(db, user.id, workspace_id)
        q = select(Project).where(Project.workspace_id == workspace_id)
    else:
        ws_ids = list(
            db.scalars(
                select(WorkspaceMember.workspace_id).where(
                    WorkspaceMember.user_id == user.id
                )
            ).all()
        )
        if not ws_ids:
            return {"ok": True, "data": []}
        q = select(Project).where(Project.workspace_id.in_(ws_ids))
    rows = db.execute(q.order_by(Project.updated_at.desc())).scalars().all()
    data: list[dict[str, Any]] = [
        {
            "id": p.id,
            "workspace_id": p.workspace_id,
            "name": p.name,
            "type": p.project_type,
            "cover_url": p.cover_url,
            "updated_at": p.updated_at.isoformat(),
        }
        for p in rows
    ]
    return {"ok": True, "data": data}


@router.post("/")
def create_project(
    body: ProjectCreate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    ws_id = body.workspace_id
    if not ws_id:
        ws = db.scalar(
            select(Workspace)
            .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
            .where(WorkspaceMember.user_id == user.id)
            .limit(1)
        )
        if not ws:
            raise HTTPException(status_code=400, detail="请先创建工作区")
        ws_id = ws.id
    else:
        _ensure_member(db, user.id, ws_id)
    p = Project(
        workspace_id=ws_id,
        name=body.name.strip(),
        project_type=body.project_type,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return {
        "ok": True,
        "data": {
            "id": p.id,
            "workspace_id": p.workspace_id,
            "name": p.name,
            "type": p.project_type,
            "cover_url": p.cover_url,
            "updated_at": p.updated_at.isoformat(),
        },
    }

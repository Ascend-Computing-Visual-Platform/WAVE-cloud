from __future__ import annotations



import re

from typing import Annotated



from fastapi import APIRouter, Depends, HTTPException

from pydantic import BaseModel

from sqlalchemy import func, select

from sqlalchemy.orm import Session



from app.database import get_db

from app.db_models import User, Workspace, WorkspaceMember

from app.dependencies import get_current_user

from app.services import workspaces as ws_service



router = APIRouter()





class WorkspaceCreate(BaseModel):

    name: str





class MemberInvite(BaseModel):

    username: str

    role: str = "member"





def _slugify(name: str) -> str:

    s = re.sub(r"[^a-zA-Z0-9]+", "-", name.strip().lower()).strip("-")

    return s or "workspace"





@router.get("/")

def list_workspaces(

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    rows = db.execute(

        select(Workspace)

        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)

        .where(WorkspaceMember.user_id == user.id)

    ).scalars().all()

    if not rows:

        ws = Workspace(

            name=f"{user.username}'s Workspace",

            slug=_slugify(user.username),

            owner_id=user.id,

            plan="free",

        )

        db.add(ws)

        db.flush()

        db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))

        db.commit()

        db.refresh(ws)

        rows = [ws]

    out = [ws_service.workspace_summary(db, w) for w in rows]

    return {"ok": True, "data": out}





@router.post("/")

def create_workspace(

    body: WorkspaceCreate,

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    base = _slugify(body.name)

    slug = base

    n = 0

    while db.scalar(select(Workspace.id).where(Workspace.slug == slug)):

        n += 1

        slug = f"{base}-{n}"

    ws = Workspace(name=body.name.strip(), slug=slug, owner_id=user.id, plan="free")

    db.add(ws)

    db.flush()

    db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))

    db.commit()

    db.refresh(ws)

    return {"ok": True, "data": ws_service.workspace_summary(db, ws)}





@router.get("/{workspace_id}")

def get_workspace(

    workspace_id: str,

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    ws_service.ensure_member(db, user.id, workspace_id)

    ws = ws_service.get_workspace_or_404(db, workspace_id)

    return {"ok": True, "data": ws_service.workspace_summary(db, ws)}





@router.get("/{workspace_id}/usage")

def get_workspace_usage(

    workspace_id: str,

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    ws_service.ensure_member(db, user.id, workspace_id)

    ws = ws_service.get_workspace_or_404(db, workspace_id)

    return {"ok": True, "data": ws_service.workspace_usage(db, ws, user.id)}





@router.get("/{workspace_id}/members")

def list_workspace_members(

    workspace_id: str,

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    ws_service.ensure_member(db, user.id, workspace_id)

    return {"ok": True, "data": ws_service.list_members(db, workspace_id)}





@router.post("/{workspace_id}/members")

def invite_workspace_member(

    workspace_id: str,

    body: MemberInvite,

    db: Annotated[Session, Depends(get_db)],

    user: Annotated[User, Depends(get_current_user)],

) -> dict:

    member = ws_service.ensure_member(db, user.id, workspace_id)

    if member.role not in ("owner", "admin"):

        from fastapi import HTTPException



        raise HTTPException(status_code=403, detail="仅工作区管理员可邀请成员")

    data = ws_service.add_member_by_username(

        db, workspace_id, body.username, role=body.role

    )

    return {"ok": True, "data": data}



from __future__ import annotations

import json
import secrets
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import (
    CommunityReply,
    CommunityThread,
    MarketplaceAsset,
    MarketplaceSave,
    SavedWorkflow,
    User,
)
from app.dependencies import get_current_user

router = APIRouter()

ASSET_KINDS = {"model", "dataset", "compute", "config", "workflow"}

BUILTIN_ASSETS: list[dict[str, Any]] = [
    {
        "id": "builtin:model:yolov8n",
        "kind": "model",
        "title": "YOLOv8n Detection",
        "summary": "Ultralytics small object detection baseline for fast experiments.",
        "license": "AGPL-3.0",
        "tags": ["detection", "yolo", "edge"],
        "publisher": "Open Source",
        "visibility": "public",
        "status": "published",
        "source_type": "open_source",
        "downloads": 1280,
    },
    {
        "id": "builtin:model:resnet50",
        "kind": "model",
        "title": "ResNet-50",
        "summary": "General image classification backbone with broad framework support.",
        "license": "BSD-3-Clause",
        "tags": ["classification", "backbone"],
        "publisher": "Open Source",
        "visibility": "public",
        "status": "published",
        "source_type": "open_source",
        "downloads": 940,
    },
    {
        "id": "builtin:dataset:coco128",
        "kind": "dataset",
        "title": "COCO128",
        "summary": "Small COCO subset for pipeline smoke tests and demos.",
        "license": "CC BY 4.0",
        "tags": ["coco", "detection", "demo"],
        "publisher": "Open Source",
        "visibility": "public",
        "status": "published",
        "source_type": "open_source",
        "downloads": 760,
    },
    {
        "id": "builtin:compute:ascend-310b4",
        "kind": "compute",
        "title": "Ascend 310B4 Edge Inference",
        "summary": "Reference edge compute profile for OM model validation.",
        "license": "platform",
        "tags": ["ascend", "edge", "inference"],
        "publisher": "WAVE Cloud",
        "visibility": "public",
        "status": "published",
        "source_type": "compute_pool",
        "downloads": 320,
    },
    {
        "id": "builtin:config:yolo-distill",
        "kind": "config",
        "title": "YOLO Distillation Recipe",
        "summary": "Starter training config for teacher-student distillation.",
        "license": "MIT",
        "tags": ["training", "distillation", "config"],
        "publisher": "WAVE Cloud",
        "visibility": "public",
        "status": "published",
        "source_type": "recipe",
        "downloads": 410,
    },
]


class AssetIn(BaseModel):
    kind: str = Field(pattern="^(model|dataset|compute|config|workflow)$")
    title: str
    summary: str | None = None
    description: str | None = None
    license: str | None = None
    tags: list[str] = Field(default_factory=list)
    source_type: str | None = None
    source_id: str | None = None
    config: dict[str, Any] | None = None


class AssetPatch(BaseModel):
    title: str | None = None
    summary: str | None = None
    description: str | None = None
    license: str | None = None
    tags: list[str] | None = None
    config: dict[str, Any] | None = None


class ThreadIn(BaseModel):
    title: str
    body: str
    category: str = "general"
    asset_id: str | None = None


class ReplyIn(BaseModel):
    body: str


class ThreadPatch(BaseModel):
    title: str | None = None
    body: str | None = None
    category: str | None = None


class ReplyPatch(BaseModel):
    body: str | None = None


def _is_platform_admin(user: User) -> bool:
    return user.username in {"admin", "root"}


def _json_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        value = json.loads(raw)
    except json.JSONDecodeError:
        return []
    return value if isinstance(value, list) else []


def _json_obj(raw: str | None) -> dict[str, Any] | None:
    if not raw:
        return None
    try:
        value = json.loads(raw)
    except json.JSONDecodeError:
        return None
    return value if isinstance(value, dict) else None


def _asset_to_dict(asset: MarketplaceAsset, user: User, saved_ids: set[str]) -> dict:
    return {
        "id": asset.id,
        "kind": asset.kind,
        "title": asset.title,
        "summary": asset.summary,
        "description": asset.description,
        "license": asset.license,
        "tags": _json_list(asset.tags_json),
        "source_type": asset.source_type,
        "source_id": asset.source_id,
        "config": _json_obj(asset.config_json),
        "visibility": asset.visibility,
        "status": asset.status,
        "downloads": asset.downloads,
        "publisher": user.display_name or user.username,
        "owner_id": asset.owner_id,
        "saved": asset.id in saved_ids,
        "created_at": asset.created_at.isoformat() if asset.created_at else None,
        "updated_at": asset.updated_at.isoformat() if asset.updated_at else None,
    }


def _saved_ids(db: Session, user: User) -> set[str]:
    return set(
        db.execute(
            select(MarketplaceSave.asset_id).where(MarketplaceSave.user_id == user.id)
        )
        .scalars()
        .all()
    )


def _builtin_assets(saved_ids: set[str]) -> list[dict[str, Any]]:
    return [
        {**asset, "saved": asset["id"] in saved_ids, "owner_id": None}
        for asset in BUILTIN_ASSETS
    ]


def _get_owned_asset(db: Session, user: User, asset_id: str) -> MarketplaceAsset:
    asset = db.get(MarketplaceAsset, asset_id)
    if not asset or asset.owner_id != user.id:
        raise HTTPException(status_code=404, detail="asset not found")
    return asset


def _asset_visible_to_user(db: Session, user: User, asset_id: str) -> bool:
    if asset_id.startswith("builtin:"):
        return any(asset["id"] == asset_id for asset in BUILTIN_ASSETS)
    asset = db.get(MarketplaceAsset, asset_id)
    return bool(
        asset
        and (
            asset.owner_id == user.id
            or (asset.status == "published" and asset.visibility == "public")
        )
    )


def _get_visible_asset(db: Session, user: User, asset_id: str) -> MarketplaceAsset:
    asset = db.get(MarketplaceAsset, asset_id)
    if not asset or not (
        asset.owner_id == user.id
        or (asset.status == "published" and asset.visibility == "public")
    ):
        raise HTTPException(status_code=404, detail="asset not found")
    return asset


def _new_workflow_slug(db: Session, user: User) -> str:
    for _ in range(10):
        slug = secrets.token_urlsafe(9).replace("/", "-").replace("+", "-")
        exists = db.scalar(
            select(SavedWorkflow.id).where(
                SavedWorkflow.owner_id == user.id,
                SavedWorkflow.url_slug == slug,
                SavedWorkflow.deleted_at.is_(None),
            )
        )
        if not exists:
            return slug
    raise HTTPException(status_code=503, detail="failed to allocate workflow URL")


def _require_thread_manager(db: Session, user: User, thread_id: str) -> CommunityThread:
    thread = db.get(CommunityThread, thread_id)
    if not thread or (thread.owner_id != user.id and not _is_platform_admin(user)):
        raise HTTPException(status_code=404, detail="thread not found")
    return thread


def _require_reply_manager(db: Session, user: User, reply_id: str) -> CommunityReply:
    reply = db.get(CommunityReply, reply_id)
    if not reply or (reply.owner_id != user.id and not _is_platform_admin(user)):
        raise HTTPException(status_code=404, detail="reply not found")
    return reply


@router.get("/assets")
def list_assets(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    kind: Annotated[str | None, Query()] = None,
    q: Annotated[str | None, Query()] = None,
    include_mine: Annotated[bool, Query()] = False,
) -> dict:
    if kind and kind not in ASSET_KINDS:
        raise HTTPException(status_code=400, detail="invalid asset kind")

    saved_ids = _saved_ids(db, user)
    rows = _builtin_assets(saved_ids)
    stmt = select(MarketplaceAsset, User).join(
        User, User.id == MarketplaceAsset.owner_id
    )
    visibility_filter = MarketplaceAsset.status == "published"
    if include_mine:
        visibility_filter = or_(visibility_filter, MarketplaceAsset.owner_id == user.id)
    stmt = stmt.where(visibility_filter).order_by(MarketplaceAsset.updated_at.desc())
    if kind:
        stmt = stmt.where(MarketplaceAsset.kind == kind)
        rows = [row for row in rows if row["kind"] == kind]
    if q:
        needle = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                MarketplaceAsset.title.ilike(needle),
                MarketplaceAsset.summary.ilike(needle),
                MarketplaceAsset.tags_json.ilike(needle),
            )
        )
        rows = [
            row
            for row in rows
            if q.lower()
            in f"{row['title']} {row.get('summary')} {' '.join(row.get('tags', []))}".lower()
        ]

    rows.extend(
        _asset_to_dict(asset, owner, saved_ids)
        for asset, owner in db.execute(stmt).all()
    )
    return {"ok": True, "data": rows}


@router.get("/assets/mine")
def list_my_assets(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    saved_ids = _saved_ids(db, user)
    rows = (
        db.execute(
            select(MarketplaceAsset)
            .where(MarketplaceAsset.owner_id == user.id)
            .order_by(MarketplaceAsset.updated_at.desc())
        )
        .scalars()
        .all()
    )
    return {"ok": True, "data": [_asset_to_dict(row, user, saved_ids) for row in rows]}


@router.post("/assets")
def create_asset(
    body: AssetIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    asset = MarketplaceAsset(
        owner_id=user.id,
        kind=body.kind,
        title=body.title.strip() or "Untitled asset",
        summary=body.summary,
        description=body.description,
        license=body.license,
        tags_json=json.dumps(body.tags),
        source_type=body.source_type,
        source_id=body.source_id,
        config_json=json.dumps(body.config) if body.config is not None else None,
    )
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return {"ok": True, "data": _asset_to_dict(asset, user, _saved_ids(db, user))}


@router.patch("/assets/{asset_id}")
def update_asset(
    asset_id: str,
    body: AssetPatch,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    asset = _get_owned_asset(db, user, asset_id)
    for field in ("title", "summary", "description", "license"):
        value = getattr(body, field)
        if value is not None:
            setattr(asset, field, value.strip() if isinstance(value, str) else value)
    if body.tags is not None:
        asset.tags_json = json.dumps(body.tags)
    if body.config is not None:
        asset.config_json = json.dumps(body.config)
    db.commit()
    db.refresh(asset)
    return {"ok": True, "data": _asset_to_dict(asset, user, _saved_ids(db, user))}


@router.post("/assets/{asset_id}/publish")
def publish_asset(
    asset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    asset = _get_owned_asset(db, user, asset_id)
    asset.status = "published"
    asset.visibility = "public"
    db.commit()
    db.refresh(asset)
    return {"ok": True, "data": _asset_to_dict(asset, user, _saved_ids(db, user))}


@router.post("/assets/{asset_id}/save")
def save_asset(
    asset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    if not _asset_visible_to_user(db, user, asset_id):
        raise HTTPException(status_code=404, detail="asset not found")
    exists = db.execute(
        select(MarketplaceSave).where(
            MarketplaceSave.user_id == user.id,
            MarketplaceSave.asset_id == asset_id,
        )
    ).scalar_one_or_none()
    if not exists:
        db.add(MarketplaceSave(user_id=user.id, asset_id=asset_id))
        db.commit()
    return {"ok": True, "data": {"asset_id": asset_id, "saved": True}}


@router.post("/assets/{asset_id}/import")
def import_workflow_asset(
    asset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    asset = _get_visible_asset(db, user, asset_id)
    if asset.kind != "workflow" or asset.source_type != "workflow":
        raise HTTPException(status_code=422, detail="该资源不是可导入的工作流")

    config = _json_obj(asset.config_json)
    spec = config.get("spec") if config else None
    if not isinstance(spec, dict):
        raise HTTPException(status_code=422, detail="工作流资源内容无效")

    row = SavedWorkflow(
        owner_id=user.id,
        url_slug=_new_workflow_slug(db, user),
        name=asset.title,
        definition_json=json.dumps(spec),
    )
    asset.downloads = (asset.downloads or 0) + 1
    db.add(row)
    db.commit()
    db.refresh(row)
    return {
        "ok": True,
        "data": {
            "asset_id": asset.id,
            "workflow_id": row.id,
            "url_slug": row.url_slug,
            "name": row.name,
            "imported": True,
        },
    }


@router.delete("/assets/{asset_id}")
def delete_asset(
    asset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    asset = _get_owned_asset(db, user, asset_id)
    saves = (
        db.execute(select(MarketplaceSave).where(MarketplaceSave.asset_id == asset_id))
        .scalars()
        .all()
    )
    for save in saves:
        db.delete(save)
    db.delete(asset)
    db.commit()
    return {"ok": True, "data": {"id": asset_id, "deleted": True}}


@router.delete("/assets/{asset_id}/save")
def unsave_asset(
    asset_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    rows = (
        db.execute(
            select(MarketplaceSave).where(
                MarketplaceSave.user_id == user.id,
                MarketplaceSave.asset_id == asset_id,
            )
        )
        .scalars()
        .all()
    )
    for row in rows:
        db.delete(row)
    db.commit()
    return {"ok": True, "data": {"asset_id": asset_id, "saved": False}}


def _thread_to_dict(thread: CommunityThread, owner: User, reply_count: int = 0) -> dict:
    return {
        "id": thread.id,
        "title": thread.title,
        "body": thread.body,
        "category": thread.category,
        "asset_id": thread.asset_id,
        "pinned": thread.pinned,
        "reply_count": reply_count,
        "author": owner.display_name or owner.username,
        "created_at": thread.created_at.isoformat() if thread.created_at else None,
        "updated_at": thread.updated_at.isoformat() if thread.updated_at else None,
    }


@router.get("/community/threads")
def list_threads(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    asset_id: Annotated[str | None, Query()] = None,
) -> dict:
    _ = user
    stmt = select(CommunityThread, User).join(User, User.id == CommunityThread.owner_id)
    if asset_id:
        stmt = stmt.where(CommunityThread.asset_id == asset_id)
    stmt = stmt.order_by(
        CommunityThread.pinned.desc(), CommunityThread.updated_at.desc()
    )
    rows = [_thread_to_dict(thread, owner) for thread, owner in db.execute(stmt).all()]
    return {"ok": True, "data": rows}


@router.post("/community/threads")
def create_thread(
    body: ThreadIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    if body.asset_id and not _asset_visible_to_user(db, user, body.asset_id):
        raise HTTPException(status_code=404, detail="asset not found")
    thread = CommunityThread(
        owner_id=user.id,
        title=body.title.strip() or "Untitled discussion",
        body=body.body.strip(),
        category=body.category.strip() or "general",
        asset_id=body.asset_id,
    )
    db.add(thread)
    db.commit()
    db.refresh(thread)
    return {"ok": True, "data": _thread_to_dict(thread, user)}


@router.patch("/community/threads/{thread_id}")
def update_thread(
    thread_id: str,
    body: ThreadPatch,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    thread = _require_thread_manager(db, user, thread_id)
    if body.title is not None:
        thread.title = body.title.strip() or "Untitled discussion"
    if body.body is not None:
        thread.body = body.body.strip()
    if body.category is not None:
        thread.category = body.category.strip() or "general"
    db.commit()
    db.refresh(thread)
    return {"ok": True, "data": _thread_to_dict(thread, user)}


@router.delete("/community/threads/{thread_id}")
def delete_thread(
    thread_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    thread = _require_thread_manager(db, user, thread_id)
    replies = (
        db.execute(select(CommunityReply).where(CommunityReply.thread_id == thread_id))
        .scalars()
        .all()
    )
    for reply in replies:
        db.delete(reply)
    db.delete(thread)
    db.commit()
    return {"ok": True, "data": {"id": thread_id, "deleted": True}}


@router.get("/community/threads/{thread_id}")
def get_thread(
    thread_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    _ = user
    row = db.execute(
        select(CommunityThread, User)
        .join(User, User.id == CommunityThread.owner_id)
        .where(CommunityThread.id == thread_id)
    ).one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="thread not found")
    thread, owner = row
    replies = db.execute(
        select(CommunityReply, User)
        .join(User, User.id == CommunityReply.owner_id)
        .where(CommunityReply.thread_id == thread_id)
        .order_by(CommunityReply.created_at.asc())
    ).all()
    return {
        "ok": True,
        "data": {
            **_thread_to_dict(thread, owner, len(replies)),
            "replies": [
                {
                    "id": reply.id,
                    "body": reply.body,
                    "author": reply_owner.display_name or reply_owner.username,
                    "created_at": (
                        reply.created_at.isoformat() if reply.created_at else None
                    ),
                }
                for reply, reply_owner in replies
            ],
        },
    }


@router.post("/community/threads/{thread_id}/replies")
def create_reply(
    thread_id: str,
    body: ReplyIn,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    if not db.get(CommunityThread, thread_id):
        raise HTTPException(status_code=404, detail="thread not found")
    reply = CommunityReply(
        thread_id=thread_id, owner_id=user.id, body=body.body.strip()
    )
    db.add(reply)
    db.commit()
    db.refresh(reply)
    return {
        "ok": True,
        "data": {
            "id": reply.id,
            "body": reply.body,
            "author": user.display_name or user.username,
            "created_at": reply.created_at.isoformat() if reply.created_at else None,
        },
    }


@router.patch("/community/replies/{reply_id}")
def update_reply(
    reply_id: str,
    body: ReplyPatch,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    reply = _require_reply_manager(db, user, reply_id)
    if body.body is not None:
        reply.body = body.body.strip()
    db.commit()
    db.refresh(reply)
    return {
        "ok": True,
        "data": {
            "id": reply.id,
            "body": reply.body,
            "author": user.display_name or user.username,
            "created_at": reply.created_at.isoformat() if reply.created_at else None,
        },
    }


@router.delete("/community/replies/{reply_id}")
def delete_reply(
    reply_id: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    reply = _require_reply_manager(db, user, reply_id)
    db.delete(reply)
    db.commit()
    return {"ok": True, "data": {"id": reply_id, "deleted": True}}

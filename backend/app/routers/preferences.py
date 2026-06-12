from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import User
from app.dependencies import get_current_user
from app.services import preferences as preferences_service

router = APIRouter()


class PreferenceUpdate(BaseModel):
    key: str
    value: Any


@router.get("")
def get_preferences(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """获取当前用户的所有偏好设置（含已知键默认值）。"""
    return {
        "ok": True,
        "data": preferences_service.get_all_preferences(db, user),
    }


@router.get("/{key}")
def get_preference(
    key: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """获取当前用户的指定偏好设置。"""
    return {
        "ok": True,
        "data": preferences_service.get_preference_value(db, user, key),
    }


@router.put("")
def update_preference(
    body: PreferenceUpdate,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """更新当前用户的偏好设置（upsert 模式）。"""
    result = preferences_service.upsert_preference(db, user, body.key, body.value)
    return {"ok": True, "data": result}


@router.delete("/{key}")
def delete_preference(
    key: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """删除当前用户的指定偏好设置。"""
    preferences_service.delete_preference(db, user, key)
    return {"ok": True, "data": {"deleted": True}}

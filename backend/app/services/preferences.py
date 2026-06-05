"""用户偏好设置 — 已知键注册、默认值与持久化。"""

from __future__ import annotations

import json
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import User, UserPreference

DATASET_SHOW_ANNOTATIONS = "dataset.showAnnotations"

DEFAULTS: dict[str, Any] = {
    DATASET_SHOW_ANNOTATIONS: True,
}

_MAX_KEY_LENGTH = 128


def _parse_json(value_json: str) -> Any:
    try:
        return json.loads(value_json)
    except json.JSONDecodeError:
        return value_json


def _serialize_value(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


def _validate_key(key: str) -> None:
    key = key.strip()
    if not key or len(key) > _MAX_KEY_LENGTH:
        raise HTTPException(status_code=422, detail="偏好键名无效")


def _validate_value(key: str, value: Any) -> Any:
    if key == DATASET_SHOW_ANNOTATIONS and not isinstance(value, bool):
        raise HTTPException(
            status_code=422,
            detail=f"偏好 {DATASET_SHOW_ANNOTATIONS} 必须为布尔值",
        )
    return value


def get_all_preferences(db: Session, user: User) -> dict[str, Any]:
    """返回用户偏好，已知键缺失时填充默认值。"""
    result = dict(DEFAULTS)
    prefs = (
        db.execute(select(UserPreference).where(UserPreference.user_id == user.id))
        .scalars()
        .all()
    )
    for pref in prefs:
        result[pref.key] = _parse_json(pref.value_json)
    return result


def get_preference_value(db: Session, user: User, key: str) -> Any:
    """获取单个偏好；已知键未设置时返回默认值，未知键返回 None。"""
    _validate_key(key)
    pref = db.execute(
        select(UserPreference).where(
            UserPreference.user_id == user.id,
            UserPreference.key == key,
        )
    ).scalar_one_or_none()

    if pref:
        return _parse_json(pref.value_json)
    if key in DEFAULTS:
        return DEFAULTS[key]
    return None


def upsert_preference(db: Session, user: User, key: str, value: Any) -> dict[str, Any]:
    """更新或创建偏好设置。"""
    _validate_key(key)
    value = _validate_value(key, value)
    value_json = _serialize_value(value)

    pref = db.execute(
        select(UserPreference).where(
            UserPreference.user_id == user.id,
            UserPreference.key == key,
        )
    ).scalar_one_or_none()

    if pref:
        pref.value_json = value_json
    else:
        pref = UserPreference(
            user_id=user.id,
            key=key,
            value_json=value_json,
        )
        db.add(pref)

    db.commit()
    return {"key": key, "value": value}


def delete_preference(db: Session, user: User, key: str) -> None:
    """删除偏好设置（不存在时静默成功）。"""
    _validate_key(key)
    pref = db.execute(
        select(UserPreference).where(
            UserPreference.user_id == user.id,
            UserPreference.key == key,
        )
    ).scalar_one_or_none()

    if pref:
        db.delete(pref)
        db.commit()

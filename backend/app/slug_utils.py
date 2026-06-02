"""工作区 slug 规范化与唯一性生成（供 router / service 共用）。"""

from __future__ import annotations

import random
import re
import string

from sqlalchemy import select
from sqlalchemy.orm import Session

_SLUG_RE = re.compile(r"[^a-z0-9]+")
SLUG_SUFFIX_LEN = 12
SLUG_SUFFIX_ALPHABET = string.ascii_lowercase + string.digits
FOLDER_SLUG_LEN = 20
FOLDER_SLUG_ALPHABET = string.ascii_letters + string.digits


def normalize_slug(name: str) -> str:
    s = name.strip().lower()
    s = _SLUG_RE.sub("-", s).strip("-")
    return s[:120] or "item"


def random_slug_suffix(
    length: int = SLUG_SUFFIX_LEN,
    alphabet: str = SLUG_SUFFIX_ALPHABET,
) -> str:
    return "".join(random.choices(alphabet, k=length))


def unique_project_slug(
    db: Session,
    model,
    workspace_id: int,
    name: str,
    slug_field: str = "slug",
    *,
    max_slug_len: int = 128,
) -> str:
    """项目 slug：始终为「规范化名称 + 随机后缀」，与是否重名无关。"""
    base = normalize_slug(name)
    reserve = 1 + SLUG_SUFFIX_LEN
    stem = (
        base[: max_slug_len - reserve] if len(base) + reserve > max_slug_len else base
    )
    while True:
        slug = f"{stem}-{random_slug_suffix()}"
        q = select(model).where(
            model.workspace_id == workspace_id,
            getattr(model, slug_field) == slug,
        )
        if db.execute(q).scalar_one_or_none() is None:
            return slug


def unique_slug_in_workspace(
    db: Session,
    model,
    workspace_id: int,
    base: str,
    slug_field: str = "slug",
    *,
    max_slug_len: int = 128,
) -> str:
    def taken(candidate: str) -> bool:
        q = select(model).where(
            model.workspace_id == workspace_id,
            getattr(model, slug_field) == candidate,
        )
        return db.execute(q).scalar_one_or_none() is not None

    if not taken(base):
        return base
    reserve = 1 + SLUG_SUFFIX_LEN
    stem = (
        base[: max_slug_len - reserve] if len(base) + reserve > max_slug_len else base
    )
    while True:
        slug = f"{stem}-{random_slug_suffix()}"
        if not taken(slug):
            return slug


def unique_folder_slug(db: Session, folder_model) -> str:
    """生成全局唯一的文件夹 slug（ProjectFolder.slug 表级唯一）。"""
    while True:
        slug = "".join(random.choices(FOLDER_SLUG_ALPHABET, k=FOLDER_SLUG_LEN))
        existing = db.execute(
            select(folder_model).where(folder_model.slug == slug)
        ).scalar_one_or_none()
        if not existing:
            return slug

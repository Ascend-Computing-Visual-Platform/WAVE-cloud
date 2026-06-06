from __future__ import annotations

from typing import Any

from typing import Literal

from pydantic import BaseModel


class WorkspaceCreate(BaseModel):
    slug: str | None = None
    display_name: str
    description: str | None = None
    visibility: str = "private"


class WorkspaceUpdate(BaseModel):
    display_name: str | None = None
    description: str | None = None
    visibility: str | None = None
    avatar_url: str | None = None


class WorkspaceDelete(BaseModel):
    confirm_name: str


class MemberRoleUpdate(BaseModel):
    role: str
    custom_role_id: int | None = None


class InviteCreate(BaseModel):
    email: str | None = None
    role: str = "member"
    expires_in_hours: int | None = 168


class MemberAdd(BaseModel):
    username: str | None = None
    emails: str | None = None
    role: str = "member"


class TeamCreate(BaseModel):
    name: str
    slug: str | None = None
    description: str | None = None
    visibility: str = "visible"


class ProjectCreate(BaseModel):
    name: str
    slug: str | None = None
    description: str | None = None
    visibility: str = "private"
    project_type: str = "general"
    folder_id: int | None = None
    folder_slug: str | None = None
    default_branch: str = "main"
    has_git: bool = False


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    visibility: str | None = None
    project_type: str | None = None


class FolderCreate(BaseModel):
    name: str
    description: str | None = None
    position: float = 0.0
    parent_id: int | None = None
    parent_slug: str | None = None


class FolderDelete(BaseModel):
    """删除文件夹时对其中项目的处理方式。"""

    project_action: Literal["move_to_parent", "archive"] = "move_to_parent"


class CustomRoleCreate(BaseModel):
    name: str
    description: str | None = None
    permissions: dict[str, Any] | None = None


class CustomRoleUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    permissions: dict[str, Any] | None = None


class VersionCreate(BaseModel):
    name: str
    notes: str | None = None
    image_ids: list[str] = []
    use_all_images: bool = False
    train_ratio: float = 0.8
    valid_ratio: float = 0.1
    test_ratio: float = 0.1
    # 按帧数拆分 (可选, 优先于 ratio)
    train_frames: int | None = None
    valid_frames: int | None = None
    test_frames: int | None = None
    resize_strategy: str = "stretch_512x512"
    preprocessing: list[dict[str, Any]] | None = None
    augmentation: list[dict[str, Any]] | None = None

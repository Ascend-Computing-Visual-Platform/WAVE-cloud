from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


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


class MemberRoleUpdate(BaseModel):
    role: str
    custom_role_id: int | None = None


class InviteCreate(BaseModel):
    email: str | None = None
    role: str = "member"
    expires_in_hours: int | None = 168


class TeamCreate(BaseModel):
    name: str
    slug: str | None = None
    description: str | None = None
    visibility: str = "visible"


class TeamUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    visibility: str | None = None


class TeamMemberAdd(BaseModel):
    user_id: int
    role: str = "member"


class TeamMemberRoleUpdate(BaseModel):
    role: str


class TeamProjectPermissionSet(BaseModel):
    permission: str


class ProjectCreate(BaseModel):
    name: str
    slug: str | None = None
    description: str | None = None
    visibility: str = "private"
    project_type: str = "general"
    folder_id: int | None = None
    default_branch: str = "main"
    has_git: bool = False


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    visibility: str | None = None
    project_type: str | None = None
    default_branch: str | None = None
    has_git: bool | None = None


class ProjectMove(BaseModel):
    folder_id: int | None = None


class CollaboratorSet(BaseModel):
    permission: str


class FolderCreate(BaseModel):
    name: str
    description: str | None = None
    position: float = 0.0


class FolderUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    position: float | None = None


class FolderPermissionEntry(BaseModel):
    subject_type: str
    subject_id: int
    permission: str


class FolderPermissionsBatch(BaseModel):
    permissions: list[FolderPermissionEntry] = Field(default_factory=list)


class CustomRoleCreate(BaseModel):
    name: str
    description: str | None = None
    permissions: dict[str, Any] | None = None


class CustomRoleUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    permissions: dict[str, Any] | None = None

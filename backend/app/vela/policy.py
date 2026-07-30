"""Server-owned WAVE Agent tool risk policy."""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class ApprovalRequirement(str, Enum):
    NONE = "none"
    EXPLICIT_REQUEST = "explicit_request"
    HUMAN_APPROVAL = "human_approval"
    SECOND_CONFIRMATION = "second_confirmation"


@dataclass(frozen=True)
class ToolPolicy:
    name: str
    risk_tier: int
    approval: ApprovalRequirement
    scopes: frozenset[str]
    mutates: bool = False


_READ = frozenset({"agent:read"})
_WORKFLOW_WRITE = frozenset({"agent:read", "agent:write"})
_TRAINING_READ = frozenset({"agent:read", "training:read"})
_DEPLOYMENT_READ = frozenset({"agent:read", "deployment:read"})

TOOL_POLICIES: dict[str, ToolPolicy] = {
    "projects_list": ToolPolicy("projects_list", 0, ApprovalRequirement.NONE, _READ),
    "projects_get": ToolPolicy("projects_get", 0, ApprovalRequirement.NONE, _READ),
    "project_overview": ToolPolicy(
        "project_overview", 0, ApprovalRequirement.NONE, _READ
    ),
    "datasets_list": ToolPolicy("datasets_list", 0, ApprovalRequirement.NONE, _READ),
    "datasets_get": ToolPolicy("datasets_get", 0, ApprovalRequirement.NONE, _READ),
    "dataset_audit": ToolPolicy("dataset_audit", 0, ApprovalRequirement.NONE, _READ),
    "versions_list": ToolPolicy("versions_list", 0, ApprovalRequirement.NONE, _READ),
    "training_status": ToolPolicy(
        "training_status", 0, ApprovalRequirement.NONE, _TRAINING_READ
    ),
    "training_logs": ToolPolicy(
        "training_logs", 0, ApprovalRequirement.NONE, _TRAINING_READ
    ),
    "models_list": ToolPolicy("models_list", 0, ApprovalRequirement.NONE, _READ),
    "models_get": ToolPolicy("models_get", 0, ApprovalRequirement.NONE, _READ),
    "deployment_status": ToolPolicy(
        "deployment_status", 0, ApprovalRequirement.NONE, _DEPLOYMENT_READ
    ),
    "proposals_get": ToolPolicy("proposals_get", 0, ApprovalRequirement.NONE, _READ),
    "workflow_create": ToolPolicy(
        "workflow_create",
        1,
        ApprovalRequirement.EXPLICIT_REQUEST,
        _WORKFLOW_WRITE,
        True,
    ),
    "training_prepare": ToolPolicy(
        "training_prepare",
        2,
        ApprovalRequirement.HUMAN_APPROVAL,
        frozenset({"agent:write", "training:create"}),
        True,
    ),
    "deployment_prepare": ToolPolicy(
        "deployment_prepare",
        2,
        ApprovalRequirement.HUMAN_APPROVAL,
        frozenset({"agent:write", "deployment:create"}),
        True,
    ),
    "proposal_resolve": ToolPolicy(
        "proposal_resolve",
        2,
        ApprovalRequirement.HUMAN_APPROVAL,
        frozenset({"agent:write"}),
        True,
    ),
    "compute_release": ToolPolicy(
        "compute_release",
        3,
        ApprovalRequirement.SECOND_CONFIRMATION,
        frozenset({"agent:write", "training:create"}),
        True,
    ),
    "deployment_delete": ToolPolicy(
        "deployment_delete",
        3,
        ApprovalRequirement.SECOND_CONFIRMATION,
        frozenset({"agent:write", "deployment:create"}),
        True,
    ),
    "deployment_key_rotate": ToolPolicy(
        "deployment_key_rotate",
        3,
        ApprovalRequirement.SECOND_CONFIRMATION,
        frozenset({"agent:write", "deployment:create"}),
        True,
    ),
}

_BANNED_TOOL_NAMES = frozenset(
    {
        "shell",
        "execute_shell",
        "execute_shell_readonly",
        "python_exec",
        "docker_exec",
        "executor_poll",
        "executor_command",
    }
)


class ToolPolicyError(ValueError):
    pass


def policy_for(tool_name: str) -> ToolPolicy:
    normalized = tool_name.strip()
    if normalized in _BANNED_TOOL_NAMES:
        raise ToolPolicyError(f"通用执行器工具已关闭：{normalized}")
    try:
        return TOOL_POLICIES[normalized]
    except KeyError as exc:
        raise ToolPolicyError(f"未注册的 WAVE Agent 工具：{normalized}") from exc


def require_scopes(tool_name: str, granted: set[str] | frozenset[str]) -> ToolPolicy:
    policy = policy_for(tool_name)
    missing = policy.scopes.difference(granted)
    if missing:
        raise ToolPolicyError(f"Token 缺少作用域：{', '.join(sorted(missing))}")
    return policy


def may_execute_directly(tool_name: str) -> bool:
    return policy_for(tool_name).approval in {
        ApprovalRequirement.NONE,
        ApprovalRequirement.EXPLICIT_REQUEST,
    }

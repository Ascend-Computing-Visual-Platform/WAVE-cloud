"""Strict, no-best-guess planning for grounded annotation conversations."""

from __future__ import annotations

import json
import re
from typing import Any, Callable

from pydantic import ValidationError

from app.copilot.annotation.context import evaluate_annotation_readiness
from app.copilot.annotation.contracts import (
    AnnotationActionDraft,
    AnnotationContextCapsule,
    AnnotationPlan,
)
from app.copilot.llm import extract_json_from_llm_content, invoke_llm_prompt
from app.copilot.context import get_run_context


ALLOWED_NAVIGATION_PATTERNS = (
    re.compile(r"^/copilot(?:\?.*)?$"),
    re.compile(r"^/projects/[^/]+/(?:upload|annotate|dataset)(?:\?.*)?$"),
)

_ARGUMENT_SCOPE_FIELDS = {
    "workspace_id": "workspace_id",
    "workspace_slug": "workspace_slug",
    "project_id": "project_id",
    "project_slug": "project_slug",
    "dataset_id": "dataset_id",
    "batch_id": "batch_id",
    "image_id": "image_id",
}

_ArgumentValidator = Callable[[Any], bool]


def _is_string(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _is_integer(value: Any) -> bool:
    return type(value) is int


def _is_string_list(value: Any) -> bool:
    return isinstance(value, list) and all(_is_string(item) for item in value)


# Arguments remain a public JSON object, but their content is deliberately
# closed by action type.  In particular, no action accepts arbitrary nested
# payloads: a model cannot smuggle a different resource ID through an alias or
# a child object before an executor has an explicitly reviewed schema for it.
_ACTION_ARGUMENT_RULES: dict[str, dict[str, Any]] = {
    "create_project": {
        "required": {"workspace_id", "name", "project_type"},
        "scope_required": {"workspace_id"},
        "allowed": {
            "workspace_id": _is_integer,
            "name": _is_string,
            "project_type": _is_string,
        },
    },
    "apply_label_schema": {
        "required": {"dataset_id", "label_names"},
        "scope_required": {"dataset_id"},
        "allowed": {
            "dataset_id": _is_string,
            "label_names": _is_string_list,
        },
    },
    "update_annotation_template": {
        "required": {"project_id", "template"},
        "scope_required": {"project_id"},
        "allowed": {
            "project_id": _is_integer,
            "template": _is_string,
        },
    },
    "transition_annotation_batch": {
        "required": {"batch_id", "status"},
        "scope_required": {"batch_id"},
        "allowed": {
            "batch_id": _is_string,
            "status": _is_string,
        },
    },
    "navigate": {
        "required": {"path"},
        "scope_required": set(),
        "allowed": {"path": _is_string},
    },
}

# The action name remains part of the closed public contract for a future apply
# registry.  Planning it is unsafe until a separately reviewed geometry payload
# schema and a server capability probe exist.
_PLANNER_DISABLED_ACTIONS = {"save_annotation"}


def _fallback_reply(capsule: AnnotationContextCapsule) -> str:
    """Return a useful response from server-derived readiness only."""

    messages = {
        "scope_resolved": "请先选择有效的项目和数据集。",
        "images_available": "请先上传至少一张图片。",
        "label_schema_ready": "请先定义至少一个标签。",
        "template_valid": "请先修复标注模板。",
        "batch_assigned": "请先分配标注批次。",
        "editor_changes_saved": "请先保存编辑后再继续。",
    }
    for check in evaluate_annotation_readiness(capsule):
        if check.blocking and not check.passed:
            return messages.get(check.code, check.message)
    return "标注条件已就绪，可以继续标注。"


def _no_action_plan(capsule: AnnotationContextCapsule) -> AnnotationPlan:
    return AnnotationPlan(
        intent="annotation_setup",
        reply=_fallback_reply(capsule),
        mission_update={},
        proposed_actions=[],
        navigation=None,
    )


def build_annotation_planner_prompt(capsule: AnnotationContextCapsule) -> str:
    """Ask for the sole permitted output shape using the resolved capsule."""

    capsule_json = json.dumps(capsule.model_dump(), ensure_ascii=False, sort_keys=True)
    return (
        "You are an annotation planning assistant. Use only the resolved, "
        "redacted server capsule below. Never infer missing identifiers or "
        "capabilities. Return JSON only with exactly this top-level shape:\n"
        '{"intent":"annotation_setup","reply":"string","mission_update":{},'
        '"proposed_actions":[],"navigation":null}\n'
        "Every proposed action must use the closed action vocabulary, include "
        "scope and requires_approval, use only its action-specific flat "
        "arguments, and must be grounded in the capsule. Every write action "
        "requires approval. Do not propose save_annotation; it is unavailable "
        "until a typed geometry contract is introduced.\n"
        f"CAPSULE:\n{capsule_json}"
    )


def _scope_matches(value: Any, expected: Any) -> bool:
    return expected is not None and value == expected


def _action_is_grounded(
    action: AnnotationActionDraft, capsule: AnnotationContextCapsule
) -> bool:
    """Validate every supplied scope/identifier against the resolved capsule."""

    if action.action_type in _PLANNER_DISABLED_ACTIONS:
        return False
    rules = _ACTION_ARGUMENT_RULES[action.action_type]
    allowed_arguments: dict[str, _ArgumentValidator] = rules["allowed"]
    arguments = action.arguments
    if set(arguments) - set(allowed_arguments):
        return False
    if not rules["required"].issubset(arguments):
        return False
    if not all(
        validator(arguments[name])
        for name, validator in allowed_arguments.items()
        if name in arguments
    ):
        return False
    if action.action_type != "navigate" and not action.requires_approval:
        return False

    scope = action.scope
    if any(getattr(scope, field) is None for field in rules["scope_required"]):
        return False
    for field in _ARGUMENT_SCOPE_FIELDS:
        actual = getattr(scope, field)
        if actual is not None and not _scope_matches(actual, getattr(capsule.scope, field)):
            return False

    for argument, field in _ARGUMENT_SCOPE_FIELDS.items():
        if argument in action.arguments and not _scope_matches(
            action.arguments[argument], getattr(capsule.scope, field)
        ):
            return False

    if action.action_type == "navigate":
        return _is_allowed_navigation(arguments["path"])

    return action.action_type in capsule.capabilities.allowed_write_tools


def _is_allowed_navigation(path: str) -> bool:
    return any(pattern.fullmatch(path) for pattern in ALLOWED_NAVIGATION_PATTERNS)


def _navigation_is_grounded(navigation: dict[str, str] | None) -> bool:
    if navigation is None:
        return True
    return set(navigation) == {"path"} and _is_allowed_navigation(navigation["path"])


def parse_annotation_plan(
    raw: str | dict[str, Any] | None, capsule: AnnotationContextCapsule
) -> AnnotationPlan:
    """Parse model content; any malformed or ungrounded result becomes no-op."""

    try:
        if raw is None:
            return _no_action_plan(capsule)
        payload: Any
        if isinstance(raw, str):
            payload = json.loads(extract_json_from_llm_content(raw))
        elif isinstance(raw, dict):
            payload = raw
        else:
            return _no_action_plan(capsule)
        plan = AnnotationPlan.model_validate(payload)
    except (json.JSONDecodeError, TypeError, ValidationError, ValueError):
        return _no_action_plan(capsule)

    if not _navigation_is_grounded(plan.navigation):
        return _no_action_plan(capsule)
    if not all(_action_is_grounded(action, capsule) for action in plan.proposed_actions):
        return _no_action_plan(capsule)
    return plan


def plan_annotation_actions(capsule: AnnotationContextCapsule) -> AnnotationPlan:
    """Ask the LLM for a draft only; this function never executes an action."""

    try:
        prompt = build_annotation_planner_prompt(capsule)
        try:
            injected = get_run_context().planner_callable
        except RuntimeError:
            injected = None
        raw = injected(prompt) if injected is not None else invoke_llm_prompt(prompt)
    except Exception:
        raw = None
    return parse_annotation_plan(raw, capsule)

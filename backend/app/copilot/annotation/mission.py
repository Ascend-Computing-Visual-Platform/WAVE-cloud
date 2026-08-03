"""Deterministic reduction of grounded annotation state into a Mission."""

from __future__ import annotations

from typing import Any

from app.copilot.annotation.context import evaluate_annotation_readiness
from app.copilot.annotation.contracts import (
    AnnotationContextCapsule,
    AnnotationMission,
    AnnotationPlan,
    VerificationResult,
)


def _explanatory_update(plan: AnnotationPlan | None, field: str) -> str | None:
    if plan is None:
        return None
    value = plan.mission_update.get(field)
    return value if isinstance(value, str) and value.strip() else None


def reduce_annotation_mission(
    previous: AnnotationMission | None,
    capsule: AnnotationContextCapsule,
    plan: AnnotationPlan | None = None,
    verification: VerificationResult | None = None,
) -> AnnotationMission:
    """Build Mission from server facts, not model-supplied scope or progress."""

    readiness = evaluate_annotation_readiness(capsule)
    blockers = [check.message for check in readiness if check.blocking and not check.passed]
    if verification is not None and not verification.verified:
        reason = next(
            (str(item["reason"]) for item in verification.evidence if item.get("reason")),
            "标注操作未通过独立验证",
        )
        blockers.append(reason)
    progress = capsule.data.annotation_counts

    goal = (
        _explanatory_update(plan, "goal")
        or capsule.task.user_goal
        or (previous.goal if previous else "")
    )
    task_type = _explanatory_update(plan, "task_type") or capsule.task.task_type
    next_step = _explanatory_update(plan, "next_recommended_step")

    if verification is not None:
        latest_evidence = verification.evidence
    else:
        latest_evidence = [
            {"code": check.code, "passed": check.passed, "evidence": check.evidence}
            for check in readiness
        ]

    if verification is not None and not verification.verified:
        status = "blocked"
        current_step = "verification"
    elif blockers:
        status = "blocked"
        current_step = next(
            check.code for check in readiness if check.blocking and not check.passed
        )
    elif progress.image_count and progress.completed_count >= progress.image_count:
        status = "completed"
        current_step = "complete"
    elif progress.in_progress_count or progress.batch_status == "annotating":
        status = "annotating"
        current_step = "annotation"
    else:
        status = "ready"
        current_step = "annotation"

    return AnnotationMission(
        goal=goal,
        task_type=task_type,
        scope=capsule.scope,
        label_schema={
            "label_names": capsule.schema.label_names,
            "geometry_types": capsule.schema.geometry_types,
            "template_version": capsule.schema.template_version,
            "template_valid": capsule.schema.template_valid,
        },
        readiness_checks=readiness,
        progress=progress,
        blockers=blockers,
        current_step=current_step,
        next_recommended_step=next_step,
        latest_evidence=latest_evidence,
        status=status,
    )

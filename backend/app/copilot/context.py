"""Per-invocation context for graph nodes (db session + user)."""

from __future__ import annotations

from contextvars import ContextVar
from dataclasses import dataclass
from typing import Callable

from sqlalchemy.orm import Session

from app.copilot.annotation.contracts import AnnotationContextHint
from app.db_models import User


PlannerCallable = Callable[[str], str | dict | None]


@dataclass
class CopilotRunContext:
    db: Session
    user: User
    session_id: str
    on_event: object | None = None  # callable[[dict], None] optional
    annotation_hint: AnnotationContextHint | None = None
    planner_callable: PlannerCallable | None = None


_run_ctx: ContextVar[CopilotRunContext | None] = ContextVar(
    "copilot_run_ctx", default=None
)


def set_run_context(ctx: CopilotRunContext) -> None:
    _run_ctx.set(ctx)


def get_run_context() -> CopilotRunContext:
    ctx = _run_ctx.get()
    if ctx is None:
        raise RuntimeError("Copilot run context not set")
    return ctx


def emit_event(event: dict) -> None:
    ctx = _run_ctx.get()
    if ctx and ctx.on_event and callable(ctx.on_event):
        ctx.on_event(event)

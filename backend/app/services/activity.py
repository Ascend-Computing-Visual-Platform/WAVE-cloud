"""Activity feed for shell Activity panel."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import CopilotSession, TrainingJob, User


def build_activity_feed(
    db: Session, user: User, *, limit: int = 20
) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []

    jobs = (
        db.execute(
            select(TrainingJob)
            .where(TrainingJob.owner_id == user.id)
            .order_by(TrainingJob.updated_at.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    for j in jobs:
        items.append(
            {
                "id": j.id,
                "type": "job",
                "title": j.name,
                "status": j.status,
                "subtitle": j.mode,
                "updated_at": j.updated_at.isoformat() if j.updated_at else None,
                "href": f"/train/monitor?job={j.id}",
            }
        )

    sessions = (
        db.execute(
            select(CopilotSession)
            .where(CopilotSession.owner_id == user.id)
            .order_by(CopilotSession.updated_at.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    for s in sessions:
        items.append(
            {
                "id": s.id,
                "type": "copilot",
                "title": (s.goal_text or "Copilot 会话")[:120],
                "status": s.status,
                "subtitle": "AI 助手",
                "updated_at": s.updated_at.isoformat() if s.updated_at else None,
                "href": f"/copilot?session={s.id}",
            }
        )

    items.sort(key=lambda x: x.get("updated_at") or "", reverse=True)
    return items[:limit]

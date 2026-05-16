from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter

router = APIRouter()


@router.get("/")
def list_jobs() -> dict:
    return {
        "ok": True,
        "data": [
            {
                "id": "job-placeholder",
                "name": "示例任务（后端占位）",
                "status": "queued",
                "mode": "cloud",
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        ],
    }


@router.post("/{job_id}/migrate")
def migrate(job_id: str) -> dict:
    return {"ok": True, "data": {"accepted": True, "job_id": job_id}}

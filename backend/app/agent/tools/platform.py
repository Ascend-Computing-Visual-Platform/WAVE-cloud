"""Tier 0 & Tier 1 平台工具。

直接操作数据库，复用与 router 层相同的查询逻辑。
工具函数通过 LangChain @tool 装饰器注册。
"""

from __future__ import annotations

import json
from typing import Any

from langchain_core.tools import tool
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.agent.schemas import (
    AnnotationDetailInput,
    DatasetCreateInput,
    DatasetIdInput,
    DslTranslateInput,
    EmptyInput,
    ExportAnnotationsInput,
    JobCreateInput,
    JobIdInput,
    JobUpdateInput,
    LogsIngestInput,
    MetricsIngestInput,
    ModelIdInput,
    RepoCreateInput,
    SearchInput,
    WorkflowValidateInput,
)
from app.db_models import (
    AnnotationTask,
    CodeArtsBinding,
    Dataset,
    DatasetImage,
    ModelFile,
    TrainingJob,
    User,
)
from app.realtime import emit_job_log, emit_job_metrics, metrics_payload
from app.services import jobs as jobs_service


def _get_db() -> Session:
    """获取数据库会话（工具内部使用）。"""
    from app.database import SessionLocal

    return SessionLocal()


# ---------------------------------------------------------------------------
# Tier 0 — 只读工具
# ---------------------------------------------------------------------------


@tool("get_user_profile", args_schema=EmptyInput)
def get_user_profile_tool(user_id: int) -> str:
    """获取当前用户的基本信息，包括 id、用户名、显示名、邮箱和创建时间。"""
    db = _get_db()
    try:
        user = db.get(User, user_id)
        if not user:
            return json.dumps({"ok": False, "error": "用户不存在"}, ensure_ascii=False)
        return json.dumps(
            {
                "ok": True,
                "data": {
                    "id": user.id,
                    "username": user.username,
                    "display_name": user.display_name,
                    "email": user.email,
                    "avatar_url": user.avatar_url,
                    "created_at": (
                        user.created_at.isoformat() if user.created_at else None
                    ),
                },
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("get_platform_overview", args_schema=EmptyInput)
def get_platform_overview_tool(user_id: int) -> str:
    """获取平台聚合概览：数据集数量、训练任务数量及状态分布、模型文件数量、代码仓库数量。"""
    db = _get_db()
    try:
        dataset_count = (
            db.execute(
                select(func.count())
                .select_from(Dataset)
                .where(Dataset.owner_id == user_id)
            ).scalar_one()
        )
        model_count = (
            db.execute(
                select(func.count())
                .select_from(ModelFile)
                .where(ModelFile.owner_id == user_id)
            ).scalar_one()
        )
        repo_count = (
            db.execute(
                select(func.count())
                .select_from(CodeArtsBinding)
                .where(CodeArtsBinding.owner_id == user_id)
            ).scalar_one()
        )
        # 任务状态分布
        job_rows = (
            db.execute(
                select(TrainingJob.status, func.count())
                .where(TrainingJob.owner_id == user_id)
                .group_by(TrainingJob.status)
            ).all()
        )
        job_status_dist = {status: cnt for status, cnt in job_rows}
        job_total = sum(job_status_dist.values())

        return json.dumps(
            {
                "ok": True,
                "data": {
                    "datasets": dataset_count,
                    "training_jobs": {
                        "total": job_total,
                        "by_status": job_status_dist,
                    },
                    "model_files": model_count,
                    "code_repos": repo_count,
                },
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("list_datasets", args_schema=EmptyInput)
def list_datasets_tool(user_id: int) -> str:
    """列出当前用户的所有数据集，返回 id、名称、图片数量和最后更新时间。"""
    db = _get_db()
    try:
        rows = (
            db.execute(
                select(Dataset)
                .where(Dataset.owner_id == user_id)
                .order_by(Dataset.updated_at.desc())
            )
            .scalars()
            .all()
        )
        out = []
        for d in rows:
            cnt = db.execute(
                select(func.count())
                .select_from(DatasetImage)
                .where(DatasetImage.dataset_id == d.id)
            ).scalar_one()
            out.append(
                {
                    "id": d.id,
                    "name": d.name,
                    "image_count": int(cnt or 0),
                    "updated_at": (
                        d.updated_at.isoformat()
                        if d.updated_at
                        else d.created_at.isoformat()
                    ),
                }
            )
        return json.dumps({"ok": True, "data": out}, ensure_ascii=False)
    finally:
        db.close()


@tool("list_dataset_images", args_schema=DatasetIdInput)
def list_dataset_images_tool(user_id: int, dataset_id: str) -> str:
    """列出指定数据集下的所有图片，返回 id、文件名和上传时间。"""
    db = _get_db()
    try:
        d = db.get(Dataset, dataset_id)
        if not d or d.owner_id != user_id:
            return json.dumps(
                {"ok": False, "error": "数据集不存在"}, ensure_ascii=False
            )
        imgs = (
            db.execute(
                select(DatasetImage).where(DatasetImage.dataset_id == dataset_id)
            )
            .scalars()
            .all()
        )
        return json.dumps(
            {
                "ok": True,
                "data": [
                    {
                        "id": x.id,
                        "filename": x.filename,
                        "created_at": x.created_at.isoformat() if x.created_at else None,
                    }
                    for x in imgs
                ],
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("get_annotation_progress", args_schema=DatasetIdInput)
def get_annotation_progress_tool(user_id: int, dataset_id: str) -> str:
    """获取指定数据集的标注进度统计：pending/in_progress/completed/skipped 各状态数量与百分比。"""
    db = _get_db()
    try:
        d = db.get(Dataset, dataset_id)
        if not d or d.owner_id != user_id:
            return json.dumps(
                {"ok": False, "error": "数据集不存在"}, ensure_ascii=False
            )
        tasks = (
            db.execute(
                select(AnnotationTask).where(AnnotationTask.dataset_id == dataset_id)
            )
            .scalars()
            .all()
        )
        total = len(tasks)
        by_status: dict[str, int] = {}
        for t in tasks:
            by_status[t.status] = by_status.get(t.status, 0) + 1

        progress = {}
        for status, count in by_status.items():
            progress[status] = {
                "count": count,
                "percent": round(count / total * 100, 1) if total > 0 else 0,
            }

        return json.dumps(
            {
                "ok": True,
                "data": {
                    "dataset_id": dataset_id,
                    "total": total,
                    "progress": progress,
                },
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("get_annotation_detail", args_schema=AnnotationDetailInput)
def get_annotation_detail_tool(
    user_id: int, dataset_id: str, task_id: str
) -> str:
    """获取单个标注任务的详细标注数据（标注框 JSON、图片尺寸等）。"""
    db = _get_db()
    try:
        d = db.get(Dataset, dataset_id)
        if not d or d.owner_id != user_id:
            return json.dumps(
                {"ok": False, "error": "数据集不存在"}, ensure_ascii=False
            )
        t = db.get(AnnotationTask, task_id)
        if not t or t.dataset_id != dataset_id:
            return json.dumps(
                {"ok": False, "error": "标注任务不存在"}, ensure_ascii=False
            )
        img = db.get(DatasetImage, t.image_id)
        ann = json.loads(t.annotation_json) if t.annotation_json else None
        return json.dumps(
            {
                "ok": True,
                "data": {
                    "task_id": t.id,
                    "image_id": t.image_id,
                    "filename": img.filename if img else None,
                    "status": t.status,
                    "annotations": ann,
                },
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("export_annotations", args_schema=ExportAnnotationsInput)
def export_annotations_tool(
    user_id: int, dataset_id: str, format: str = "json"
) -> str:
    """导出数据集的标注数据，支持 json 和 coco 格式。"""
    db = _get_db()
    try:
        d = db.get(Dataset, dataset_id)
        if not d or d.owner_id != user_id:
            return json.dumps(
                {"ok": False, "error": "数据集不存在"}, ensure_ascii=False
            )
        tasks = (
            db.execute(
                select(AnnotationTask).where(AnnotationTask.dataset_id == dataset_id)
            )
            .scalars()
            .all()
        )
        items = []
        for t in tasks:
            img = db.get(DatasetImage, t.image_id)
            ann = json.loads(t.annotation_json) if t.annotation_json else None
            items.append(
                {
                    "task_id": t.id,
                    "image_id": t.image_id,
                    "filename": img.filename if img else None,
                    "status": t.status,
                    "annotations": ann,
                }
            )
        if format == "coco":
            return json.dumps(
                {
                    "ok": True,
                    "data": {
                        "format": "coco",
                        "info": {"description": "stub"},
                        "stub": True,
                        "tasks": items,
                    },
                },
                ensure_ascii=False,
            )
        return json.dumps(
            {"ok": True, "data": {"format": "json", "tasks": items}},
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("list_jobs", args_schema=EmptyInput)
def list_jobs_tool(user_id: int) -> str:
    """列出当前用户的所有训练任务，返回 id、名称、状态、模式和更新时间。"""
    db = _get_db()
    try:
        rows = (
            db.execute(
                select(TrainingJob)
                .where(TrainingJob.owner_id == user_id)
                .order_by(TrainingJob.updated_at.desc())
            )
            .scalars()
            .all()
        )
        return json.dumps(
            {
                "ok": True,
                "data": [jobs_service.job_to_dict(j) for j in rows],
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("get_job_detail", args_schema=JobIdInput)
def get_job_detail_tool(user_id: int, job_id: str) -> str:
    """获取训练任务的完整详情，包括 git commit、checkpoint 路径、meta 版本等。"""
    db = _get_db()
    try:
        job = db.get(TrainingJob, job_id)
        if not job or job.owner_id != user_id:
            return json.dumps(
                {"ok": False, "error": "任务不存在"}, ensure_ascii=False
            )
        return json.dumps(
            {"ok": True, "data": jobs_service.job_to_dict(job)},
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("get_job_logs_snapshot", args_schema=JobIdInput)
def get_job_logs_snapshot_tool(user_id: int, job_id: str) -> str:
    """获取训练任务最近的日志快照。当前返回任务基本信息（日志历史需 Executor 支持）。"""
    db = _get_db()
    try:
        job = db.get(TrainingJob, job_id)
        if not job or job.owner_id != user_id:
            return json.dumps(
                {"ok": False, "error": "任务不存在"}, ensure_ascii=False
            )
        return json.dumps(
            {
                "ok": True,
                "data": {
                    "job_id": job.id,
                    "name": job.name,
                    "status": job.status,
                    "note": "日志历史需通过 Executor 或 Socket 缓冲获取，当前返回任务状态。",
                },
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("list_models", args_schema=EmptyInput)
def list_models_tool(user_id: int) -> str:
    """列出当前用户的所有模型文件，返回 id、文件名、大小和创建时间。"""
    db = _get_db()
    try:
        rows = (
            db.execute(
                select(ModelFile)
                .where(ModelFile.owner_id == user_id)
                .order_by(ModelFile.created_at.desc())
            )
            .scalars()
            .all()
        )
        return json.dumps(
            {
                "ok": True,
                "data": [
                    {
                        "id": r.id,
                        "filename": r.filename,
                        "size_bytes": r.size_bytes,
                        "created_at": r.created_at.isoformat() if r.created_at else None,
                    }
                    for r in rows
                ],
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("get_model_download_url", args_schema=ModelIdInput)
def get_model_download_url_tool(user_id: int, model_id: str) -> str:
    """获取模型文件的预签名下载链接（有效期 1 小时）。"""
    db = _get_db()
    try:
        mf = db.get(ModelFile, model_id)
        if not mf or mf.owner_id != user_id:
            return json.dumps(
                {"ok": False, "error": "模型不存在"}, ensure_ascii=False
            )
        from app.auth_utils import create_media_token
        from app.services import obs as obs_service

        url = obs_service.presign_get_url(mf.storage_key, 3600)
        if url:
            return json.dumps(
                {
                    "ok": True,
                    "data": {
                        "url": url,
                        "expires_at": obs_service.expires_at_iso(3600),
                    },
                },
                ensure_ascii=False,
            )
        tk = create_media_token(mf.storage_key, 3600)
        return json.dumps(
            {
                "ok": True,
                "data": {
                    "url": f"/api/media/model-file?tk={tk}",
                    "expires_at": obs_service.expires_at_iso(3600),
                },
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("list_repos", args_schema=EmptyInput)
def list_repos_tool(user_id: int) -> str:
    """列出当前用户已绑定的 CodeArts 训练代码仓库。"""
    db = _get_db()
    try:
        rows = (
            db.execute(
                select(CodeArtsBinding).where(CodeArtsBinding.owner_id == user_id)
            )
            .scalars()
            .all()
        )
        return json.dumps(
            {
                "ok": True,
                "data": [
                    {
                        "id": r.id,
                        "name": r.name,
                        "repo_url": r.repo_url,
                        "default_branch": r.default_branch,
                        "project_id": r.project_id,
                        "created_at": r.created_at.isoformat() if r.created_at else None,
                    }
                    for r in rows
                ],
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("validate_workflow", args_schema=WorkflowValidateInput)
def validate_workflow_tool(
    nodes: list[dict] | None = None, edges: list[dict] | None = None
) -> str:
    """验证画布工作流 JSON 的合法性（检查边引用的节点是否存在）。"""
    nodes = nodes or []
    edges = edges or []
    errors: list[str] = []
    node_ids = {n.get("id") for n in nodes if n.get("id")}
    for e in edges:
        if e.get("source") not in node_ids or e.get("target") not in node_ids:
            errors.append(f"edge {e.get('id')} references missing node")
    ok = len(errors) == 0
    return json.dumps(
        {"ok": True, "data": {"valid": ok, "errors": errors}},
        ensure_ascii=False,
    )


@tool("translate_dsl_to_code", args_schema=DslTranslateInput)
def translate_dsl_to_code_tool(
    nodes: list[dict] | None = None, edges: list[dict] | None = None
) -> str:
    """将画布 DSL 节点和边定义翻译为 PyTorch 代码预览。当前为 stub 实现。"""
    nodes = nodes or []
    edges = edges or []
    preview = (
        "# generated stub\nimport torch\nimport torch.nn as nn\n\n"
        f"# nodes={len(nodes)} edges={len(edges)}\n"
        "class Net(nn.Module):\n    def __init__(self):\n        super().__init__()\n"
        "        self.seq = nn.Sequential(nn.Conv2d(3, 16, 3, padding=1), nn.ReLU())\n"
        "    def forward(self, x):\n        return self.seq(x)\n"
    )
    return json.dumps(
        {"ok": True, "data": {"preview": preview, "commit_hint": "stub"}},
        ensure_ascii=False,
    )


@tool("get_full_status", args_schema=EmptyInput)
def get_full_status_tool(user_id: int) -> str:
    """获取用户所有资源的完整状态快照（数据集、任务、模型、仓库）。适用于用户问"总览"时使用。"""
    db = _get_db()
    try:
        dataset_count = (
            db.execute(
                select(func.count())
                .select_from(Dataset)
                .where(Dataset.owner_id == user_id)
            ).scalar_one()
        )
        model_count = (
            db.execute(
                select(func.count())
                .select_from(ModelFile)
                .where(ModelFile.owner_id == user_id)
            ).scalar_one()
        )
        repo_count = (
            db.execute(
                select(func.count())
                .select_from(CodeArtsBinding)
                .where(CodeArtsBinding.owner_id == user_id)
            ).scalar_one()
        )
        job_rows = (
            db.execute(
                select(TrainingJob.status, func.count())
                .where(TrainingJob.owner_id == user_id)
                .group_by(TrainingJob.status)
            ).all()
        )
        job_status_dist = {status: cnt for status, cnt in job_rows}

        # 最近的数据集
        recent_datasets = (
            db.execute(
                select(Dataset)
                .where(Dataset.owner_id == user_id)
                .order_by(Dataset.updated_at.desc())
                .limit(5)
            )
            .scalars()
            .all()
        )

        # 最近的任务
        recent_jobs = (
            db.execute(
                select(TrainingJob)
                .where(TrainingJob.owner_id == user_id)
                .order_by(TrainingJob.updated_at.desc())
                .limit(5)
            )
            .scalars()
            .all()
        )

        return json.dumps(
            {
                "ok": True,
                "data": {
                    "summary": {
                        "datasets": dataset_count,
                        "model_files": model_count,
                        "code_repos": repo_count,
                        "training_jobs": job_status_dist,
                    },
                    "recent_datasets": [
                        {"id": d.id, "name": d.name} for d in recent_datasets
                    ],
                    "recent_jobs": [
                        {
                            "id": j.id,
                            "name": j.name,
                            "status": j.status,
                            "mode": j.mode,
                        }
                        for j in recent_jobs
                    ],
                },
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("search_resources", args_schema=SearchInput)
def search_resources_tool(user_id: int, query: str) -> str:
    """在用户的全部资源中按关键词搜索（数据集名称、任务名称、模型文件名）。"""
    db = _get_db()
    try:
        q = f"%{query}%"
        results: dict[str, list[dict[str, Any]]] = {
            "datasets": [],
            "jobs": [],
            "models": [],
        }

        # 搜索数据集
        ds_rows = (
            db.execute(
                select(Dataset).where(
                    Dataset.owner_id == user_id, Dataset.name.ilike(q)
                )
            )
            .scalars()
            .all()
        )
        results["datasets"] = [{"id": d.id, "name": d.name} for d in ds_rows]

        # 搜索任务
        job_rows = (
            db.execute(
                select(TrainingJob).where(
                    TrainingJob.owner_id == user_id, TrainingJob.name.ilike(q)
                )
            )
            .scalars()
            .all()
        )
        results["jobs"] = [
            {"id": j.id, "name": j.name, "status": j.status} for j in job_rows
        ]

        # 搜索模型
        model_rows = (
            db.execute(
                select(ModelFile).where(
                    ModelFile.owner_id == user_id, ModelFile.filename.ilike(q)
                )
            )
            .scalars()
            .all()
        )
        results["models"] = [
            {"id": m.id, "filename": m.filename} for m in model_rows
        ]

        total = sum(len(v) for v in results.values())
        return json.dumps(
            {"ok": True, "data": {"query": query, "total_matches": total, "results": results}},
            ensure_ascii=False,
        )
    finally:
        db.close()


# ---------------------------------------------------------------------------
# Tier 1 — 低危写入工具
# ---------------------------------------------------------------------------


@tool("create_dataset", args_schema=DatasetCreateInput)
def create_dataset_tool(user_id: int, name: str, label_config: dict | None = None) -> str:
    """创建新数据集。名称和可选的标注标签配置（如 {"labels": ["cat", "dog"]}）。"""
    import json as _json

    db = _get_db()
    try:
        lc = _json.dumps(label_config) if label_config is not None else None
        d = Dataset(
            owner_id=user_id, name=name.strip() or "未命名", label_config_json=lc
        )
        db.add(d)
        db.commit()
        db.refresh(d)
        return json.dumps(
            {
                "ok": True,
                "data": {
                    "id": d.id,
                    "name": d.name,
                    "image_count": 0,
                    "created_at": d.created_at.isoformat() if d.created_at else None,
                },
            },
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("create_job", args_schema=JobCreateInput)
def create_job_tool(
    user_id: int, name: str, mode: str = "local", git_commit: str | None = None
) -> str:
    """创建新的训练任务。"""
    db = _get_db()
    try:
        job = TrainingJob(
            owner_id=user_id,
            name=name.strip() or "未命名任务",
            mode=mode,
            status="queued",
            git_commit=git_commit.strip() if git_commit else None,
            db_meta_version="meta-1",
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        return json.dumps(
            {"ok": True, "data": jobs_service.job_to_dict(job)},
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("update_job_status", args_schema=JobUpdateInput)
def update_job_status_tool(
    user_id: int,
    job_id: str,
    status: str | None = None,
    git_commit: str | None = None,
    obs_checkpoint_key: str | None = None,
) -> str:
    """更新训练任务的状态、commit 或 checkpoint 路径。"""
    db = _get_db()
    try:
        job = db.get(TrainingJob, job_id)
        if not job or job.owner_id != user_id:
            return json.dumps(
                {"ok": False, "error": "任务不存在"}, ensure_ascii=False
            )
        if status is not None:
            job.status = status.strip().lower()
        if git_commit is not None:
            job.git_commit = git_commit.strip() or None
        if obs_checkpoint_key is not None:
            job.obs_checkpoint_key = obs_checkpoint_key.strip() or None
        db.commit()
        db.refresh(job)
        return json.dumps(
            {"ok": True, "data": jobs_service.job_to_dict(job)},
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("start_job", args_schema=JobIdInput)
async def start_job_tool(user_id: int, job_id: str) -> str:
    """启动本地训练任务（标记为 running）。仅本地模式、状态为 queued 或 paused 的任务可启动。"""
    db = _get_db()
    try:
        job = db.get(TrainingJob, job_id)
        if not job or job.owner_id != user_id:
            return json.dumps(
                {"ok": False, "error": "任务不存在"}, ensure_ascii=False
            )
        if job.mode != "local":
            return json.dumps(
                {"ok": False, "error": "仅本地模式任务可本地运行"}, ensure_ascii=False
            )
        if job.status not in ("queued", "paused"):
            return json.dumps(
                {
                    "ok": False,
                    "error": f"当前状态 {job.status} 不可启动，需为 queued 或 paused",
                },
                ensure_ascii=False,
            )
        job.status = "running"
        db.commit()
        db.refresh(job)
        await emit_job_log(
            job.id,
            job.owner_id,
            f"[control] 任务「{job.name}」已标记为本地运行，等待 Agent 执行训练",
        )
        return json.dumps(
            {"ok": True, "data": jobs_service.job_to_dict(job)},
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("ingest_job_metrics", args_schema=MetricsIngestInput)
async def ingest_job_metrics_tool(
    user_id: int, job_id: str, loss: float, lr: float | None = None, epoch: float | None = None
) -> str:
    """上报训练指标（loss、lr、epoch），通过 Socket 实时推送给前端。"""
    db = _get_db()
    try:
        job = db.get(TrainingJob, job_id)
        if not job:
            return json.dumps(
                {"ok": False, "error": "任务不存在"}, ensure_ascii=False
            )
        payload = metrics_payload(loss=loss, lr=lr, epoch=epoch, job_id=job.id)
        await emit_job_metrics(job.id, job.owner_id, payload)
        return json.dumps(
            {"ok": True, "data": {"accepted": True, "job_id": job.id}},
            ensure_ascii=False,
        )
    finally:
        db.close()


@tool("ingest_job_logs", args_schema=LogsIngestInput)
async def ingest_job_logs_tool(user_id: int, job_id: str, line: str) -> str:
    """上报训练日志行，通过 Socket 实时推送给前端。"""
    db = _get_db()
    try:
        job = db.get(TrainingJob, job_id)
        if not job:
            return json.dumps(
                {"ok": False, "error": "任务不存在"}, ensure_ascii=False
            )
        if not line or not line.strip():
            return json.dumps(
                {"ok": False, "error": "日志内容不能为空"}, ensure_ascii=False
            )
        await emit_job_log(job.id, job.owner_id, line.strip())
        return json.dumps(
            {"ok": True, "data": {"accepted": True, "job_id": job.id}},
            ensure_ascii=False,
        )
    finally:
        db.close()


# ---------------------------------------------------------------------------
# 所有平台工具列表
# ---------------------------------------------------------------------------

PLATFORM_TOOLS = [
    # Tier 0
    get_user_profile_tool,
    get_platform_overview_tool,
    list_datasets_tool,
    list_dataset_images_tool,
    get_annotation_progress_tool,
    get_annotation_detail_tool,
    export_annotations_tool,
    list_jobs_tool,
    get_job_detail_tool,
    get_job_logs_snapshot_tool,
    list_models_tool,
    get_model_download_url_tool,
    list_repos_tool,
    validate_workflow_tool,
    translate_dsl_to_code_tool,
    get_full_status_tool,
    search_resources_tool,
    # Tier 1
    create_dataset_tool,
    create_job_tool,
    update_job_status_tool,
    start_job_tool,
    ingest_job_metrics_tool,
    ingest_job_logs_tool,
]

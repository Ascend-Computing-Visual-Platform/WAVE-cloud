"""RESTful workflow CRUD（工作流列表页 / 新版编辑器）。

职责边界：
- 挂载于 /api/workflows/*，按 url_slug 寻址。
- 使用 dict spec（DEFAULT_SPEC）存储与返回，含列表、创建、元数据 PATCH、删除。
- 与 workflows.py 并存：本模块为产品化 REST 面；workflows.py 保留 Copilot/GraphEditor 旧端点。

修改工作流行为时，请确认两个 router 是否都需要同步变更。
"""

from __future__ import annotations

import json
import secrets
from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.db_models import (
    Dataset,
    MarketplaceAsset,
    ModelFile,
    SavedWorkflow,
    User,
    Workspace,
)
from app.dependencies import get_current_user
from app.routers._workspace_utils import get_workspace_by_slug
from app.services.workflow_assistant import (
    EMPTY_SPEC,
    build_workflow_assistant_reply,
)

router = APIRouter()

DEFAULT_SPEC: dict[str, Any] = EMPTY_SPEC


class ChatRequest(BaseModel):
    message: str
    workflow: dict[str, Any] | None = None
    history: list[dict[str, Any]] = Field(default_factory=list)


class WorkflowSave(BaseModel):
    spec: dict[str, Any]
    name: str | None = None


class CreateWorkflowRequest(BaseModel):
    name: str | None = None
    workspace_id: str | None = None


class UpdateWorkflowMetaRequest(BaseModel):
    name: str | None = None
    url_slug: str | None = None
    folder_id: int | None = None


def _spec_counts(spec: dict[str, Any]) -> tuple[int, int]:
    inputs = spec.get("inputs") or []
    steps = spec.get("steps") or []
    return len(inputs) if isinstance(inputs, list) else 0, (
        len(steps) if isinstance(steps, list) else 0
    )


def _row_summary(row: SavedWorkflow) -> dict[str, Any]:
    try:
        spec = json.loads(row.definition_json)
    except json.JSONDecodeError:
        spec = DEFAULT_SPEC
    input_count, step_count = _spec_counts(spec)
    return {
        "id": row.id,
        "url_slug": row.url_slug,
        "name": row.name,
        "folder_id": row.folder_id,
        "updated_at": row.updated_at.isoformat() if row.updated_at else None,
        "input_count": input_count,
        "step_count": step_count,
        "spec": spec,
    }


@router.get("/")
def list_workflows(
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
    workspace_id: str | None = Query(default=None),
) -> dict:
    stmt = select(SavedWorkflow).where(
        SavedWorkflow.owner_id == user.id,
        SavedWorkflow.deleted_at.is_(None),
    )
    if workspace_id:
        workspace = db.execute(
            select(Workspace).where(Workspace.slug == workspace_id)
        ).scalar_one_or_none()
        if workspace:
            stmt = stmt.where(SavedWorkflow.workspace_id == workspace.id)
        else:
            return {"ok": True, "data": []}
    rows = db.scalars(stmt.order_by(SavedWorkflow.updated_at.desc())).all()
    return {"ok": True, "data": [_row_summary(r) for r in rows]}


@router.post("/")
def create_workflow(
    body: CreateWorkflowRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    slug = secrets.token_urlsafe(9).replace("/", "-").replace("+", "-")
    name = (body.name or "Custom Workflow").strip() or "Custom Workflow"
    workspace_id: int | None = None
    if body.workspace_id:
        workspace = get_workspace_by_slug(db, body.workspace_id)
        workspace_id = workspace.id
    row = SavedWorkflow(
        url_slug=slug,
        owner_id=user.id,
        workspace_id=workspace_id,
        definition_json=json.dumps(DEFAULT_SPEC),
        name=name,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"ok": True, "data": _row_summary(row)}


@router.post("/chat")
def workflow_chat(
    body: ChatRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    """场景化工作流对话：澄清关键变量或生成经过校验的 DAG 草稿。"""
    wf = body.workflow or DEFAULT_SPEC
    msg = body.message.strip()
    model_count = len(
        db.scalars(select(ModelFile.id).where(ModelFile.owner_id == user.id)).all()
    )
    dataset_count = len(
        db.scalars(select(Dataset.id).where(Dataset.owner_id == user.id)).all()
    )
    result = build_workflow_assistant_reply(
        msg,
        wf,
        history=body.history[-12:],
        capabilities={
            "registered_models": model_count,
            "available_datasets": dataset_count,
        },
    )
    return {"ok": True, "data": result}


# ---------------------------------------------------------------------------
# LLM 智能构建
# ---------------------------------------------------------------------------


async def _build_workflow_with_llm(
    message: str,
    current_wf: dict[str, Any],
) -> dict[str, Any] | None:
    """使用 LLM 根据用户描述构建工作流步骤。"""
    from app.copilot.llm import ainvoke_llm_json

    available_steps = _get_available_step_types()
    steps_desc = "\n".join(f"- {t}" for t in available_steps)

    prompt = f"""你是一个工作流构建助手。根据用户的描述，生成工作流步骤。

当前工作流定义：
{json.dumps(current_wf, ensure_ascii=False, indent=2)}

可用的步骤类型：
{steps_desc}

用户描述：{message}

请返回 JSON 格式，包含：
1. reply: 对用户的回复（中文，简短友好）
2. steps: 新增的步骤列表，每个步骤包含 type, name, inputs

注意：
- steps 中的 inputs 如果要引用上游步骤输出，使用 $steps.步骤名.输出名 格式
- 如果要引用工作流输入，使用 $inputs.输入名 格式
- 只返回 JSON，不要包含其他内容"""

    try:
        parsed = await ainvoke_llm_json(prompt)
        if parsed is None:
            return None

        reply = parsed.get("reply", "已更新工作流。")
        new_steps = parsed.get("steps", [])

        if new_steps:
            steps = list(current_wf.get("steps") or [])
            for step in new_steps:
                if isinstance(step, dict) and "type" in step:
                    if "name" not in step:
                        step["name"] = step["type"].split("/")[-1].split("@")[0]
                    if "inputs" not in step:
                        step["inputs"] = {}
                    steps.append(step)
            current_wf = {**current_wf, "steps": steps}

        return {"reply": reply, "updatedWorkflow": current_wf}
    except Exception:
        return None


def _get_available_step_types() -> list[str]:
    """获取所有可用的步骤类型。"""
    return [
        "wave/dataset_import@v1",
        "wave/video_stream@v1",
        "wave/api_datasource@v1",
        "wave/bounding_box_annotation@v1",
        "wave/polygon_annotation@v1",
        "wave/semantic_segmentation_annotation@v1",
        "wave/keypoint_annotation@v1",
        "wave/auto_annotation@v1",
        "wave/training_config@v1",
        "wave/data_augmentation@v1",
        "wave/hyperparameter_tuning@v1",
        "wave/training_monitor@v1",
        "wave/model_export@v1",
        "wave/api_deploy@v1",
        "wave/edge_deploy@v1",
        "wave/performance_optimize@v1",
        "wave/conditional_branch@v1",
        "wave/loop@v1",
        "wave/parallel@v1",
        "wave/error_handler@v1",
        "roboflow_core/object_detection@v1",
        "roboflow_core/filter@v1",
        "roboflow_core/detections_filter@v1",
        "roboflow_core/continue_if@v1",
        "roboflow_core/overlap@v1",
        "roboflow_core/rate_limiter@v1",
        "roboflow_core/delta_filter@v1",
        "roboflow_core/detections_consensus@v1",
    ]


# ---------------------------------------------------------------------------
# 规则引擎（LLM 不可用时的降级方案）
# ---------------------------------------------------------------------------


def _build_workflow_with_rules(
    message: str,
    current_wf: dict[str, Any],
) -> dict[str, Any]:
    """基于关键词规则构建工作流步骤。"""
    steps = list(current_wf.get("steps") or [])
    msg = message.lower()
    reply = "已收到你的描述，可在右侧画布继续编辑。"

    # 数据集 / 图片导入
    if (
        "数据集" in message
        or "dataset" in msg
        or "上传" in message
        or "upload" in msg
        or "图片" in message
    ):
        steps.append(
            {
                "type": "wave/dataset_import@v1",
                "name": "dataset_import",
                "inputs": {"project_id": "", "split": "all"},
            }
        )
        reply = "已添加数据集导入步骤。"

    # 检测相关
    elif "检测" in message or "detect" in msg or "目标检测" in message:
        steps.append(
            {
                "type": "roboflow_core/object_detection@v1",
                "name": "detection",
                "inputs": {"image": "$inputs.image"},
            }
        )
        reply = "已添加目标检测步骤。"

    # 标注相关
    elif "标注" in message or "annotation" in msg:
        if "自动" in message or "auto" in msg:
            steps.append(
                {
                    "type": "wave/auto_annotation@v1",
                    "name": "auto_annotation",
                    "inputs": {
                        "images": "$inputs.image",
                        "model_id": "",
                        "confidence_threshold": 0.5,
                    },
                }
            )
            reply = "已添加自动标注步骤。"
        elif "多边形" in message or "polygon" in msg:
            steps.append(
                {
                    "type": "wave/polygon_annotation@v1",
                    "name": "polygon_annotation",
                    "inputs": {"images": "$inputs.image", "label_classes": ""},
                }
            )
            reply = "已添加多边形标注步骤。"
        else:
            steps.append(
                {
                    "type": "wave/bounding_box_annotation@v1",
                    "name": "bbox_annotation",
                    "inputs": {"images": "$inputs.image", "label_classes": ""},
                }
            )
            reply = "已添加 BoundingBox 标注步骤。"

    # 训练相关
    elif "训练" in message or "train" in msg:
        if "配置" in message or "config" in msg:
            steps.append(
                {
                    "type": "wave/training_config@v1",
                    "name": "training_config",
                    "inputs": {
                        "dataset_ref": "",
                        "architecture": "yolov8",
                        "epochs": 100,
                        "batch_size": 16,
                    },
                }
            )
            reply = "已添加训练配置步骤。"
        elif "监控" in message or "monitor" in msg:
            steps.append(
                {
                    "type": "wave/training_monitor@v1",
                    "name": "training_monitor",
                    "inputs": {"training_job_ref": ""},
                }
            )
            reply = "已添加训练监控步骤。"
        elif "增强" in message or "augment" in msg:
            steps.append(
                {
                    "type": "wave/data_augmentation@v1",
                    "name": "data_augmentation",
                    "inputs": {"dataset_ref": "", "preset": "medium"},
                }
            )
            reply = "已添加数据增强步骤。"
        else:
            steps.append(
                {
                    "type": "wave/training_config@v1",
                    "name": "training_config",
                    "inputs": {
                        "dataset_ref": "",
                        "architecture": "yolov8",
                        "epochs": 100,
                        "batch_size": 16,
                    },
                }
            )
            reply = "已添加训练配置步骤。"

    # 部署相关
    elif "部署" in message or "deploy" in msg:
        if "导出" in message or "export" in msg:
            steps.append(
                {
                    "type": "wave/model_export@v1",
                    "name": "model_export",
                    "inputs": {"model_id": "", "format": "onnx"},
                }
            )
            reply = "已添加模型导出步骤。"
        elif "边缘" in message or "edge" in msg:
            steps.append(
                {
                    "type": "wave/edge_deploy@v1",
                    "name": "edge_deploy",
                    "inputs": {"artifact_ref": "", "target": "jetson"},
                }
            )
            reply = "已添加边缘部署步骤。"
        else:
            steps.append(
                {
                    "type": "wave/api_deploy@v1",
                    "name": "api_deploy",
                    "inputs": {
                        "model_id": "",
                        "runtime": "dedicated",
                        "endpoint_name": "",
                    },
                }
            )
            reply = "已添加 API 部署步骤。"

    # 过滤相关
    elif "过滤" in message or "filter" in msg:
        steps.append(
            {
                "type": "roboflow_core/filter@v1",
                "name": "filter",
                "inputs": {},
            }
        )
        reply = "已添加过滤步骤。"

    # 优化相关
    elif "优化" in message or "optimize" in msg:
        steps.append(
            {
                "type": "wave/performance_optimize@v1",
                "name": "performance_optimize",
                "inputs": {"artifact_ref": "", "optimization": "quantize_int8"},
            }
        )
        reply = "已添加性能优化步骤。"

    # 条件分支
    elif "条件" in message or "分支" in message or "branch" in msg:
        steps.append(
            {
                "type": "wave/conditional_branch@v1",
                "name": "conditional_branch",
                "inputs": {"condition": "predictions.count > 0"},
            }
        )
        reply = "已添加条件分支步骤。"

    # 循环
    elif "循环" in message or "loop" in msg:
        steps.append(
            {
                "type": "wave/loop@v1",
                "name": "loop",
                "inputs": {"max_iterations": 10},
            }
        )
        reply = "已添加循环步骤。"

    # 视频流
    elif "视频" in message or "video" in msg or "摄像头" in message:
        steps.append(
            {
                "type": "wave/video_stream@v1",
                "name": "video_stream",
                "inputs": {"stream_url": "", "fps": 5},
            }
        )
        reply = "已添加视频流步骤。"

    current_wf = {**current_wf, "steps": steps}
    return {"reply": reply, "updatedWorkflow": current_wf}


@router.get("/{url_slug}")
def get_workflow(
    url_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.scalar(
        select(SavedWorkflow).where(
            SavedWorkflow.url_slug == url_slug,
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.is_(None),
        )
    )
    if not row:
        return {"ok": True, "data": DEFAULT_SPEC}
    try:
        spec = json.loads(row.definition_json)
    except json.JSONDecodeError:
        spec = DEFAULT_SPEC
    return {"ok": True, "data": spec}


@router.patch("/{url_slug}")
def update_workflow_meta(
    url_slug: str,
    body: UpdateWorkflowMetaRequest,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.scalar(
        select(SavedWorkflow).where(
            SavedWorkflow.url_slug == url_slug,
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.is_(None),
        )
    )
    if not row:
        raise HTTPException(status_code=404, detail="工作流不存在")

    new_slug = (body.url_slug or "").strip()
    if new_slug and new_slug != row.url_slug:
        conflict = db.scalar(
            select(SavedWorkflow).where(
                SavedWorkflow.url_slug == new_slug,
                SavedWorkflow.owner_id == user.id,
                SavedWorkflow.id != row.id,
                SavedWorkflow.deleted_at.is_(None),
            )
        )
        if conflict:
            raise HTTPException(status_code=409, detail="该 URL 已被占用")
        row.url_slug = new_slug

    if body.name is not None:
        name = body.name.strip()
        if name:
            row.name = name

    if body.folder_id is not None:
        row.folder_id = body.folder_id

    db.commit()
    db.refresh(row)
    return {"ok": True, "data": _row_summary(row)}


@router.post("/{url_slug}")
def save_workflow(
    url_slug: str,
    body: WorkflowSave,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.scalar(
        select(SavedWorkflow).where(
            SavedWorkflow.url_slug == url_slug,
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.is_(None),
        )
    )
    definition_json = json.dumps(body.spec)
    if row:
        row.definition_json = definition_json
        if body.name:
            row.name = body.name
    else:
        row = SavedWorkflow(
            url_slug=url_slug,
            owner_id=user.id,
            definition_json=definition_json,
            name=body.name or "Custom Workflow",
        )
        db.add(row)
    db.commit()
    return {"ok": True, "data": {"saved": True}}


@router.post("/{url_slug}/publish")
def publish_workflow(
    url_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.scalar(
        select(SavedWorkflow).where(
            SavedWorkflow.url_slug == url_slug,
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.is_(None),
        )
    )
    if not row:
        raise HTTPException(status_code=404, detail="工作流不存在，请先保存")

    try:
        spec = json.loads(row.definition_json)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=422, detail="工作流内容无效，无法发布") from exc

    asset = db.scalar(
        select(MarketplaceAsset)
        .where(
            MarketplaceAsset.owner_id == user.id,
            MarketplaceAsset.source_type == "workflow",
            MarketplaceAsset.source_id == row.url_slug,
        )
        .order_by(MarketplaceAsset.updated_at.desc())
        .limit(1)
    )
    step_count = len(spec.get("steps") or [])
    config = {
        "workflow_url": row.url_slug,
        "spec": spec,
    }
    if asset:
        asset.kind = "workflow"
        asset.title = row.name
        asset.summary = f"WAVE 低代码视觉工作流，共 {step_count} 个步骤。"
        asset.description = "由 WAVE 工作流编辑器发布，可在资源市场查看和复用。"
        asset.tags_json = json.dumps(["workflow", "low-code", "visual-ai"])
        asset.config_json = json.dumps(config)
    else:
        asset = MarketplaceAsset(
            owner_id=user.id,
            kind="workflow",
            title=row.name,
            summary=f"WAVE 低代码视觉工作流，共 {step_count} 个步骤。",
            description="由 WAVE 工作流编辑器发布，可在资源市场查看和复用。",
            tags_json=json.dumps(["workflow", "low-code", "visual-ai"]),
            source_type="workflow",
            source_id=row.url_slug,
            config_json=json.dumps(config),
        )
        db.add(asset)

    asset.status = "published"
    asset.visibility = "public"
    db.commit()
    db.refresh(asset)
    return {
        "ok": True,
        "data": {
            "asset_id": asset.id,
            "url_slug": row.url_slug,
            "status": "published",
            "visibility": "public",
        },
    }


@router.delete("/{url_slug}")
def delete_workflow(
    url_slug: str,
    db: Annotated[Session, Depends(get_db)],
    user: Annotated[User, Depends(get_current_user)],
) -> dict:
    row = db.scalar(
        select(SavedWorkflow).where(
            SavedWorkflow.url_slug == url_slug,
            SavedWorkflow.owner_id == user.id,
            SavedWorkflow.deleted_at.is_(None),
        )
    )
    if not row:
        raise HTTPException(status_code=404, detail="工作流不存在")
    row.deleted_at = datetime.now(UTC)
    db.commit()
    return {"ok": True, "data": {"deleted": True}}

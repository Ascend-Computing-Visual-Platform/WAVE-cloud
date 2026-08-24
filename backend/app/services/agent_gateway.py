"""Shared WAVE Agent Tool Gateway for built-in Agent, MCP, and REST adapters."""

from __future__ import annotations

import hashlib
import json
import logging
import math
import secrets
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Literal

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db_models import (
    AgentAuditEvent,
    AgentTurnTrace,
    BillingAccount,
    ComputeSession,
    CopilotPendingAction,
    CopilotSession,
    Dataset,
    DatasetImage,
    DeploymentService,
    ModelFile,
    Project,
    ProjectVersion,
    SavedWorkflow,
    TrainingJob,
    User,
    Workspace,
)
from app.services.compute_market import get_sku
from app.services.dataset_audit import compute_dataset_audit
from app.services.deployment_application import (
    DeploymentApplicationError,
    create_persistent_onnx_service,
    deployment_public_dict,
)
from app.services.jobs import job_to_dict, load_json_object
from app.services.model_deployment import (
    DeploymentRuntimeError,
    validate_onnx_model,
)
from app.services.permission_resolver import (
    get_workspace_member,
    perm_at_least,
    resolve_project_permission,
)
from app.services.workflow_assistant import validate_workflow_draft
from app.vela.policy import (
    ApprovalRequirement,
    ToolPolicyError,
    policy_for,
    require_scopes,
)
from app.vela.redaction import redact, safe_error_message

AgentSource = Literal["builtin", "mcp", "rest"]
logger = logging.getLogger(__name__)

ALL_AGENT_SCOPES = frozenset(
    {
        "agent:read",
        "agent:write",
        "training:read",
        "training:create",
        "deployment:read",
        "deployment:create",
    }
)
MAX_LIST_ITEMS = 100
MAX_LOG_CHARS = 12_000


class AgentGatewayError(RuntimeError):
    def __init__(self, code: str, message: str, *, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.status_code = status_code


@dataclass(frozen=True)
class AgentPrincipal:
    user_id: int
    workspace_id: int
    source: AgentSource
    scopes: frozenset[str] = ALL_AGENT_SCOPES
    session_id: str | None = None
    project_id: int | None = None
    skill_name: str | None = None
    token_id: str | None = None


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _json_load(raw: str | None, default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return default


def _bounded_list(values: list[Any], limit: int = MAX_LIST_ITEMS) -> dict[str, Any]:
    return {
        "items": values[:limit],
        "count": len(values),
        "truncated": len(values) > limit,
    }


def _normalize_idempotency_value(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            str(key): _normalize_idempotency_value(value[key])
            for key in sorted(value, key=str)
        }
    if isinstance(value, (list, tuple)):
        return [_normalize_idempotency_value(item) for item in value]
    if isinstance(value, bool) or value is None:
        return value
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        if not math.isfinite(value):
            raise AgentGatewayError(
                "invalid_parameters",
                "幂等参数不能包含 NaN 或 Infinity。",
            )
        return format(value, ".17g")
    if isinstance(value, str):
        return value.strip()
    return str(value)


def _proposal_idempotency_digest(
    principal: AgentPrincipal,
    *,
    tool_name: str,
    project_id: int | None,
    payload: dict[str, Any],
    client_key: str | None,
) -> str:
    canonical = {
        "owner_id": principal.user_id,
        "workspace_id": principal.workspace_id,
        "operation": tool_name,
        "project_id": project_id,
        "client_key": (client_key or "").strip() or None,
        "arguments": payload,
    }
    encoded = json.dumps(
        _normalize_idempotency_value(canonical),
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
        allow_nan=False,
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


class AgentToolGateway:
    """Policy-enforced entry point shared by every WAVE Agent route."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def invoke(
        self, tool_name: str, principal: AgentPrincipal, **arguments: Any
    ) -> dict[str, Any]:
        try:
            policy = (
                require_scopes(tool_name, principal.scopes)
                if principal.source == "mcp"
                else policy_for(tool_name)
            )
        except ToolPolicyError as exc:
            raise AgentGatewayError("forbidden", str(exc), status_code=403) from exc
        if policy.approval in {
            ApprovalRequirement.HUMAN_APPROVAL,
            ApprovalRequirement.SECOND_CONFIRMATION,
        } and not tool_name.endswith("_prepare"):
            raise AgentGatewayError(
                "approval_required",
                f"{tool_name} 不能直接执行，必须先创建并由 WAVE 用户批准 proposal。",
                status_code=409,
            )
        self._validate_principal(principal)
        handler = getattr(self, f"_tool_{tool_name}", None)
        if handler is None:
            raise AgentGatewayError(
                "tool_unavailable", f"工具尚不可用：{tool_name}", status_code=501
            )
        trace = self._start_trace(tool_name, principal, arguments)
        try:
            result = handler(principal, **arguments)
            self._finish_trace(trace, result=result)
            return result
        except AgentGatewayError as exc:
            self.db.rollback()
            self._persist_failed_trace(tool_name, principal, arguments, exc)
            raise
        except Exception as exc:
            self.db.rollback()
            self._persist_failed_trace(tool_name, principal, arguments, exc)
            raise AgentGatewayError(
                "internal_error", "WAVE Agent 工具执行失败。", status_code=500
            ) from exc

    def _validate_principal(self, principal: AgentPrincipal) -> Workspace:
        if not self.db.get(User, principal.user_id):
            raise AgentGatewayError("unauthorized", "用户身份无效", status_code=401)
        workspace = self.db.get(Workspace, principal.workspace_id)
        if not workspace:
            raise AgentGatewayError("not_found", "工作区不存在", status_code=404)
        member = get_workspace_member(self.db, workspace.id, principal.user_id)
        if workspace.owner_id != principal.user_id and member is None:
            # Non-disclosure: external callers cannot distinguish missing/inaccessible.
            raise AgentGatewayError("not_found", "工作区不存在", status_code=404)
        if principal.project_id is not None:
            self._project(principal, principal.project_id)
        return workspace

    def _project(self, principal: AgentPrincipal, project_ref: int | str) -> Project:
        query = select(Project).where(Project.workspace_id == principal.workspace_id)
        if isinstance(project_ref, int) or str(project_ref).isdigit():
            query = query.where(Project.id == int(project_ref))
        else:
            query = query.where(Project.slug == str(project_ref))
        project = self.db.execute(query).scalar_one_or_none()
        if not project or not perm_at_least(
            resolve_project_permission(self.db, principal.user_id, project.id), "read"
        ):
            raise AgentGatewayError("not_found", "项目不存在", status_code=404)
        return project

    def _project_write(
        self, principal: AgentPrincipal, project_ref: int | str
    ) -> Project:
        project = self._project(principal, project_ref)
        if not perm_at_least(
            resolve_project_permission(self.db, principal.user_id, project.id), "write"
        ):
            raise AgentGatewayError("not_found", "项目不存在", status_code=404)
        return project

    def _dataset(self, principal: AgentPrincipal, dataset_id: str) -> Dataset:
        dataset = self.db.get(Dataset, dataset_id)
        if not dataset:
            raise AgentGatewayError("not_found", "数据集不存在", status_code=404)
        if dataset.wave_project_id:
            project = self.db.get(Project, dataset.wave_project_id)
            if (
                not project
                or project.workspace_id != principal.workspace_id
                or not perm_at_least(
                    resolve_project_permission(
                        self.db, principal.user_id, dataset.wave_project_id
                    ),
                    "read",
                )
            ):
                raise AgentGatewayError("not_found", "数据集不存在", status_code=404)
        elif dataset.owner_id != principal.user_id:
            raise AgentGatewayError("not_found", "数据集不存在", status_code=404)
        return dataset

    def _job(self, principal: AgentPrincipal, job_id: str) -> TrainingJob:
        job = self.db.get(TrainingJob, job_id)
        if not job or job.owner_id != principal.user_id:
            raise AgentGatewayError("not_found", "训练任务不存在", status_code=404)
        if job.wave_project_id:
            project = self._project(principal, job.wave_project_id)
            if project.id != job.wave_project_id:
                raise AgentGatewayError("not_found", "训练任务不存在", status_code=404)
        return job

    def _model(self, principal: AgentPrincipal, model_id: str) -> ModelFile:
        model = self.db.get(ModelFile, model_id)
        if (
            not model
            or model.owner_id != principal.user_id
            or model.wave_project_id is None
        ):
            raise AgentGatewayError("not_found", "模型不存在", status_code=404)
        project = self._project(principal, model.wave_project_id)
        if principal.project_id is not None and project.id != principal.project_id:
            raise AgentGatewayError("not_found", "模型不存在", status_code=404)
        return model

    def _session(self, principal: AgentPrincipal) -> CopilotSession:
        if principal.session_id:
            session = self.db.get(CopilotSession, principal.session_id)
            if (
                not session
                or session.owner_id != principal.user_id
                or session.workspace_id not in {None, principal.workspace_id}
            ):
                raise AgentGatewayError(
                    "not_found", "Agent 会话不存在", status_code=404
                )
            if session.workspace_id is None:
                session.workspace_id = principal.workspace_id
            return session
        session = CopilotSession(
            owner_id=principal.user_id,
            workspace_id=principal.workspace_id,
            project_id=principal.project_id,
            status="active",
            goal_text="External WAVE Agent proposal session",
            selected_skill=principal.skill_name,
        )
        self.db.add(session)
        self.db.flush()
        return session

    def _start_trace(
        self, tool_name: str, principal: AgentPrincipal, arguments: dict[str, Any]
    ) -> AgentTurnTrace:
        trace = AgentTurnTrace(
            session_id=principal.session_id,
            owner_id=principal.user_id,
            workspace_id=principal.workspace_id,
            project_id=principal.project_id,
            source=principal.source,
            skill_name=principal.skill_name,
            tools_json=json.dumps([tool_name]),
            input_summary_json=json.dumps(redact(arguments), ensure_ascii=False),
            status="started",
        )
        self.db.add(trace)
        self.db.flush()
        return trace

    def _finish_trace(
        self,
        trace: AgentTurnTrace,
        *,
        result: dict[str, Any] | None = None,
        error: BaseException | None = None,
    ) -> None:
        trace.completed_at = datetime.now(timezone.utc)
        if error is None:
            trace.status = "succeeded"
            trace.result_summary_json = json.dumps(redact(result), ensure_ascii=False)[
                :20_000
            ]
            if result and result.get("proposal_id"):
                trace.proposal_id = str(result["proposal_id"])
        else:
            trace.status = "failed"
            trace.error_code = getattr(error, "code", error.__class__.__name__)
            trace.error_message = safe_error_message(error)
        self.db.flush()

    def _persist_failed_trace(
        self,
        tool_name: str,
        principal: AgentPrincipal,
        arguments: dict[str, Any],
        error: BaseException,
    ) -> None:
        """Persist a redacted failure after rolling back partial business writes."""

        now = datetime.now(timezone.utc)
        try:
            self.db.add(
                AgentTurnTrace(
                    session_id=principal.session_id,
                    owner_id=principal.user_id,
                    workspace_id=principal.workspace_id,
                    project_id=principal.project_id,
                    source=principal.source,
                    skill_name=principal.skill_name,
                    tools_json=json.dumps([tool_name]),
                    input_summary_json=json.dumps(
                        redact(arguments), ensure_ascii=False
                    ),
                    status="failed",
                    error_code=getattr(error, "code", error.__class__.__name__),
                    error_message=safe_error_message(error),
                    completed_at=now,
                )
            )
            self.db.commit()
        except Exception as trace_error:
            self.db.rollback()
            logger.warning(
                "wave_agent_failed_trace_persistence_error: %s",
                safe_error_message(trace_error),
            )

    def _audit(
        self,
        principal: AgentPrincipal,
        *,
        action: str,
        resource_kind: str | None = None,
        resource_id: str | None = None,
        risk_tier: int = 0,
        detail: dict[str, Any] | None = None,
        success: bool = True,
    ) -> None:
        self.db.add(
            AgentAuditEvent(
                owner_id=principal.user_id,
                workspace_id=principal.workspace_id,
                actor_kind=principal.source,
                action=action,
                resource_kind=resource_kind,
                resource_id=resource_id,
                risk_tier=risk_tier,
                success=1 if success else 0,
                detail_json=(
                    json.dumps(redact(detail), ensure_ascii=False) if detail else None
                ),
            )
        )

    def _project_dict(self, project: Project) -> dict[str, Any]:
        return {
            "id": project.id,
            "slug": project.slug,
            "name": project.name,
            "description": project.description,
            "project_type": project.project_type,
            "visibility": project.visibility,
            "archived": project.archived_at is not None,
            "updated_at": _iso(project.updated_at),
            "resource_url": f"/workspaces/{project.workspace_id}/projects/{project.slug}",
        }

    def _dataset_dict(self, dataset: Dataset) -> dict[str, Any]:
        return {
            "id": dataset.id,
            "name": dataset.name,
            "project_id": dataset.wave_project_id,
            "updated_at": _iso(dataset.updated_at),
        }

    def _tool_projects_list(
        self, principal: AgentPrincipal, include_archived: bool = False
    ) -> dict[str, Any]:
        projects = list(
            self.db.execute(
                select(Project)
                .where(Project.workspace_id == principal.workspace_id)
                .order_by(Project.updated_at.desc())
            )
            .scalars()
            .all()
        )
        visible = [
            self._project_dict(project)
            for project in projects
            if (include_archived or project.archived_at is None)
            and perm_at_least(
                resolve_project_permission(self.db, principal.user_id, project.id),
                "read",
            )
        ]
        return _bounded_list(visible)

    def _tool_projects_get(
        self, principal: AgentPrincipal, project_id: int | str
    ) -> dict[str, Any]:
        return self._project_dict(self._project(principal, project_id))

    def _tool_project_overview(
        self, principal: AgentPrincipal, project_id: int | str
    ) -> dict[str, Any]:
        project = self._project(principal, project_id)
        datasets = list(
            self.db.execute(
                select(Dataset).where(Dataset.wave_project_id == project.id)
            )
            .scalars()
            .all()
        )
        versions = list(
            self.db.execute(
                select(ProjectVersion)
                .where(ProjectVersion.project_id == project.id)
                .order_by(ProjectVersion.version_num.desc())
            )
            .scalars()
            .all()
        )
        jobs = list(
            self.db.execute(
                select(TrainingJob)
                .where(
                    TrainingJob.owner_id == principal.user_id,
                    TrainingJob.wave_project_id == project.id,
                )
                .order_by(TrainingJob.updated_at.desc())
                .limit(20)
            )
            .scalars()
            .all()
        )
        models = list(
            self.db.execute(
                select(ModelFile)
                .where(
                    ModelFile.owner_id == principal.user_id,
                    ModelFile.wave_project_id == project.id,
                )
                .order_by(ModelFile.created_at.desc())
                .limit(20)
            )
            .scalars()
            .all()
        )
        deployments = list(
            self.db.execute(
                select(DeploymentService)
                .join(ModelFile, ModelFile.id == DeploymentService.model_id)
                .where(
                    DeploymentService.owner_id == principal.user_id,
                    ModelFile.wave_project_id == project.id,
                )
                .order_by(DeploymentService.updated_at.desc())
                .limit(20)
            )
            .scalars()
            .all()
        )
        annotation = (
            compute_dataset_audit(self.db, datasets[0]) if len(datasets) == 1 else None
        )
        missing_steps: list[str] = []
        if not datasets:
            missing_steps.append("创建或关联项目数据集")
        elif not versions:
            missing_steps.append("生成可复现的数据集版本")
        elif versions[0].train_count <= 0 or versions[0].valid_count <= 0:
            missing_steps.append("为最新版本配置非空 train/valid 划分")
        elif not jobs:
            missing_steps.append("准备并审批训练任务")
        elif not any(job.status == "succeeded" for job in jobs):
            missing_steps.append("等待训练成功并核实 Provider 状态")
        if not any(model.filename.casefold().endswith(".onnx") for model in models):
            missing_steps.append("导出并上传 ONNX 模型")
        if not deployments:
            missing_steps.append("准备并审批持久化 ONNX 服务")

        return {
            "project": self._project_dict(project),
            "datasets": [self._dataset_dict(dataset) for dataset in datasets[:20]],
            "versions": [
                {
                    "id": version.id,
                    "version_num": version.version_num,
                    "name": version.name,
                    "status": version.status,
                    "image_count": version.image_count,
                    "train_count": version.train_count,
                    "valid_count": version.valid_count,
                    "test_count": version.test_count,
                }
                for version in versions[:20]
            ],
            "annotation": (
                {
                    "completion_rate": annotation["annotationCompletionRate"],
                    "missing": annotation["missingAnnotations"],
                    "invalid_boxes": annotation["measuredChecks"]["invalid_boxes"],
                }
                if annotation
                else {
                    "status": "ambiguous_or_missing",
                    "message": "项目没有唯一数据集，需选择后再审计。",
                }
            ),
            "training_jobs": [job_to_dict(job) for job in jobs],
            "models": [
                {
                    "id": model.id,
                    "filename": model.filename,
                    "format": (
                        "onnx"
                        if model.filename.casefold().endswith(".onnx")
                        else "other"
                    ),
                    "size_bytes": model.size_bytes,
                    "project_id": model.wave_project_id,
                }
                for model in models
            ],
            "deployments": [deployment_public_dict(row) for row in deployments],
            "missing_steps": missing_steps,
            "capabilities": {
                "project_data": "real",
                "training_control_plane": "real",
                "provider_execution": (
                    "real"
                    if get_settings().wave_compute_provider_mode.casefold() == "live"
                    else "simulation"
                ),
                "onnx_service": "real_single_machine_cpu",
                "pai_training": "placeholder_until_account_acceptance",
                "ascend_deployment": "poc",
                "generic_executor": "disabled",
            },
        }

    def _tool_datasets_list(
        self, principal: AgentPrincipal, project_id: int | str | None = None
    ) -> dict[str, Any]:
        query = select(Dataset).order_by(Dataset.updated_at.desc())
        if project_id is not None:
            project = self._project(principal, project_id)
            query = query.where(Dataset.wave_project_id == project.id)
        else:
            accessible_projects = [
                item["id"] for item in self._tool_projects_list(principal)["items"]
            ]
            query = query.where(
                (Dataset.owner_id == principal.user_id)
                | (Dataset.wave_project_id.in_(accessible_projects))
            )
        rows = list(self.db.execute(query).scalars().all())
        visible: list[dict[str, Any]] = []
        for row in rows:
            try:
                self._dataset(principal, row.id)
            except AgentGatewayError:
                continue
            visible.append(self._dataset_dict(row))
        return _bounded_list(visible)

    def _tool_datasets_get(
        self, principal: AgentPrincipal, dataset_id: str
    ) -> dict[str, Any]:
        return self._dataset_dict(self._dataset(principal, dataset_id))

    def _tool_dataset_audit(
        self, principal: AgentPrincipal, dataset_id: str
    ) -> dict[str, Any]:
        return compute_dataset_audit(self.db, self._dataset(principal, dataset_id))

    def _tool_versions_list(
        self, principal: AgentPrincipal, project_id: int | str
    ) -> dict[str, Any]:
        project = self._project(principal, project_id)
        rows = list(
            self.db.execute(
                select(ProjectVersion)
                .where(ProjectVersion.project_id == project.id)
                .order_by(ProjectVersion.version_num.desc())
            )
            .scalars()
            .all()
        )
        return _bounded_list(
            [
                {
                    "id": row.id,
                    "version_num": row.version_num,
                    "name": row.name,
                    "status": row.status,
                    "image_count": row.image_count,
                    "class_count": row.class_count,
                    "train_count": row.train_count,
                    "valid_count": row.valid_count,
                    "test_count": row.test_count,
                }
                for row in rows
            ]
        )

    def _tool_training_prepare(
        self,
        principal: AgentPrincipal,
        *,
        project_id: int | str,
        version_id: str,
        model: str,
        epochs: int,
        batch: int | str,
        imgsz: int,
        optimizer: str,
        provider: str,
        sku_id: str,
        max_hours: float = 1.0,
        idempotency_key: str | None = None,
        defaults_applied: dict[str, bool] | None = None,
    ) -> dict[str, Any]:
        project = self._project_write(principal, project_id)
        version = self.db.get(ProjectVersion, version_id)
        if not version or version.project_id != project.id:
            raise AgentGatewayError("not_found", "数据集版本不存在", status_code=404)
        if version.status != "ready":
            raise AgentGatewayError("version_not_ready", "数据集版本尚未就绪")
        if version.train_count <= 0 or version.valid_count <= 0:
            raise AgentGatewayError("invalid_split", "训练集和验证集都必须包含图片。")
        annotation_readiness = self._training_annotation_readiness(project, version)
        normalized_model = model.strip().casefold().replace("yolov", "yolo")
        if not normalized_model.startswith("yolo"):
            raise AgentGatewayError("unsupported_model", "第一版仅支持 YOLO 模型")
        if not 1 <= epochs <= 1000:
            raise AgentGatewayError("invalid_parameters", "epochs 必须在 1 到 1000")
        if not (batch == "auto" or isinstance(batch, int) and 1 <= batch <= 1024):
            raise AgentGatewayError("invalid_parameters", "batch 必须为正整数或 auto")
        if not 32 <= imgsz <= 4096:
            raise AgentGatewayError("invalid_parameters", "imgsz 必须在 32 到 4096")
        if not optimizer.strip():
            raise AgentGatewayError("invalid_parameters", "optimizer 不能为空")
        if not 0 < max_hours <= 168:
            raise AgentGatewayError("invalid_parameters", "max_hours 必须在 0 到 168")
        normalized_provider = provider.strip().casefold()
        normalized_sku_id = sku_id.strip()
        sku = get_sku(normalized_sku_id)
        if not sku or sku.provider != normalized_provider:
            raise AgentGatewayError(
                "sku_unavailable", "所选 Provider/SKU 当前不可用", status_code=409
            )
        account = self.db.execute(
            select(BillingAccount).where(BillingAccount.owner_id == principal.user_id)
        ).scalar_one_or_none()
        available_balance = (
            account.balance_cents - account.frozen_cents if account else 10_000
        )
        estimated_cost = math.ceil(sku.price_cents_per_hour * max_hours)
        settings = get_settings()
        live_mode = settings.wave_compute_provider_mode.casefold() == "live"
        creates_real_cost = live_mode and provider in {
            "autodl",
            "huawei_cloud",
            "aliyun_cloud",
        }
        if available_balance < estimated_cost:
            raise AgentGatewayError(
                "insufficient_balance", "账户可用余额不足", status_code=409
            )
        payload = {
            "operation": "training_create",
            "project": {"id": project.id, "name": project.name},
            "version": {
                "id": version.id,
                "name": version.name,
                "train_count": version.train_count,
                "valid_count": version.valid_count,
            },
            "annotation_readiness": annotation_readiness,
            "model": normalized_model,
            "parameters": {
                "epochs": epochs,
                "batch": batch,
                "imgsz": imgsz,
                "optimizer": optimizer.strip().casefold(),
            },
            "provider": normalized_provider,
            "sku": {
                "id": sku.id,
                "gpu": sku.chip,
                "price_cents_per_hour": sku.price_cents_per_hour,
            },
            "max_hours": max_hours,
            "estimated_cost_cents": estimated_cost,
            "available_balance_cents": available_balance,
            "execution_mode": "live" if creates_real_cost else "fake_provider",
            "creates_real_cost": creates_real_cost,
            "defaults_applied": defaults_applied or {},
            "provider_readiness": {
                "ready": not creates_real_cost,
                "message": (
                    "Fake Provider 已就绪，不会创建云资源。"
                    if not creates_real_cost
                    else "真实 Provider 将在批准时再次执行凭据和 readiness 检查。"
                ),
            },
        }
        return self._create_proposal(
            principal,
            tool_name="training_create",
            project=project,
            payload=payload,
            summary=(
                f"在 {sku.provider_label} {sku.chip} 上使用 {model} 训练 "
                f"{epochs} 轮；预估 {estimated_cost / 100:.2f} CNY；"
                f"{'可能产生真实费用' if creates_real_cost else 'Fake Provider，不产生真实费用'}。"
            ),
            idempotency_key=idempotency_key,
        )

    def _training_annotation_readiness(
        self,
        project: Project,
        version: ProjectVersion,
    ) -> dict[str, Any]:
        try:
            raw_image_ids = json.loads(version.image_ids_json or "")
        except (json.JSONDecodeError, TypeError) as exc:
            raise AgentGatewayError(
                "version_snapshot_invalid",
                "数据集版本的图片快照格式无效，无法安全创建训练 proposal。",
                status_code=409,
            ) from exc
        if not isinstance(raw_image_ids, list) or not raw_image_ids:
            raise AgentGatewayError(
                "version_snapshot_missing",
                "数据集版本缺少图片快照，请重新生成版本后再训练。",
                status_code=409,
            )
        image_ids = {str(image_id) for image_id in raw_image_ids}
        if len(image_ids) != len(raw_image_ids):
            raise AgentGatewayError(
                "version_snapshot_invalid",
                "数据集版本包含重复图片 ID，请重新生成版本。",
                status_code=409,
            )
        if version.image_count > 0 and len(image_ids) != version.image_count:
            raise AgentGatewayError(
                "version_snapshot_invalid",
                "数据集版本图片计数与快照不一致，请重新生成版本。",
                status_code=409,
            )
        image_rows = list(
            self.db.execute(
                select(DatasetImage.id, DatasetImage.dataset_id).where(
                    DatasetImage.id.in_(image_ids)
                )
            ).all()
        )
        if len(image_rows) != len(image_ids):
            raise AgentGatewayError(
                "version_snapshot_stale",
                "数据集版本中的部分图片已不可用，请重新生成版本。",
                status_code=409,
            )
        dataset_ids = {row.dataset_id for row in image_rows}
        if len(dataset_ids) != 1:
            raise AgentGatewayError(
                "version_snapshot_ambiguous",
                "数据集版本跨越多个数据集，无法安全验证训练标注。",
                status_code=409,
            )
        dataset = self.db.get(Dataset, next(iter(dataset_ids)))
        if not dataset or dataset.wave_project_id != project.id:
            raise AgentGatewayError(
                "version_snapshot_invalid",
                "数据集版本图片不属于当前项目。",
                status_code=409,
            )
        audit = compute_dataset_audit(self.db, dataset, image_ids=image_ids)
        if audit["annotationCompletionRate"] < 100:
            raise AgentGatewayError(
                "annotation_not_ready",
                "数据集版本仍有未完成标注，不能创建训练 proposal。",
                status_code=409,
            )
        if audit["measuredChecks"]["invalid_boxes"] > 0 or any(
            item.get("code") == "invalid_annotations" for item in audit["findings"]
        ):
            raise AgentGatewayError(
                "annotation_invalid",
                "数据集版本包含无效标注 JSON 或异常框，请先修复。",
                status_code=409,
            )
        if audit["annotationCount"] <= 0:
            raise AgentGatewayError(
                "annotation_empty",
                "数据集版本没有可训练的检测标注框。",
                status_code=409,
            )
        detection_boxes = audit["measuredChecks"]["valid_detection_boxes"]
        if detection_boxes["train"] <= 0 or detection_boxes["valid"] <= 0:
            raise AgentGatewayError(
                "detection_boxes_missing",
                "训练集和验证集都必须至少包含一个有效检测框。",
                status_code=409,
            )
        return {
            "dataset_id": dataset.id,
            "image_count": audit["imageCount"],
            "annotation_completion_rate": audit["annotationCompletionRate"],
            "annotation_count": audit["annotationCount"],
            "valid_detection_boxes": detection_boxes,
            "invalid_boxes": audit["measuredChecks"]["invalid_boxes"],
            "status": "ready",
        }

    def _create_proposal(
        self,
        principal: AgentPrincipal,
        *,
        tool_name: str,
        project: Project | None,
        payload: dict[str, Any],
        summary: str,
        idempotency_key: str | None,
    ) -> dict[str, Any]:
        project_id = project.id if project else principal.project_id
        idempotency_digest = (
            _proposal_idempotency_digest(
                principal,
                tool_name=tool_name,
                project_id=project_id,
                payload=payload,
                client_key=idempotency_key,
            )
            if idempotency_key and idempotency_key.strip()
            else None
        )
        existing_query = None
        if idempotency_digest:
            existing_query = select(CopilotPendingAction).where(
                CopilotPendingAction.idempotency_key == idempotency_digest,
                CopilotPendingAction.owner_id == principal.user_id,
                CopilotPendingAction.workspace_id == principal.workspace_id,
                CopilotPendingAction.tool_name == tool_name,
            )
            existing = self.db.execute(existing_query).scalar_one_or_none()
            if existing:
                return self._proposal_dict(existing)
        session = self._session(principal)
        proposal = CopilotPendingAction(
            session_id=session.id,
            owner_id=principal.user_id,
            workspace_id=principal.workspace_id,
            project_id=project_id,
            tool_name=tool_name,
            arguments_json=json.dumps(payload, ensure_ascii=False),
            risk="high",
            risk_tier=2,
            summary=summary,
            decision="pending",
            request_source=principal.source,
            idempotency_key=idempotency_digest,
        )
        self.db.add(proposal)
        session.status = "waiting_approval"
        self.db.flush()
        self._audit(
            principal,
            action="proposal.create",
            resource_kind="proposal",
            resource_id=proposal.id,
            risk_tier=2,
            detail={
                "tool_name": tool_name,
                "creates_real_cost": payload.get("creates_real_cost"),
            },
        )
        try:
            self.db.commit()
        except IntegrityError:
            self.db.rollback()
            if existing_query is not None:
                existing = self.db.execute(existing_query).scalar_one_or_none()
                if existing:
                    return self._proposal_dict(existing)
            raise
        self.db.refresh(proposal)
        return self._proposal_dict(proposal)

    def _proposal_dict(self, proposal: CopilotPendingAction) -> dict[str, Any]:
        result = _json_load(proposal.execution_result_json, None)
        return {
            "proposal_id": proposal.id,
            "session_id": proposal.session_id,
            "tool_name": proposal.tool_name,
            "risk_tier": proposal.risk_tier,
            "summary": proposal.summary,
            "status": proposal.decision,
            "payload": redact(_json_load(proposal.arguments_json, {})),
            "execution_result": redact(result),
            "error": proposal.error_message,
            "approval_url": f"/agent?session={proposal.session_id}&proposal={proposal.id}",
            "created_at": _iso(proposal.created_at),
            "resolved_at": _iso(proposal.resolved_at),
        }

    def _tool_training_status(
        self, principal: AgentPrincipal, job_id: str
    ) -> dict[str, Any]:
        job = self._job(principal, job_id)
        compute = self.db.execute(
            select(ComputeSession)
            .where(
                ComputeSession.owner_id == principal.user_id,
                ComputeSession.job_id == job.id,
            )
            .order_by(ComputeSession.created_at.desc())
            .limit(1)
        ).scalar_one_or_none()
        metrics = load_json_object(job.metrics_snapshot_json)
        # Logs have their own bounded tool. Never let an arbitrary provider log
        # blob leak back through the status payload or the Agent trace.
        public_metrics = {
            key: value
            for key, value in metrics.items()
            if "log" not in str(key).casefold()
        }
        job_payload = job_to_dict(job)
        job_payload["metrics_summary"] = redact(public_metrics)
        recommendations: list[str] = []
        status = str(job.status or "unknown").casefold()
        provider_status = str(compute.status if compute else "not_created").casefold()
        serialized_metrics = json.dumps(metrics, ensure_ascii=False).casefold()
        if status in {"failed", "error"} or provider_status in {"failed", "error"}:
            recommendations.append(
                "查看有界训练日志，修复错误后创建新的训练 proposal。"
            )
        if "balance" in serialized_metrics or "余额" in serialized_metrics:
            recommendations.append("检查工作区余额与 SKU 预计冻结金额后再重试。")
        if (
            status in {"succeeded", "failed", "error", "cancelled", "canceled"}
            and compute
            and compute.stopped_at is None
        ):
            recommendations.append(
                "训练已结束但算力会话尚未标记释放；请在 WAVE 中走 Tier 3 精确目标确认流程。"
            )
        if not recommendations and status in {"queued", "pending"}:
            recommendations.append("任务仍在排队；确认 Provider readiness 后继续观察。")
        return {
            "job": job_payload,
            "wave_status": job.status,
            "provider": (
                {
                    "session_id": compute.id,
                    "provider": compute.provider,
                    "status": compute.status,
                    "remote_id": compute.instance_id,
                    "actual_cost_cents": compute.actual_cost_cents,
                    "estimated_hold_cents": compute.estimated_hold_cents,
                    "released": compute.stopped_at is not None,
                    "mode": _json_load(compute.provider_payload_json, {}).get("mode"),
                }
                if compute
                else {"status": "not_created", "message": "没有关联算力会话。"}
            ),
            "metrics": redact(public_metrics),
            "artifacts": {
                "checkpoint": job.obs_checkpoint_key,
                "db_meta_version": job.db_meta_version,
            },
            "recommendations": recommendations,
            "resource_url": f"/jobs/{job.id}",
        }

    def _tool_training_logs(
        self, principal: AgentPrincipal, job_id: str, max_chars: int = 4000
    ) -> dict[str, Any]:
        job = self._job(principal, job_id)
        bounded = max(100, min(int(max_chars), MAX_LOG_CHARS))
        metrics = load_json_object(job.metrics_snapshot_json)
        lines: list[str] = []
        if metrics.get("last_log"):
            lines.append(str(metrics["last_log"]))
        compute = self.db.execute(
            select(ComputeSession)
            .where(
                ComputeSession.owner_id == principal.user_id,
                ComputeSession.job_id == job.id,
            )
            .order_by(ComputeSession.created_at.desc())
            .limit(1)
        ).scalar_one_or_none()
        if compute:
            payload = _json_load(compute.provider_payload_json, {})
            training = payload.get("training") if isinstance(payload, dict) else None
            if isinstance(training, dict) and training.get("log_tail"):
                lines.append(str(training["log_tail"]))
        raw = "\n".join(lines)
        tail = raw[-bounded:]
        return {
            "job_id": job.id,
            "tail": tail,
            "returned_chars": len(tail),
            "available_chars": len(raw),
            "truncated": len(raw) > len(tail),
            "log_count": int(metrics.get("log_count") or 0),
        }

    def _tool_models_list(self, principal: AgentPrincipal) -> dict[str, Any]:
        rows = list(
            self.db.execute(
                select(ModelFile)
                .join(Project, Project.id == ModelFile.wave_project_id)
                .where(
                    ModelFile.owner_id == principal.user_id,
                    Project.workspace_id == principal.workspace_id,
                )
                .order_by(ModelFile.created_at.desc())
            )
            .scalars()
            .all()
        )
        rows = [
            model
            for model in rows
            if model.wave_project_id is not None
            and perm_at_least(
                resolve_project_permission(
                    self.db,
                    principal.user_id,
                    model.wave_project_id,
                ),
                "read",
            )
        ]
        return _bounded_list([self._model_dict(row) for row in rows])

    def _model_dict(self, model: ModelFile) -> dict[str, Any]:
        return {
            "id": model.id,
            "filename": model.filename,
            "size_bytes": model.size_bytes,
            "project_id": model.wave_project_id,
            "format": (
                "onnx" if model.filename.casefold().endswith(".onnx") else "other"
            ),
            "available": bool(model.storage_key),
            "created_at": _iso(model.created_at),
        }

    def _tool_models_get(
        self, principal: AgentPrincipal, model_id: str
    ) -> dict[str, Any]:
        model = self._model(principal, model_id)
        result = self._model_dict(model)
        if result["format"] != "onnx":
            return {
                **result,
                "available": False,
                "onnx_ready": False,
                "validation_error": "模型格式不是 ONNX。",
            }
        try:
            validation = validate_onnx_model(model)
        except DeploymentRuntimeError as exc:
            return {
                **result,
                "available": False,
                "onnx_ready": False,
                "validation_error": safe_error_message(exc),
            }
        return {
            **result,
            "available": True,
            "onnx_ready": True,
            "validation": validation,
        }

    def _tool_workflow_create(
        self,
        principal: AgentPrincipal,
        *,
        spec: dict[str, Any],
        name: str | None = None,
    ) -> dict[str, Any]:
        """Persist a validated editable draft after an explicit user request."""

        clean_spec = validate_workflow_draft(spec)
        incoming_metadata = spec.get("metadata")
        if isinstance(incoming_metadata, dict):
            clean_spec["metadata"] = redact(incoming_metadata)
        clean_spec.setdefault("metadata", {})
        clean_spec["metadata"]["draft"] = True
        clean_spec["metadata"]["workspace_id"] = principal.workspace_id
        if principal.project_id is not None:
            clean_spec["metadata"]["project_id"] = principal.project_id
        slug = secrets.token_urlsafe(9).replace("/", "-").replace("+", "-")
        clean_name = (name or "Agent Workflow Draft").strip() or "Agent Workflow Draft"
        row = SavedWorkflow(
            url_slug=slug,
            owner_id=principal.user_id,
            definition_json=json.dumps(clean_spec, ensure_ascii=False),
            name=clean_name[:200],
        )
        self.db.add(row)
        self.db.flush()
        self._audit(
            principal,
            action="workflow_create",
            resource_kind="workflow",
            resource_id=str(row.id),
            risk_tier=1,
            detail={"url_slug": slug, "step_count": len(clean_spec["steps"])},
        )
        return {
            "id": row.id,
            "url_slug": slug,
            "name": row.name,
            "step_count": len(clean_spec["steps"]),
            "draft": True,
            "resource_url": f"/workflows/{slug}",
            "spec": clean_spec,
        }

    def _tool_deployment_prepare(
        self,
        principal: AgentPrincipal,
        *,
        model_id: str,
        name: str | None = None,
        confidence_threshold: float = 0.25,
        idempotency_key: str | None = None,
    ) -> dict[str, Any]:
        model = self._model(principal, model_id)
        project = self._project_write(principal, int(model.wave_project_id))
        model_status = self._tool_models_get(principal, model_id)
        if model_status["format"] != "onnx":
            raise AgentGatewayError(
                "unsupported_model_format", "持久化在线服务仅支持 ONNX 模型"
            )
        if not model_status["onnx_ready"]:
            raise AgentGatewayError(
                "model_unavailable",
                f"ONNX 模型不可用：{model_status['validation_error']}",
                status_code=409,
            )
        if not 0 <= confidence_threshold <= 1:
            raise AgentGatewayError(
                "invalid_parameters", "confidence_threshold 必须在 0 到 1"
            )
        clean_name = (name or model.filename).strip() or model.filename
        duplicate = self.db.execute(
            select(DeploymentService).where(
                DeploymentService.owner_id == principal.user_id,
                DeploymentService.name == clean_name,
            )
        ).scalar_one_or_none()
        if duplicate:
            raise AgentGatewayError(
                "duplicate_deployment_name",
                "同名部署服务已存在，请使用不同名称。",
                status_code=409,
            )
        payload = {
            "operation": "deployment_create",
            "model": model_status,
            "name": clean_name,
            "confidence_threshold": confidence_threshold,
            "runtime": "onnxruntime-cpu",
            "capability": "single_machine_persistent_service",
            "creates_real_cost": False,
        }
        return self._create_proposal(
            principal,
            tool_name="deployment_create",
            project=project,
            payload=payload,
            summary=(
                f"将 {model.filename} 发布为单机 ONNX Runtime CPU 服务 "
                f"“{payload['name']}”；创建一次性 API Key。"
            ),
            idempotency_key=idempotency_key,
        )

    def _tool_deployment_status(
        self, principal: AgentPrincipal, service_id: str
    ) -> dict[str, Any]:
        service = self.db.get(DeploymentService, service_id)
        if not service or service.owner_id != principal.user_id:
            raise AgentGatewayError("not_found", "部署服务不存在", status_code=404)
        self._model(principal, service.model_id)
        return deployment_public_dict(service)

    def _tool_proposals_get(
        self, principal: AgentPrincipal, proposal_id: str
    ) -> dict[str, Any]:
        proposal = self.db.get(CopilotPendingAction, proposal_id)
        if (
            not proposal
            or proposal.owner_id not in {None, principal.user_id}
            or proposal.workspace_id not in {None, principal.workspace_id}
        ):
            raise AgentGatewayError("not_found", "proposal 不存在", status_code=404)
        session = self.db.get(CopilotSession, proposal.session_id)
        if not session or session.owner_id != principal.user_id:
            raise AgentGatewayError("not_found", "proposal 不存在", status_code=404)
        return self._proposal_dict(proposal)

    def resolve_proposal(
        self,
        principal: AgentPrincipal,
        proposal_id: str,
        *,
        decision: Literal["approved", "rejected"],
        comment: str | None = None,
    ) -> dict[str, Any]:
        """Resolve in WAVE UI only; MCP is intentionally forbidden."""

        self._validate_principal(principal)
        if principal.source == "mcp":
            raise AgentGatewayError(
                "approval_forbidden",
                "外部 Agent 不能批准自己的 proposal，请在 WAVE 界面操作。",
                status_code=403,
            )
        proposal = self.db.get(CopilotPendingAction, proposal_id)
        if (
            not proposal
            or proposal.owner_id not in {None, principal.user_id}
            or proposal.workspace_id not in {None, principal.workspace_id}
        ):
            raise AgentGatewayError("not_found", "proposal 不存在", status_code=404)
        session = self.db.get(CopilotSession, proposal.session_id)
        if not session or session.owner_id != principal.user_id:
            raise AgentGatewayError("not_found", "proposal 不存在", status_code=404)
        if proposal.decision in {"executed", "rejected", "failed"}:
            return self._proposal_dict(proposal)

        now = datetime.now(timezone.utc)
        claimed_decision = "rejected" if decision == "rejected" else "executing"
        claimed = self.db.execute(
            update(CopilotPendingAction)
            .where(
                CopilotPendingAction.id == proposal_id,
                CopilotPendingAction.owner_id == principal.user_id,
                CopilotPendingAction.workspace_id == principal.workspace_id,
                CopilotPendingAction.decision.in_(("pending", "approved")),
            )
            .values(
                decision=claimed_decision,
                comment=comment,
                resolved_by=principal.user_id,
                resolved_at=now,
            )
            .execution_options(synchronize_session=False)
        )
        if claimed.rowcount != 1:
            self.db.rollback()
            self.db.expire_all()
            current = self.db.get(CopilotPendingAction, proposal_id)
            if not current:
                raise AgentGatewayError("not_found", "proposal 不存在", status_code=404)
            if current.decision == "executing":
                raise AgentGatewayError(
                    "proposal_in_progress",
                    "proposal 正在由另一个请求执行，请稍后刷新。",
                    status_code=409,
                )
            return self._proposal_dict(current)

        if decision == "rejected":
            session.status = "active"
            self._audit(
                principal,
                action="proposal.reject",
                resource_kind="proposal",
                resource_id=proposal.id,
                risk_tier=proposal.risk_tier,
            )
            self.db.commit()
            self.db.expire_all()
            proposal = self.db.get(CopilotPendingAction, proposal_id)
            assert proposal is not None
            return self._proposal_dict(proposal)

        # Commit the atomic execution claim before creating any resources. Other
        # approvers will observe `executing` and cannot enter the executor.
        self.db.commit()
        self.db.expire_all()
        proposal = self.db.get(CopilotPendingAction, proposal_id)
        if not proposal or proposal.decision != "executing":
            raise AgentGatewayError(
                "proposal_claim_lost",
                "proposal 执行权状态异常，请刷新后重试。",
                status_code=409,
            )
        session = self.db.get(CopilotSession, proposal.session_id)
        if not session or session.owner_id != principal.user_id:
            raise AgentGatewayError("not_found", "proposal 不存在", status_code=404)
        try:
            payload = _json_load(proposal.arguments_json, {})
            if proposal.tool_name == "training_create":
                result = self._execute_training(principal, proposal, payload)
            elif proposal.tool_name == "deployment_create":
                result = self._execute_deployment(principal, proposal, payload)
            else:
                raise AgentGatewayError(
                    "tool_unavailable",
                    f"proposal 工具不可执行：{proposal.tool_name}",
                    status_code=501,
                )
            persisted_result = dict(result)
            plaintext_api_key = persisted_result.pop("api_key", None)
            if plaintext_api_key:
                persisted_result["api_key_prefix"] = str(plaintext_api_key)[:16]
                persisted_result["api_key_display"] = "already_shown"
            proposal.execution_result_json = json.dumps(
                persisted_result, ensure_ascii=False
            )
            proposal.executed_at = datetime.now(timezone.utc)
            proposal.decision = "executed"
            session.status = "active"
            self._audit(
                principal,
                action=f"{proposal.tool_name}.execute",
                resource_kind="proposal",
                resource_id=proposal.id,
                risk_tier=proposal.risk_tier,
                detail=result,
            )
            self.db.commit()
            self.db.refresh(proposal)
            response = self._proposal_dict(proposal)
            if plaintext_api_key:
                response["execution_result"] = {
                    **persisted_result,
                    "api_key": plaintext_api_key,
                    "api_key_display": "once",
                }
            return response
        except Exception as exc:
            self.db.rollback()
            proposal = self.db.get(CopilotPendingAction, proposal_id)
            if proposal:
                proposal.decision = "failed"
                proposal.error_message = safe_error_message(exc)
                proposal.resolved_by = principal.user_id
                proposal.resolved_at = now
                self.db.commit()
            if isinstance(exc, AgentGatewayError):
                raise
            raise AgentGatewayError(
                "proposal_execution_failed",
                "proposal 执行失败，未创建部分资源。",
                status_code=409,
            ) from exc

    def _execute_training(
        self,
        principal: AgentPrincipal,
        proposal: CopilotPendingAction,
        payload: dict[str, Any],
    ) -> dict[str, Any]:
        existing = _json_load(proposal.execution_result_json, None)
        if existing:
            return existing
        if payload.get("execution_mode") == "live":
            raise AgentGatewayError(
                "live_provider_requires_acceptance",
                "WAVE Agent 的真实 Provider 执行需要已验证凭据；当前批准未创建云资源。",
                status_code=409,
            )
        project = self._project_write(principal, int(payload["project"]["id"]))
        version = self.db.get(ProjectVersion, payload["version"]["id"])
        if not version or version.project_id != project.id:
            raise AgentGatewayError("not_found", "数据集版本不存在", status_code=404)
        sku = get_sku(payload["sku"]["id"])
        if not sku:
            raise AgentGatewayError("sku_unavailable", "SKU 已不可用", status_code=409)
        job = TrainingJob(
            owner_id=principal.user_id,
            name=f"WAVE Agent {payload['model']} - {project.name}",
            status="queued",
            mode="cloud",
            accelerator=sku.id,
            wave_project_id=project.id,
            wave_version_id=version.id,
            config_json=json.dumps(
                {
                    "dataset": {
                        "id": str(project.id),
                        "version_id": version.id,
                        "format": "yolo",
                        "local_path": None,
                    },
                    "model": {
                        "name": payload["model"],
                        "family": "yolo",
                        "pretrained": True,
                    },
                    "train": payload["parameters"],
                    "compute": {
                        "provider": payload["provider"],
                        "sku_id": sku.id,
                        "max_hours": payload["max_hours"],
                    },
                    "agent_proposal_id": proposal.id,
                },
                ensure_ascii=False,
            ),
            metrics_snapshot_json=json.dumps(
                {
                    "agent_state": "queued",
                    "execution_mode": "fake_provider",
                    "message": "Fake Provider queued; no external cloud resource created.",
                },
                ensure_ascii=False,
            ),
        )
        self.db.add(job)
        self.db.flush()
        session = ComputeSession(
            owner_id=principal.user_id,
            job_id=job.id,
            provider=sku.provider,
            sku_id=sku.id,
            chip=sku.chip,
            status="queued",
            instance_id=f"fake-{proposal.id}",
            max_hours=float(payload["max_hours"]),
            price_cents_per_hour=sku.price_cents_per_hour,
            estimated_hold_cents=int(payload["estimated_cost_cents"]),
            actual_cost_cents=0,
            sku_snapshot_json=json.dumps(
                sku.to_out().model_dump(mode="json"), ensure_ascii=False
            ),
            runtime_plan_json=json.dumps(
                {
                    "source": "wave-agent",
                    "model": payload["model"],
                    "parameters": payload["parameters"],
                },
                ensure_ascii=False,
            ),
            provider_payload_json=json.dumps(
                {
                    "mode": "fake_provider",
                    "proposal_id": proposal.id,
                    "creates_real_cost": False,
                    "provider_status": "queued",
                },
                ensure_ascii=False,
            ),
        )
        self.db.add(session)
        self.db.flush()
        return {
            "job_id": job.id,
            "compute_session_id": session.id,
            "status": "queued",
            "execution_mode": "fake_provider",
            "creates_real_cost": False,
            "monitor_url": f"/agent?session={proposal.session_id}&job={job.id}",
        }

    def _execute_deployment(
        self,
        principal: AgentPrincipal,
        proposal: CopilotPendingAction,
        payload: dict[str, Any],
    ) -> dict[str, Any]:
        existing = _json_load(proposal.execution_result_json, None)
        if existing:
            return existing
        try:
            created = create_persistent_onnx_service(
                self.db,
                owner_id=principal.user_id,
                model_id=payload["model"]["id"],
                name=payload["name"],
                confidence_threshold=float(payload["confidence_threshold"]),
            )
        except DeploymentApplicationError as exc:
            raise AgentGatewayError("deployment_invalid", str(exc)) from exc
        return {
            **deployment_public_dict(created.service),
            "api_key": created.plaintext_api_key,
            "api_key_display": "once",
        }

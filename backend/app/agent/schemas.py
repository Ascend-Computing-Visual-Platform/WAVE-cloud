"""WAVE Agent 数据模式定义。

包含工具输入/输出 Pydantic 模型、算力目标、审批提案、命令信封等核心结构。
"""

from __future__ import annotations

import enum
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# 算力目标
# ---------------------------------------------------------------------------


class ComputeTargetKind(str, enum.Enum):
    LOCAL = "local"
    CLOUD = "cloud"


class ComputeTarget(BaseModel):
    """Agent 会话选择的算力执行目标。"""

    kind: ComputeTargetKind
    id: str  # local: device_session_id; cloud: binding_id 或 job_id
    label: str = ""  # 展示名，如 "本机 RTX4090" / "CodeArts 训练池"
    status: Literal["online", "offline", "busy"] = "offline"


# ---------------------------------------------------------------------------
# 风险分级
# ---------------------------------------------------------------------------


class RiskTier(int, enum.Enum):
    """工具风险等级。Tier 0/1 自动执行；Tier 2 需审批。"""

    READ = 0  # 只读，无副作用
    LOW_RISK = 1  # 低危写入（创建记录、控制面状态变更）
    SENSITIVE = 2  # 敏感操作（文件/代码修改、训练启动）


# ---------------------------------------------------------------------------
# 审批提案
# ---------------------------------------------------------------------------


class ProposalStatus(str, enum.Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    EXPIRED = "expired"
    EXECUTED = "executed"
    FAILED = "failed"


class AgentActionProposalOut(BaseModel):
    """审批提案对外输出格式。"""

    id: str
    session_id: str
    tool_name: str
    risk_tier: int = 2
    target_kind: str | None = None
    target_id: str | None = None
    summary: str = ""
    payload_json: str | None = None
    status: str = "pending"
    created_at: str | None = None
    resolved_at: str | None = None
    resolved_by: int | None = None
    execution_result_json: str | None = None


# ---------------------------------------------------------------------------
# 命令信封（云端 → 本地 Executor）
# ---------------------------------------------------------------------------


class CommandEnvelope(BaseModel):
    """下发给本地 Executor 的命令。"""

    command_id: str
    session_id: str
    command_type: Literal["exec", "read_file", "list_dir", "status"]
    payload: dict[str, Any] = Field(default_factory=dict)
    requires_approval: bool = False
    timeout_seconds: int = 60


class CommandResult(BaseModel):
    """本地 Executor 返回的命令执行结果。"""

    command_id: str
    success: bool
    stdout: str = ""
    stderr: str = ""
    exit_code: int | None = None
    data: dict[str, Any] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# Agent 会话
# ---------------------------------------------------------------------------


class AgentSessionCreate(BaseModel):
    """创建 Agent 会话。"""

    compute_target: ComputeTarget | None = None


class AgentSessionOut(BaseModel):
    """Agent 会话输出。"""

    id: str
    compute_target_kind: str | None = None
    compute_target_id: str | None = None
    created_at: str | None = None


# ---------------------------------------------------------------------------
# Agent Chat
# ---------------------------------------------------------------------------


class AgentChatRequest(BaseModel):
    """Agent 对话请求。"""

    message: str
    session_id: str | None = None
    compute_target: ComputeTarget | None = None


class AgentChatResponse(BaseModel):
    """Agent 对话响应。"""

    session_id: str
    reply: str
    proposals: list[AgentActionProposalOut] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# 工具输入 Schema（供 LangGraph @tool args_schema 使用）
# ---------------------------------------------------------------------------


class EmptyInput(BaseModel):
    """无参数工具的空 schema。"""

    pass


class DatasetIdInput(BaseModel):
    """需要数据集 ID 的工具。"""

    dataset_id: str = Field(description="数据集 UUID")


class DatasetCreateInput(BaseModel):
    """创建数据集。"""

    name: str = Field(description="数据集名称")
    label_config: dict[str, Any] | None = Field(
        default=None,
        description="标注标签配置，如 {\"labels\": [\"cat\", \"dog\"]}",
    )


class AnnotationDetailInput(BaseModel):
    """获取单个标注任务详情。"""

    dataset_id: str = Field(description="数据集 UUID")
    task_id: str = Field(description="标注任务 UUID")


class ExportAnnotationsInput(BaseModel):
    """导出标注数据。"""

    dataset_id: str = Field(description="数据集 UUID")
    format: Literal["json", "coco"] = Field(
        default="json", description="导出格式"
    )


class JobIdInput(BaseModel):
    """需要任务 ID 的工具。"""

    job_id: str = Field(description="训练任务 UUID")


class JobCreateInput(BaseModel):
    """创建训练任务。"""

    name: str = Field(description="任务名称")
    mode: Literal["local", "cloud"] = Field(
        default="local", description="运行模式"
    )
    git_commit: str | None = Field(default=None, description="Git commit hash")


class JobUpdateInput(BaseModel):
    """更新训练任务。"""

    job_id: str = Field(description="训练任务 UUID")
    status: str | None = Field(default=None, description="新状态")
    git_commit: str | None = Field(default=None, description="Git commit")
    obs_checkpoint_key: str | None = Field(
        default=None, description="OBS checkpoint 路径"
    )


class MetricsIngestInput(BaseModel):
    """上报训练指标。"""

    job_id: str = Field(description="训练任务 UUID")
    loss: float = Field(description="损失值")
    lr: float | None = Field(default=None, description="学习率")
    epoch: float | None = Field(default=None, description="当前 epoch")


class LogsIngestInput(BaseModel):
    """上报训练日志。"""

    job_id: str = Field(description="训练任务 UUID")
    line: str = Field(description="日志内容")


class ModelIdInput(BaseModel):
    """需要模型 ID 的工具。"""

    model_id: str = Field(description="模型文件 UUID")


class RepoCreateInput(BaseModel):
    """创建 CodeArts 仓库绑定。"""

    name: str = Field(description="仓库别名")
    repo_url: str = Field(description="仓库 URL")
    default_branch: str = Field(default="main", description="默认分支")


class DslTranslateInput(BaseModel):
    """DSL 翻译为 PyTorch 代码。"""

    nodes: list[dict[str, Any]] = Field(
        default_factory=list, description="画布节点列表"
    )
    edges: list[dict[str, Any]] = Field(
        default_factory=list, description="画布边列表"
    )


class WorkflowValidateInput(BaseModel):
    """验证画布工作流。"""

    nodes: list[dict[str, Any]] = Field(
        default_factory=list, description="画布节点列表"
    )
    edges: list[dict[str, Any]] = Field(
        default_factory=list, description="画布边列表"
    )


class SearchInput(BaseModel):
    """跨资源搜索。"""

    query: str = Field(description="搜索关键词")


class ComputeTargetInput(BaseModel):
    """指定算力目标。"""

    target_kind: Literal["local", "cloud"] = Field(description="算力类型")
    target_id: str = Field(description="目标 ID")


class ShellCommandInput(BaseModel):
    """执行 Shell 命令（白名单）。"""

    command: str = Field(description="要执行的命令")
    target_kind: Literal["local", "cloud"] = Field(
        default="local", description="算力类型"
    )
    target_id: str = Field(default="", description="目标 ID")


class ReadRemoteFileInput(BaseModel):
    """读取远程文件。"""

    path: str = Field(description="文件路径")
    max_bytes: int = Field(default=65536, description="最大读取字节数")
    target_kind: Literal["local", "cloud"] = Field(
        default="local", description="算力类型"
    )
    target_id: str = Field(default="", description="目标 ID")


class ListRemoteDirInput(BaseModel):
    """列出远程目录。"""

    path: str = Field(default=".", description="目录路径")
    target_kind: Literal["local", "cloud"] = Field(
        default="local", description="算力类型"
    )
    target_id: str = Field(default="", description="目标 ID")


# ---------------------------------------------------------------------------
# Tier 2 提案输入
# ---------------------------------------------------------------------------


class ProposeWriteFileInput(BaseModel):
    """提案：写入文件。"""

    path: str = Field(description="目标文件路径")
    content: str = Field(description="新内容")
    target_kind: Literal["local", "cloud"] = Field(
        default="local", description="算力类型"
    )
    target_id: str = Field(default="", description="目标 ID")


class ProposePatchCodeInput(BaseModel):
    """提案：修改代码文件。"""

    path: str = Field(description="目标文件路径")
    unified_diff: str = Field(description="Unified diff 内容")
    target_kind: Literal["local", "cloud"] = Field(
        default="local", description="算力类型"
    )
    target_id: str = Field(default="", description="目标 ID")


class ProposeRunTrainingInput(BaseModel):
    """提案：启动训练。"""

    command: str = Field(description="训练命令")
    cwd: str = Field(default=".", description="工作目录")
    env_summary: str = Field(default="", description="环境变量摘要")
    target_kind: Literal["local", "cloud"] = Field(
        default="local", description="算力类型"
    )
    target_id: str = Field(default="", description="目标 ID")


class ProposeInstallDependencyInput(BaseModel):
    """提案：安装依赖。"""

    packages: list[str] = Field(description="包列表")
    manager: Literal["pip", "conda"] = Field(default="pip", description="包管理器")
    target_kind: Literal["local", "cloud"] = Field(
        default="local", description="算力类型"
    )
    target_id: str = Field(default="", description="目标 ID")


class ProposeMigrateJobInput(BaseModel):
    """提案：迁移任务到云端。"""

    job_id: str = Field(description="训练任务 UUID")


class ProposeCommitDslInput(BaseModel):
    """提案：将 DSL 翻译结果提交到仓库。"""

    preview_code: str = Field(description="翻译后的代码预览")
    commit_message: str = Field(description="提交信息")

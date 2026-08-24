"""ORM 模型按领域拆分；通过 app.db_models facade 保持向后兼容。"""

from app.models.agent import AgentActionProposal, AgentSession, ExecutorRegistration
from app.models._base import _uuid
from app.models.cloud_credential import UserCloudCredential
from app.models.data_source import WorkspaceDataSource
from app.models.compute import (
    BillingAccount,
    BillingLedger,
    ComputeSession,
    Invoice,
    PrepaidPack,
)
from app.models.copilot import (
    CopilotMessage,
    CopilotPendingAction,
    CopilotSession,
)
from app.models.dataset import AnnotationTask, Dataset, DatasetImage
from app.models.deployment import DeploymentApiKey, DeploymentService
from app.models.marketplace import (
    CommunityReply,
    CommunityThread,
    MarketplaceAsset,
    MarketplaceSave,
)
from app.models.ml import CodeArtsBinding, ModelFile, TrainingJob
from app.models.project import (
    FolderPermission,
    Project,
    ProjectCollaborator,
    ProjectFolder,
    ProjectVersion,
)
from app.models.resource_file import ResourceFile
from app.models.system import SystemLog, UserPreference
from app.models.team import Team, TeamMember, TeamProjectPermission
from app.models.user import AccountDeletionRequest, OAuthAccount, OAuthLoginFlow, User
from app.models.vela import AgentAuditEvent, AgentToken, AgentTurnTrace
from app.models.workflow import SavedWorkflow
from app.models.workspace import (
    CustomRole,
    LLMProvider,
    Subscription,
    Workspace,
    WorkspaceInvite,
    WorkspaceMember,
    WorkspaceTier,
    WorkspaceTierConfig,
)

__all__ = [
    "_uuid",
    "AgentActionProposal",
    "AgentAuditEvent",
    "AgentSession",
    "AgentToken",
    "AgentTurnTrace",
    "AccountDeletionRequest",
    "AnnotationTask",
    "BillingAccount",
    "BillingLedger",
    "CodeArtsBinding",
    "CommunityReply",
    "CommunityThread",
    "ComputeSession",
    "CopilotMessage",
    "CopilotPendingAction",
    "CopilotSession",
    "CustomRole",
    "Dataset",
    "DatasetImage",
    "DeploymentApiKey",
    "DeploymentService",
    "ExecutorRegistration",
    "FolderPermission",
    "Invoice",
    "LLMProvider",
    "MarketplaceAsset",
    "MarketplaceSave",
    "ModelFile",
    "OAuthAccount",
    "OAuthLoginFlow",
    "Project",
    "ProjectCollaborator",
    "ProjectFolder",
    "ProjectVersion",
    "PrepaidPack",
    "ResourceFile",
    "SavedWorkflow",
    "SystemLog",
    "Subscription",
    "Team",
    "TeamMember",
    "TeamProjectPermission",
    "TrainingJob",
    "User",
    "UserCloudCredential",
    "WorkspaceDataSource",
    "UserPreference",
    "Workspace",
    "WorkspaceInvite",
    "WorkspaceMember",
    "WorkspaceTier",
    "WorkspaceTierConfig",
]

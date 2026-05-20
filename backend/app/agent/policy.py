"""WAVE Agent 工具分级策略。

定义哪些命令可以自动执行（白名单），哪些路径可以读取，
以及如何判定一个工具调用的风险等级（Tier 0/1/2）。
"""

from __future__ import annotations

import os
import re
from pathlib import PurePosixPath

from app.agent.schemas import RiskTier

# ---------------------------------------------------------------------------
# Shell 命令白名单（Tier 1 可自动执行）
# ---------------------------------------------------------------------------

ALLOWED_SHELL_COMMANDS: frozenset[str] = frozenset(
    {
        "nvidia-smi",
        "nvidia-smi --query-gpu=name,memory.total,memory.used,utilization.gpu --format=csv",
        "df -h",
        "pwd",
        "ls",
        "ls -la",
        "ls -lh",
        "whoami",
        "uname -a",
        "python --version",
        "python3 --version",
        "pip --version",
        "pip list",
        "conda --version",
        "conda info",
        "git --version",
        "git status",
        "git log --oneline -10",
        "free -h",
        "cat /proc/cpuinfo | head -20",
        "cat /proc/meminfo | head -10",
    }
)

# 前缀匹配白名单（允许带参数的变体）
ALLOWED_SHELL_PREFIXES: tuple[str, ...] = (
    "ls ",
    "cat /proc/",
    "head ",
    "tail ",
    "git log ",
    "git diff ",
    "git branch",
    "pip show ",
    "conda list",
    "nvidia-smi ",
)

# ---------------------------------------------------------------------------
# 路径白名单（远程文件读取限制）
# ---------------------------------------------------------------------------

# 允许读取的目录前缀（相对于 WORKSPACE_ROOT）
ALLOWED_READ_PATH_PREFIXES: tuple[str, ...] = (
    ".",
    "src",
    "configs",
    "config",
    "data",
    "logs",
    "output",
    "checkpoints",
    "requirements",
)

# 敏感文件模式（读取也需要审批）
SENSITIVE_FILE_PATTERNS: tuple[str, ...] = (
    r"\.env",
    r"\.env\.",
    r"credentials",
    r"secret",
    r"\.ssh/",
    r"\.aws/",
    r"\.kube/",
    r"id_rsa",
    r"id_ed25519",
)

_sensitive_re = re.compile("|".join(SENSITIVE_FILE_PATTERNS), re.IGNORECASE)

# ---------------------------------------------------------------------------
# 文件扩展名分类
# ---------------------------------------------------------------------------

# 代码文件（Tier 2 修改需审批）
CODE_EXTENSIONS: frozenset[str] = frozenset(
    {
        ".py",
        ".yaml",
        ".yml",
        ".json",
        ".toml",
        ".cfg",
        ".ini",
        ".sh",
        ".bash",
    }
)

# 配置文件（Tier 2 修改需审批）
CONFIG_FILE_PATTERNS: tuple[str, ...] = (
    ".env",
    "docker-compose",
    "Dockerfile",
    "requirements",
    "pyproject.toml",
    "setup.py",
    "setup.cfg",
    "Makefile",
    ".gitignore",
)

# ---------------------------------------------------------------------------
# 工具名 → 风险等级映射
# ---------------------------------------------------------------------------

TOOL_RISK_MAP: dict[str, RiskTier] = {
    # Tier 0 — 只读
    "get_user_profile": RiskTier.READ,
    "get_platform_overview": RiskTier.READ,
    "list_datasets": RiskTier.READ,
    "list_dataset_images": RiskTier.READ,
    "get_annotation_progress": RiskTier.READ,
    "get_annotation_detail": RiskTier.READ,
    "export_annotations": RiskTier.READ,
    "list_jobs": RiskTier.READ,
    "get_job_detail": RiskTier.READ,
    "get_job_logs_snapshot": RiskTier.READ,
    "list_models": RiskTier.READ,
    "get_model_download_url": RiskTier.READ,
    "list_repos": RiskTier.READ,
    "validate_workflow": RiskTier.READ,
    "get_full_status": RiskTier.READ,
    "search_resources": RiskTier.READ,
    "list_compute_targets": RiskTier.READ,
    "get_compute_status": RiskTier.READ,
    "read_remote_file": RiskTier.READ,
    "list_remote_directory": RiskTier.READ,
    "translate_dsl_to_code": RiskTier.READ,
    # Tier 1 — 低危写入
    "create_dataset": RiskTier.LOW_RISK,
    "create_job": RiskTier.LOW_RISK,
    "update_job_status": RiskTier.LOW_RISK,
    "start_job": RiskTier.LOW_RISK,
    "ingest_job_metrics": RiskTier.LOW_RISK,
    "ingest_job_logs": RiskTier.LOW_RISK,
    "execute_shell_readonly": RiskTier.LOW_RISK,
    # Tier 2 — 敏感操作（提案）
    "propose_write_file": RiskTier.SENSITIVE,
    "propose_patch_code": RiskTier.SENSITIVE,
    "propose_run_training": RiskTier.SENSITIVE,
    "propose_install_dependency": RiskTier.SENSITIVE,
    "propose_migrate_job_to_cloud": RiskTier.SENSITIVE,
    "propose_create_repo_binding": RiskTier.SENSITIVE,
    "propose_upload_dataset_images": RiskTier.SENSITIVE,
    "propose_commit_dsl": RiskTier.SENSITIVE,
}


def get_tool_risk_tier(tool_name: str) -> RiskTier:
    """查询工具的风险等级，默认为 SENSITIVE（安全兜底）。"""
    return TOOL_RISK_MAP.get(tool_name, RiskTier.SENSITIVE)


# ---------------------------------------------------------------------------
# Shell 命令校验
# ---------------------------------------------------------------------------


def is_shell_command_allowed(command: str) -> bool:
    """判断 shell 命令是否在白名单内。"""
    stripped = command.strip()
    if stripped in ALLOWED_SHELL_COMMANDS:
        return True
    for prefix in ALLOWED_SHELL_PREFIXES:
        if stripped.startswith(prefix):
            return True
    return False


def is_path_sensitive(path: str) -> bool:
    """判断路径是否为敏感文件（如 .env、credentials）。"""
    return bool(_sensitive_re.search(path))


def is_path_allowed_for_read(path: str) -> bool:
    """判断路径是否在读取白名单内。"""
    p = PurePosixPath(path)
    # 根目录或当前目录
    if path in (".", "/", ""):
        return True
    # 检查每一级目录
    parts = p.parts
    if not parts:
        return True
    # 第一级目录必须在白名单内
    first = parts[0]
    return any(first.startswith(prefix) for prefix in ALLOWED_READ_PATH_PREFIXES)


def classify_file_operation(path: str) -> RiskTier:
    """根据文件路径判定操作风险等级。

    - 敏感文件（.env, credentials）→ SENSITIVE
    - 代码/配置文件 → SENSITIVE
    - 其他文件 → LOW_RISK
    """
    if is_path_sensitive(path):
        return RiskTier.SENSITIVE

    p = PurePosixPath(path)
    suffix = p.suffix.lower()
    name = p.name.lower()

    if suffix in CODE_EXTENSIONS:
        return RiskTier.SENSITIVE

    for pattern in CONFIG_FILE_PATTERNS:
        if pattern in name:
            return RiskTier.SENSITIVE

    return RiskTier.LOW_RISK


# ---------------------------------------------------------------------------
# Executor 认证
# ---------------------------------------------------------------------------


def verify_executor_token(token: str, secret: str) -> bool:
    """验证本地 Executor 的 token。"""
    if not secret or not token:
        return False
    return token.strip() == secret.strip()

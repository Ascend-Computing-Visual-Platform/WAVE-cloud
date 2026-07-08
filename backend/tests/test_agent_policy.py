"""Agent 策略与工具分级测试。"""

from app.agent.policy import (
    classify_file_operation,
    get_tool_risk_tier,
    is_path_allowed_for_read,
    is_path_sensitive,
    is_shell_command_allowed,
)
from app.agent.schemas import RiskTier


def test_shell_whitelist():
    assert is_shell_command_allowed("nvidia-smi")
    assert is_shell_command_allowed("ls -la")
    assert not is_shell_command_allowed("rm -rf /")
    assert not is_shell_command_allowed("sudo apt install")


def test_sensitive_paths():
    assert is_path_sensitive(".env")
    assert is_path_sensitive("config/credentials.json")
    assert not is_path_sensitive("src/train.py")


def test_read_path_allowlist():
    assert is_path_allowed_for_read("src/train.py")
    assert is_path_allowed_for_read("logs/out.log")
    assert not is_path_allowed_for_read("/etc/passwd")


def test_file_operation_tier():
    assert classify_file_operation(".env") == RiskTier.SENSITIVE
    assert classify_file_operation("train.py") == RiskTier.SENSITIVE
    assert classify_file_operation("notes.txt") == RiskTier.LOW_RISK


def test_tool_risk_tiers():
    assert get_tool_risk_tier("list_datasets") == RiskTier.READ
    assert get_tool_risk_tier("create_job") == RiskTier.LOW_RISK
    assert get_tool_risk_tier("propose_patch_code") == RiskTier.SENSITIVE
    assert get_tool_risk_tier("unknown_tool") == RiskTier.SENSITIVE

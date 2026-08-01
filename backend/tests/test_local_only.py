from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.config import Settings
from app.services import local_only, workflow_engine
from app.tasks.training_agent_worker import TrainingAgentWorker


def test_client_edition_forces_offline_local_settings(tmp_path) -> None:
    settings = Settings(
        wave_edition="client",
        database_url="mysql+pymysql://user:password@db/wave",
        obs_enabled=True,
        hw_ak="ak",
        hw_sk="sk",
        obs_bucket="bucket",
        autodl_enable_real_create=True,
        modelarts_project_training_enabled=True,
        aliyun_project_training_enabled=True,
        wave_ssh_host="remote.invalid",
        github_client_id="github",
        wechat_mobile_app_id="wechat-mobile",
        wechat_mobile_app_secret="wechat-secret",
        codearts_token="token",
        vela_enabled=True,
        copilot_enabled=True,
        data_dir=str(tmp_path),
    )

    assert settings.wave_local_only is True
    assert settings.wave_edition == "client"
    assert settings.database_url.startswith("sqlite:///")
    assert settings.obs_enabled is False
    assert settings.hw_ak is None
    assert settings.obs_bucket is None
    assert settings.wave_compute_provider_mode == "local"
    assert settings.autodl_enable_real_create is False
    assert settings.modelarts_project_training_enabled is False
    assert settings.aliyun_project_training_enabled is False
    assert settings.wave_ssh_host is None
    assert settings.github_client_id is None
    assert settings.wechat_mobile_app_id is None
    assert settings.wechat_mobile_app_secret is None
    assert settings.codearts_token is None
    assert settings.vela_enabled is False
    assert settings.copilot_enabled is False


def test_local_only_compute_provider_allowlist(monkeypatch) -> None:
    monkeypatch.setattr(
        local_only,
        "get_settings",
        lambda: SimpleNamespace(wave_local_only=True),
    )

    local_only.require_local_compute_provider("local_gpu_agent")
    local_only.require_local_compute_provider("local_docker")
    with pytest.raises(HTTPException) as exc_info:
        local_only.require_local_compute_provider("huawei_modelarts")
    assert exc_info.value.status_code == 403


def test_local_only_workflow_blocks_egress_and_python(monkeypatch) -> None:
    monkeypatch.setattr(
        local_only,
        "get_settings",
        lambda: SimpleNamespace(wave_local_only=True),
    )

    remote = workflow_engine._handle_http_request(
        {},
        {"url": "https://example.invalid/private-data"},
    )
    assert remote["status_code"] == 0
    assert "本机地址" in remote["error"]

    python_result = workflow_engine._handle_python_exec({}, {"code": "print('x')"})
    assert python_result["executed"] is False


def test_client_training_agent_rejects_remote_api(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.config.get_settings",
        lambda: SimpleNamespace(wave_local_only=True),
    )
    with pytest.raises(ValueError, match="仅允许连接本机 API"):
        TrainingAgentWorker(api_base="https://remote.invalid")

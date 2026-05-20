from __future__ import annotations

from app.config import get_settings


def test_get_settings_returns_singleton() -> None:
    settings1 = get_settings()
    settings2 = get_settings()
    assert settings1 is settings2


def test_settings_required_fields() -> None:
    settings = get_settings()
    assert settings.database_url
    assert settings.jwt_secret
    assert settings.jwt_algorithm
    assert settings.jwt_expire_minutes
    assert settings.data_dir


def test_settings_default_values() -> None:
    settings = get_settings()
    assert settings.jwt_algorithm == "HS256"
    assert settings.jwt_expire_minutes == 60 * 24
    assert settings.hw_region == "cn-east-3"
    assert settings.huawei_iam_demo is True  # set in conftest


def test_settings_optional_fields() -> None:
    settings = get_settings()
    assert settings.hw_ak is None or isinstance(settings.hw_ak, str)
    assert settings.hw_sk is None or isinstance(settings.hw_sk, str)
    assert settings.obs_bucket is None or isinstance(settings.obs_bucket, str)
    assert settings.oidc_issuer is None or isinstance(settings.oidc_issuer, str)


def test_settings_database_url_sqlite() -> None:
    settings = get_settings()
    assert settings.database_url.startswith("sqlite:///")


def test_settings_data_dir_valid() -> None:
    settings = get_settings()
    assert settings.data_dir
    assert len(settings.data_dir) > 0

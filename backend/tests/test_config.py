from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.config import Settings, get_settings


def test_get_settings_returns_singleton() -> None:
    """Test that get_settings returns the same instance."""
    settings1 = get_settings()
    settings2 = get_settings()
    assert settings1 is settings2


def test_settings_required_fields() -> None:
    """Test that required settings are present."""
    settings = get_settings()
    assert settings.database_url
    assert settings.jwt_secret
    assert settings.jwt_algorithm
    assert settings.jwt_expire_minutes
    assert settings.data_dir


def test_settings_default_values() -> None:
    """Test that settings have expected default values."""
    settings = get_settings()
    assert settings.jwt_algorithm == "HS256"
    assert settings.jwt_expire_minutes == 60 * 24
    assert settings.hw_region == "cn-east-3"
    assert settings.huawei_iam_demo is True  # set in conftest


def test_settings_optional_fields() -> None:
    """Test that optional settings can be None."""
    settings = get_settings()
    assert settings.hw_ak is None or isinstance(settings.hw_ak, str)
    assert settings.hw_sk is None or isinstance(settings.hw_sk, str)
    assert settings.obs_bucket is None or isinstance(settings.obs_bucket, str)
    assert settings.oidc_issuer is None or isinstance(settings.oidc_issuer, str)


def test_settings_database_url_sqlite() -> None:
    """Test that database URL is SQLite in test environment."""
    settings = get_settings()
    assert settings.database_url.startswith("sqlite:///")


def test_settings_data_dir_valid() -> None:
    """Test that data_dir is set."""
    settings = get_settings()
    assert settings.data_dir
    assert len(settings.data_dir) > 0


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("live", "live"),
        (" LIVE ", "live"),
        ('"live"', "live"),
        ("'simulation'", "simulation"),
    ],
)
def test_compute_provider_mode_is_normalized(raw: str, expected: str) -> None:
    settings = Settings(wave_compute_provider_mode=raw)

    assert settings.wave_compute_provider_mode == expected


def test_compute_provider_mode_rejects_unknown_values() -> None:
    with pytest.raises(ValidationError, match="WAVE_COMPUTE_PROVIDER_MODE"):
        Settings(wave_compute_provider_mode="lvie")

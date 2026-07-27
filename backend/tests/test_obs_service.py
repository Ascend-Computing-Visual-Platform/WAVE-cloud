from __future__ import annotations

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from app.config import Settings
from app.services import obs as obs_service


def test_obs_not_configured_by_default() -> None:
    """Test that OBS is not configured by default."""
    # In test environment, OBS should not be configured
    assert obs_service.obs_configured() is False


def test_presign_get_url_not_configured() -> None:
    """Test presign_get_url returns None when OBS not configured."""
    result = obs_service.presign_get_url("datasets/test.jpg", 3600)
    assert result is None


def test_presign_put_url_not_configured() -> None:
    """Test presign_put_url returns None when OBS not configured."""
    result = obs_service.presign_put_url("datasets/test.jpg", 3600)
    assert result is None


def test_obs_can_be_explicitly_disabled(monkeypatch) -> None:
    settings = Settings(
        obs_enabled=False,
        hw_ak="test-ak",
        hw_sk="test-sk",
        obs_url="https://test-bucket.obs.cn-north-4.myhuaweicloud.com",
    )
    monkeypatch.setattr(obs_service, "get_settings", lambda: settings)
    assert obs_service.obs_configured() is False


def test_obs_response_without_numeric_status_is_not_success() -> None:
    response = SimpleNamespace(status=None)
    assert obs_service._response_status(response) is None


def test_signed_url_supports_mapping_style_sdk_response() -> None:
    response = {"signedUrl": "https://obs.example.test/model.onnx?signature=test"}
    assert obs_service._signed_url_from_response(response) == response["signedUrl"]


def test_signed_url_supports_body_style_sdk_response() -> None:
    response = SimpleNamespace(
        status=200,
        body={"url": "https://obs.example.test/model.onnx?signature=test"},
    )
    assert obs_service._signed_url_from_response(response) == response.body["url"]


def test_signed_url_rejects_error_response() -> None:
    response = SimpleNamespace(
        status=403,
        signedUrl="https://obs.example.test/model.onnx?signature=test",
    )
    assert obs_service._signed_url_from_response(response) is None


def test_expires_at_iso() -> None:
    """Test expires_at_iso returns correct ISO format."""
    before = datetime.now(timezone.utc)
    result = obs_service.expires_at_iso(3600)
    after = datetime.now(timezone.utc)

    # Parse the result
    expires = datetime.fromisoformat(result.replace("Z", "+00:00"))

    # Should be roughly one hour from now
    expected_min = before + timedelta(seconds=3600)
    expected_max = after + timedelta(seconds=3600)

    assert expected_min <= expires <= expected_max


def test_expires_at_iso_different_durations() -> None:
    """Test expires_at_iso with different durations."""
    before = datetime.now(timezone.utc)

    # Test with 1 second
    result_short = obs_service.expires_at_iso(1)
    expires_short = datetime.fromisoformat(result_short.replace("Z", "+00:00"))
    assert expires_short > before
    assert expires_short < before + timedelta(seconds=5)

    # Test with large duration
    result_long = obs_service.expires_at_iso(86400)
    expires_long = datetime.fromisoformat(result_long.replace("Z", "+00:00"))
    expected_long = before + timedelta(seconds=86400)
    assert (
        expected_long - timedelta(seconds=5)
        <= expires_long
        <= expected_long + timedelta(seconds=5)
    )

from __future__ import annotations

from hashlib import sha256
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db_models import ComputeSession, User
from app.services.artifact_integrity import (
    ArtifactTooLargeError,
    ArtifactVerification,
    verify_url_sha256,
)


def test_verify_url_sha256_streams_and_matches() -> None:
    content = b"verified model artifact"
    transport = httpx.MockTransport(
        lambda _request: httpx.Response(
            200,
            headers={"content-length": str(len(content))},
            content=content,
        )
    )
    with httpx.Client(transport=transport) as http_client:
        result = verify_url_sha256(
            "https://obs.example/model.onnx",
            sha256(content).hexdigest().upper(),
            max_bytes=1024,
            timeout_seconds=5,
            client=http_client,
        )

    assert result.matched is True
    assert result.size_bytes == len(content)


def test_verify_url_sha256_rejects_large_content_length() -> None:
    transport = httpx.MockTransport(
        lambda _request: httpx.Response(
            200,
            headers={"content-length": "2048"},
            content=b"not-read",
        )
    )
    with httpx.Client(transport=transport) as http_client:
        with pytest.raises(ArtifactTooLargeError):
            verify_url_sha256(
                "https://obs.example/large.onnx",
                "a" * 64,
                max_bytes=1024,
                timeout_seconds=5,
                client=http_client,
            )


def _compute_session(
    db: Session, owner_id: int, expected_sha256: str
) -> ComputeSession:
    artifact_uri = "obs://artifact-bucket/wave/jobs/test/output/best.onnx"
    session = ComputeSession(
        owner_id=owner_id,
        provider="huawei_cloud",
        sku_id="huawei-modelarts-v100",
        chip="RTX 3080",
        status="succeeded",
        instance_id="modelarts-test-job",
        max_hours=1,
        price_cents_per_hour=100,
        estimated_hold_cents=100,
        actual_cost_cents=100,
        sku_snapshot_json="{}",
        runtime_plan_json=json.dumps(
            {
                "min_vram_gb": 1,
                "recommended_vram_gb": 1,
                "cpu_cores": 1,
                "memory_gb": 1,
                "system_disk_gb": 1,
                "data_disk_gb": 1,
                "image": "test",
                "reason": [],
            }
        ),
        provider_payload_json=json.dumps(
            {
                "training": {
                    "artifacts": [
                        {
                            "uri": artifact_uri,
                            "integrity": {
                                "algorithm": "sha256",
                                "checksum": expected_sha256,
                                "status": "declared_by_training_job",
                            },
                        }
                    ]
                }
            }
        ),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def test_artifact_verify_endpoint_persists_verified_status(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch,
) -> None:
    expected = sha256(b"artifact").hexdigest()
    owner = db.execute(select(User).where(User.username == "testuser")).scalar_one()
    session = _compute_session(db, owner.id, expected)
    monkeypatch.setattr(
        "app.routers.compute.presign_bucket_get_url",
        lambda *_args, **_kwargs: "https://obs.example/signed",
    )
    monkeypatch.setattr(
        "app.routers.compute.verify_url_sha256",
        lambda *_args, **_kwargs: ArtifactVerification(expected, expected, 8),
    )

    response = client.post(
        f"/api/compute/sessions/{session.id}/artifacts/verify",
        headers=auth_headers,
        json={"artifact_uri": "obs://artifact-bucket/wave/jobs/test/output/best.onnx"},
    )

    assert response.status_code == 200
    assert response.json()["data"]["status"] == "verified"
    db.expire_all()
    stored = json.loads(db.get(ComputeSession, session.id).provider_payload_json)
    assert stored["training"]["artifacts"][0]["integrity"]["status"] == "verified"


def test_artifact_verify_endpoint_persists_mismatch(
    client: TestClient,
    auth_headers: dict[str, str],
    db: Session,
    monkeypatch,
) -> None:
    expected = "a" * 64
    computed = "b" * 64
    owner = db.execute(select(User).where(User.username == "testuser")).scalar_one()
    session = _compute_session(db, owner.id, expected)
    monkeypatch.setattr(
        "app.routers.compute.presign_bucket_get_url",
        lambda *_args, **_kwargs: "https://obs.example/signed",
    )
    monkeypatch.setattr(
        "app.routers.compute.verify_url_sha256",
        lambda *_args, **_kwargs: ArtifactVerification(expected, computed, 8),
    )

    response = client.post(
        f"/api/compute/sessions/{session.id}/artifacts/verify",
        headers=auth_headers,
        json={"artifact_uri": "obs://artifact-bucket/wave/jobs/test/output/best.onnx"},
    )

    assert response.status_code == 409
    assert response.json()["detail"]["status"] == "mismatch"
    db.expire_all()
    stored = json.loads(db.get(ComputeSession, session.id).provider_payload_json)
    assert stored["training"]["artifacts"][0]["integrity"]["status"] == "mismatch"

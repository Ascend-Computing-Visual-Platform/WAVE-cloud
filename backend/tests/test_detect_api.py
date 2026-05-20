from __future__ import annotations

from fastapi.testclient import TestClient


def test_detect_image_returns_stub_result(client: TestClient) -> None:
    res = client.post(
        "/api/detect",
        files={"file": ("sample.jpg", b"fake-image-bytes", "image/jpeg")},
    )

    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["data"]["filename"] == "sample.jpg"
    assert body["data"]["content_type"] == "image/jpeg"
    assert body["data"]["size_bytes"] == len(b"fake-image-bytes")
    assert body["data"]["stub"] is True
    assert body["data"]["detections"] == [
        {
            "label": "person",
            "confidence": 0.92,
            "bbox": {"x": 120, "y": 80, "width": 180, "height": 340},
        }
    ]


def test_detect_image_rejects_empty_file(client: TestClient) -> None:
    res = client.post(
        "/api/detect",
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )

    assert res.status_code == 200
    assert res.json() == {"ok": False, "error": "empty_file"}

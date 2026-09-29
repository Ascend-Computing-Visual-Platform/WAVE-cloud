from __future__ import annotations

import io
import sys
import types

from fastapi.testclient import TestClient
from PIL import Image

from app.routers.detect import _run_stub_detection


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


def _grayscale_png() -> bytes:
    buf = io.BytesIO()
    Image.new("L", (32, 24), 128).save(buf, format="PNG")
    return buf.getvalue()


def test_grayscale_image_is_converted_to_rgb(monkeypatch, tmp_path) -> None:
    """灰度图 (mode "L") 必须转换为 RGB 后送入三通道模型，否则无法识别。"""
    captured: dict[str, str] = {}

    class FakeYOLO:
        def __init__(self, _path: str) -> None:  # noqa: D401 - test double
            pass

        def __call__(self, img: Image.Image):
            captured["mode"] = img.mode
            return []

    fake_module = types.ModuleType("ultralytics")
    fake_module.YOLO = FakeYOLO  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "ultralytics", fake_module)

    model_file = tmp_path / "weights.pt"
    model_file.write_bytes(b"not-a-real-model")
    monkeypatch.setenv("WAVE_DETECT_MODEL_PATH", str(model_file))

    detections, is_stub = _run_stub_detection(_grayscale_png())

    assert is_stub is False
    assert captured["mode"] == "RGB"
    assert detections == []

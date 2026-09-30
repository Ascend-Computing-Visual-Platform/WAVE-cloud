from __future__ import annotations

import logging

from fastapi import APIRouter, File, UploadFile

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post("/detect")
async def detect_image(file: UploadFile = File(...)) -> dict:
    raw = await file.read()
    if not raw:
        return {"ok": False, "error": "empty_file"}

    # 检测是否有已注册的检测模型可用
    detections, is_stub = _run_stub_detection(raw)

    return {
        "ok": True,
        "data": {
            "filename": file.filename or "image.bin",
            "content_type": file.content_type,
            "size_bytes": len(raw),
            "detections": detections,
            "stub": is_stub,
            "model": "stub (yolo11n-on-demand)",
            "mode": "simulation",
            "note": "检测模型尚未加载。部署模型文件后可启用真实推理。",
        },
    }


def _run_stub_detection(image_bytes: bytes) -> tuple[list[dict], bool]:
    """尝试运行真实检测；当前返回模拟结果。

    返回 (detections, is_stub) — is_stub 表示是否为模拟结果。
    """
    # TODO: 加载 YOLO model 并执行真实推理
    # 检测条件: 环境变量 WAVE_DETECT_MODEL_PATH 指向模型文件

    # 基于图片大小的模拟检测
    import os

    model_path = os.environ.get("WAVE_DETECT_MODEL_PATH", "")
    if model_path and os.path.isfile(model_path):
        try:
            from ultralytics import YOLO

            model = YOLO(model_path)
            import io
            from PIL import Image

            # 模型输入为 RGB 三通道；灰度图 (mode "L") 直接送入会因通道数不匹配
            # 而无法识别，因此统一转换为 RGB（灰度值复制到三个通道）。
            img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
            results = model(img)
            out = []
            for r in results:
                boxes = r.boxes
                if boxes is not None:
                    for box in boxes:
                        out.append(
                            {
                                "label": (
                                    r.names[int(box.cls[0])]
                                    if hasattr(box, "cls")
                                    else "object"
                                ),
                                "confidence": (
                                    round(float(box.conf[0]), 4)
                                    if hasattr(box, "conf")
                                    else 0.0
                                ),
                                "bbox": {
                                    "x": round(float(box.xyxy[0][0]), 1),
                                    "y": round(float(box.xyxy[0][1]), 1),
                                    "width": round(
                                        float(box.xyxy[0][2] - box.xyxy[0][0]), 1
                                    ),
                                    "height": round(
                                        float(box.xyxy[0][3] - box.xyxy[0][1]), 1
                                    ),
                                },
                            }
                        )
            return out, False
        except ImportError:
            # ultralytics 是 AGPL-3.0 的可选依赖（见 requirements-yolo.txt），
            # 默认安装不含它；此处退化为模拟结果，但要把原因说清楚。
            logger.warning(
                "WAVE_DETECT_MODEL_PATH is set but ultralytics is not installed; "
                "falling back to simulated detections. Install the optional extra "
                "with `pip install -r requirements-yolo.txt` (AGPL-3.0)."
            )
        except Exception as exc:  # noqa: BLE001 - keep serving with simulated results
            logger.warning(
                "real detection failed (%s); falling back to simulated detections", exc
            )

    return [
        {
            "label": "person",
            "confidence": 0.92,
            "bbox": {"x": 120, "y": 80, "width": 180, "height": 340},
        }
    ], True

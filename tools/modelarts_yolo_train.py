from __future__ import annotations

import argparse
from pathlib import Path
import subprocess
import sys


def is_legacy_modelarts_runtime(version_info=None) -> bool:
    version = version_info or sys.version_info[:2]
    return tuple(version[:2]) < (3, 8)


def ultralytics_requirement(version_info=None) -> str:
    if is_legacy_modelarts_runtime(version_info):
        return "ultralytics==8.0.100"
    return "ultralytics==8.3.40"


def runtime_requirements(version_info=None) -> list[str]:
    if is_legacy_modelarts_runtime(version_info):
        # Ultralytics 8.0.100 calls np.concatenate(..., dtype=...), which is
        # unavailable in the older NumPy bundled with the free V100 runtime.
        return ["numpy==1.21.6"]
    return []


def export_requirements(export_value: str, version_info=None) -> list[str]:
    formats = {
        item.strip().lower()
        for item in export_value.replace(";", ",").split(",")
        if item.strip()
    }
    if "onnx" not in formats:
        return []
    if is_legacy_modelarts_runtime(version_info):
        # Last ONNX release with a Python 3.7 wheel. Without this dependency,
        # legacy Ultralytics silently returns an empty export path list. Keep
        # protobuf compatible with the old Ray package bundled by ModelArts.
        return ["onnx==1.14.1", "protobuf==3.20.3"]
    return ["onnx>=1.16.0"]


def compatible_model_name(model: str, version_info=None) -> str:
    if not is_legacy_modelarts_runtime(version_info):
        return model
    aliases = {
        "yolo11": "yolov8n.yaml",
        "yolov11": "yolov8n.yaml",
        "yolo11n.yaml": "yolov8n.yaml",
        "yolo26": "yolov8n.yaml",
        "yolov26": "yolov8n.yaml",
        "yolo26n.yaml": "yolov8n.yaml",
    }
    return aliases.get(model.strip().lower(), model)


def modelarts_runner_flags() -> list[str]:
    # ModelArts managed runtimes may not reach GitHub for Ultralytics AMP weights.
    return ["--disable-amp"]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="WAVE ModelArts YOLO trainer")
    parser.add_argument("--data_url", required=True)
    parser.add_argument("--train_url", required=True)
    parser.add_argument("--task", default="detect")
    parser.add_argument("--model", default="yolo11n.yaml")
    parser.add_argument("--epochs", type=int, default=1)
    parser.add_argument("--batch", default="4")
    parser.add_argument("--imgsz", type=int, default=320)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--optimizer", default="adamw")
    parser.add_argument("--lr", type=float, default=0.001)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--dataset_format", default="yolo")
    parser.add_argument("--export", default="onnx")
    args, _ = parser.parse_known_args()
    return args


def ensure_runtime(task: str, export_value: str = "") -> None:
    if task == "classify":
        requirements = export_requirements(export_value)
        if requirements:
            subprocess.run(
                [
                    sys.executable,
                    "-m",
                    "pip",
                    "install",
                    "--disable-pip-version-check",
                    *requirements,
                ],
                check=True,
                timeout=600,
            )
        try:
            import torch  # noqa: F401
            import torchvision  # noqa: F401
        except ImportError as exc:
            raise RuntimeError(
                "ModelArts classification runtime requires torch and torchvision"
            ) from exc
        return
    requirements = [
        *runtime_requirements(),
        *export_requirements(export_value),
    ]
    if requirements:
        subprocess.run(
            [
                sys.executable,
                "-m",
                "pip",
                "install",
                "--disable-pip-version-check",
                *requirements,
            ],
            check=True,
            timeout=600,
        )
    try:
        import ultralytics  # noqa: F401
    except ImportError:
        subprocess.run(
            [
                sys.executable,
                "-m",
                "pip",
                "install",
                "--disable-pip-version-check",
                ultralytics_requirement(),
            ],
            check=True,
            timeout=600,
        )


def main() -> int:
    args = parse_args()
    ensure_runtime(args.task, args.export)
    model = compatible_model_name(args.model) if args.task == "detect" else args.model
    if model != args.model:
        print(
            f"ModelArts Python {sys.version_info.major}.{sys.version_info.minor} "
            f"uses {model} instead of {args.model}",
            flush=True,
        )
    runner = Path(__file__).with_name("wave_train.py")
    if not runner.is_file():
        raise FileNotFoundError(f"WAVE YOLO runner is missing: {runner}")
    command = [
        sys.executable,
        str(runner),
        "--task",
        args.task,
        "--data",
        args.data_url,
        "--output",
        args.train_url,
        "--model",
        model,
        "--epochs",
        str(args.epochs),
        "--batch",
        str(args.batch),
        "--imgsz",
        str(args.imgsz),
        "--workers",
        str(args.workers),
        "--optimizer",
        args.optimizer,
        "--lr",
        str(args.lr),
        "--seed",
        str(args.seed),
        "--dataset-format",
        args.dataset_format,
        "--export",
        args.export,
        "--device",
        "0",
        "--name",
        "modelarts-yolo",
        *(modelarts_runner_flags() if args.task == "detect" else []),
    ]
    subprocess.run(command, check=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

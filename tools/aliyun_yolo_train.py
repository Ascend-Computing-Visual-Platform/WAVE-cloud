from __future__ import annotations

import argparse
from pathlib import Path
import subprocess
import sys


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="WAVE Alibaba PAI-DLC YOLO trainer")
    parser.add_argument("--data", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--task", default="detect")
    parser.add_argument("--model", default="yolo26")
    parser.add_argument("--epochs", type=int, default=1)
    parser.add_argument("--batch", default="auto")
    parser.add_argument("--imgsz", type=int, default=320)
    parser.add_argument("--optimizer", default="adamw")
    parser.add_argument("--lr", type=float, default=0.001)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--dataset-format", default="yolo")
    parser.add_argument("--export", default="onnx")
    return parser.parse_args()


def ensure_runtime(task: str) -> None:
    if task == "classify":
        try:
            import torch  # noqa: F401
            import torchvision  # noqa: F401
        except ImportError as exc:
            raise RuntimeError(
                "PAI-DLC classification image requires torch and torchvision"
            ) from exc
        return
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
                "ultralytics==8.3.40",
            ],
            check=True,
        )


def main() -> int:
    args = parse_args()
    ensure_runtime(args.task)
    runner = Path(__file__).with_name("wave_train.py")
    if not runner.is_file():
        raise FileNotFoundError(f"WAVE YOLO runner is missing: {runner}")
    command = [
        sys.executable,
        str(runner),
        "--task",
        args.task,
        "--model",
        args.model,
        "--data",
        args.data,
        "--output",
        args.output,
        "--dataset-format",
        args.dataset_format,
        "--epochs",
        str(args.epochs),
        "--batch",
        str(args.batch),
        "--imgsz",
        str(args.imgsz),
        "--optimizer",
        args.optimizer,
        "--lr",
        str(args.lr),
        "--workers",
        str(args.workers),
        "--seed",
        str(args.seed),
        "--device",
        "0",
        "--export",
        args.export,
    ]
    subprocess.run(command, check=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

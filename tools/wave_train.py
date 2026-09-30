from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sys
import time
from pathlib import Path
from typing import Any

import yaml


def _require_yolo():
    """Import YOLO lazily.

    ultralytics is AGPL-3.0 and is deliberately kept out of the default
    install (see requirements-yolo.txt), so this raises an actionable error
    instead of a bare ImportError. Defined locally rather than in a shared
    module because this script is uploaded to training environments on its
    own (backend/Dockerfile COPYs only wave_train.py).
    """
    try:
        from ultralytics import YOLO
    except ImportError as exc:
        raise RuntimeError(
            "ultralytics is not installed. It is AGPL-3.0 licensed and therefore not "
            "part of the default install; install it with "
            "`pip install -r requirements-yolo.txt` if you can comply with AGPL-3.0."
        ) from exc
    return YOLO


def write_artifact_manifest(output_dir: Path) -> dict[str, Any]:
    entries: list[dict[str, Any]] = []
    for path in sorted(output_dir.iterdir()):
        if not path.is_file() or path.name == "artifact_manifest.json":
            continue
        digest = hashlib.sha256()
        with path.open("rb") as handle:
            for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(chunk)
        entries.append(
            {
                "path": path.relative_to(output_dir).as_posix(),
                "size_bytes": path.stat().st_size,
                "sha256": digest.hexdigest(),
            }
        )
    manifest = {"version": 1, "algorithm": "sha256", "artifacts": entries}
    (output_dir / "artifact_manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return manifest


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="WAVE local GPU training runner")
    parser.add_argument("command", nargs="?", choices=["wave-train"], help=argparse.SUPPRESS)
    parser.add_argument("--task", default="detect", choices=["detect", "classify", "segment"])
    parser.add_argument(
        "--data",
        required=True,
        help="YOLO root/data.yaml or ImageFolder root",
    )
    parser.add_argument("--output", default="/workspace/artifacts")
    parser.add_argument("--model", default="yolo11n.yaml")
    parser.add_argument("--epochs", type=int, default=1)
    parser.add_argument("--batch", default="4")
    parser.add_argument("--imgsz", type=int, default=320)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--device", default="0")
    parser.add_argument("--name", default="local-gpu-smoke")
    parser.add_argument("--fraction", type=float, default=1.0)
    parser.add_argument("--materialize", action="store_true", help="Copy a subset of the YOLO dataset into output dir")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--dataset-format", default="yolo")
    parser.add_argument("--optimizer", default="adamw")
    parser.add_argument("--lr", type=float, default=0.001)
    parser.add_argument("--export", default="")
    parser.add_argument(
        "--disable-amp",
        action="store_true",
        help="Disable Ultralytics AMP checks that may download external weights",
    )
    parser.add_argument("--distill", action="store_true")
    parser.add_argument("--teacher", default="")
    parser.add_argument("--prune", nargs="?", const="magnitude", default="")
    parser.add_argument("--prune-ratio", type=float, default=0.2)
    parser.add_argument("--quantize", nargs="?", const="int8_ptq", default="")
    parser.add_argument("--quant-backend", default="torch")
    return parser.parse_args()


def load_dataset_config(data_arg: str, output_dir: Path, *, fraction: float, materialize: bool) -> tuple[Path, bool]:
    data_path = Path(data_arg)
    dataset_root = data_path.parent if data_path.is_file() else data_path
    source_yaml = data_path if data_path.is_file() else dataset_root / "data.yaml"
    if not source_yaml.exists():
        raise FileNotFoundError(f"data.yaml not found under {dataset_root}")

    raw = yaml.safe_load(source_yaml.read_text(encoding="utf-8")) or {}
    if not isinstance(raw, dict):
        raise ValueError(f"Invalid YOLO yaml: {source_yaml}")

    config: dict[str, Any] = dict(raw)
    config["path"] = str(dataset_root)
    config.setdefault("train", "train/images")
    if "val" not in config:
        config["val"] = "valid/images" if (dataset_root / "valid" / "images").exists() else "val/images"
    if "test" not in config and (dataset_root / "test" / "images").exists():
        config["test"] = "test/images"
    if "names" not in config:
        config["names"] = ["object"]
    if "nc" not in config:
        names = config.get("names")
        config["nc"] = len(names) if isinstance(names, list) else len(names.keys())

    materialized = False
    if materialize or 0 < fraction < 1 or not _can_write(dataset_root):
        dataset_root = materialize_yolo_dataset(dataset_root, config, output_dir / "dataset", fraction)
        config["path"] = str(dataset_root)
        config["train"] = "train/images"
        config["val"] = "valid/images"
        if (dataset_root / "test" / "images").exists():
            config["test"] = "test/images"
        materialized = True

    output_dir.mkdir(parents=True, exist_ok=True)
    runtime_yaml = output_dir / "runtime-data.yaml"
    runtime_yaml.write_text(yaml.safe_dump(config, sort_keys=False, allow_unicode=True), encoding="utf-8")
    return runtime_yaml, materialized


def _can_write(path: Path) -> bool:
    probe = path / ".wave-write-probe"
    try:
        probe.write_text("ok", encoding="utf-8")
        probe.unlink()
        return True
    except OSError:
        return False


def materialize_yolo_dataset(
    source_root: Path,
    config: dict[str, Any],
    target_root: Path,
    fraction: float,
) -> Path:
    split_specs = [
        ("train", config.get("train", "train/images"), "train/images"),
        ("valid", config.get("val", "valid/images"), "valid/images"),
        ("test", config.get("test", "test/images"), "test/images"),
    ]
    target_root.mkdir(parents=True, exist_ok=True)
    for split_name, configured_path, fallback in split_specs:
        source_images = resolve_split_images(source_root, configured_path, fallback)
        if not source_images.exists():
            continue
        image_files = sorted(
            p
            for p in source_images.iterdir()
            if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
        )
        if not image_files:
            continue
        take = len(image_files)
        if 0 < fraction < 1:
            take = max(1, int(round(len(image_files) * fraction)))
        selected = image_files[:take]

        target_images = target_root / split_name / "images"
        target_labels = target_root / split_name / "labels"
        target_images.mkdir(parents=True, exist_ok=True)
        target_labels.mkdir(parents=True, exist_ok=True)
        source_labels = labels_dir_for(source_images)

        for image in selected:
            shutil.copy2(image, target_images / image.name)
            label = source_labels / f"{image.stem}.txt"
            if label.exists():
                shutil.copy2(label, target_labels / label.name)

    return target_root


def resolve_split_images(source_root: Path, configured_path: Any, fallback: str) -> Path:
    value = str(configured_path or fallback)
    path = Path(value)
    if not path.is_absolute():
        path = source_root / path
    if path.exists():
        return path
    fallback_path = source_root / fallback
    if fallback_path.exists():
        return fallback_path
    alt_valid = source_root / "val" / "images"
    if "valid" in fallback and alt_valid.exists():
        return alt_valid
    return path


def labels_dir_for(images_dir: Path) -> Path:
    parts = list(images_dir.parts)
    if "images" in parts:
        index = len(parts) - 1 - parts[::-1].index("images")
        parts[index] = "labels"
        return Path(*parts)
    return images_dir.parent / "labels"


def normalize_batch(value: str) -> int | float:
    if value == "auto":
        return 4
    try:
        return int(value)
    except ValueError:
        return float(value)


def normalize_optimizer(value: str) -> str:
    name = value.strip()
    return {
        "sgd": "SGD",
        "adam": "Adam",
        "adamw": "AdamW",
        "rmsprop": "RMSProp",
    }.get(name.lower(), name)


def normalize_model(model: str, task: str = "detect") -> str:
    aliases = {
        "yolo26": "yolo26n.pt",
        "yolo26n": "yolo26n.pt",
        "yolov26": "yolo26n.pt",
        "yolov26n": "yolo26n.pt",
        "yolov11": "yolo11n.pt",
        "yolov11n": "yolo11n.pt",
        "yolo11": "yolo11n.pt",
        "yolo11n": "yolo11n.pt",
        "yolov8": "yolov8n.pt",
        "yolov8n": "yolov8n.pt",
        "yolo8": "yolov8n.pt",
    }
    normalized = aliases.get(model.lower(), model)
    # Segmentation models require the -seg suffix; append when task=segment and missing
    if task == "segment" and not normalized.lower().endswith("-seg.pt") and normalized.lower().endswith(".pt"):
        base = normalized[:-3]
        normalized = f"{base}-seg.pt"
    return normalized


def print_runtime(
    *,
    include_ultralytics: bool = True,
    require_cuda: bool = True,
) -> dict[str, Any]:
    import torch

    info = {
        "python": sys.version.split()[0],
        "torch": torch.__version__,
        "torch_cuda": torch.version.cuda,
        "cuda_available": torch.cuda.is_available(),
        "cuda_device": torch.cuda.get_device_name(0) if torch.cuda.is_available() else None,
    }
    if include_ultralytics:
        try:
            import ultralytics

            info["ultralytics"] = getattr(ultralytics, "__version__", "unknown")
        except ImportError:
            # ultralytics 是 AGPL-3.0 的可选依赖（requirements-yolo.txt），默认不安装。
            info["ultralytics"] = "not installed (optional: requirements-yolo.txt)"
    print(json.dumps({"runtime": info}, ensure_ascii=False), flush=True)
    if require_cuda and not info["cuda_available"]:
        raise RuntimeError("CUDA is not available inside the training container")
    return info


def copy_best_artifacts(run_dir: Path, output_dir: Path) -> None:
    weights = run_dir / "weights"
    for name in ["best.pt", "last.pt"]:
        src = weights / name
        if src.exists():
            shutil.copy2(src, output_dir / name)
    results = run_dir / "results.csv"
    if results.exists():
        shutil.copy2(results, output_dir / "results.csv")


def export_formats(value: str) -> list[str]:
    return [item.strip().lower() for item in value.split(",") if item.strip()]


def exported_paths(value: Any) -> list[Path]:
    if isinstance(value, (str, Path)):
        return [Path(value)]
    if isinstance(value, (list, tuple, set)):
        paths: list[Path] = []
        for item in value:
            paths.extend(exported_paths(item))
        return paths
    return []


def find_best_weight(output_dir: Path, run_dir: Path) -> Path | None:
    for path in [output_dir / "best.pt", output_dir / "last.pt", run_dir / "weights" / "best.pt", run_dir / "weights" / "last.pt"]:
        if path.exists():
            return path
    return None


def export_trained_model(weight_path: Path | None, formats: list[str], output_dir: Path, imgsz: int, device: str) -> list[dict[str, Any]]:
    exports: list[dict[str, Any]] = []
    if not formats:
        return exports
    if weight_path is None:
        return [
            {
                "format": format_,
                "status": "skipped",
                "reason": "no best.pt or last.pt artifact was found",
            }
            for format_ in formats
        ]

    YOLO = _require_yolo()

    for format_ in formats:
        if format_ == "ascend_om":
            exports.append(
                {
                    "format": format_,
                    "status": "skipped",
                    "reason": "Ascend OM conversion requires ATC/CANN on the target machine",
                }
            )
            continue
        if format_ == "tensorrt":
            exports.append(
                {
                    "format": format_,
                    "status": "skipped",
                    "reason": "TensorRT export requires a TensorRT runtime matched to the target GPU",
                }
            )
            continue
        if format_ not in {"onnx", "torchscript"}:
            exports.append({"format": format_, "status": "skipped", "reason": "unsupported export format"})
            continue
        try:
            exported = YOLO(str(weight_path)).export(format=format_, imgsz=imgsz, device=device)
            candidates = exported_paths(exported)
            suffix = ".onnx" if format_ == "onnx" else ".torchscript"
            expected = weight_path.with_suffix(suffix)
            if expected not in candidates:
                candidates.append(expected)
            exported_path = next((path for path in candidates if path.is_file()), None)
            if exported_path is not None:
                target = output_dir / exported_path.name
                if exported_path.resolve() != target.resolve():
                    shutil.copy2(exported_path, target)
                exports.append({"format": format_, "status": "succeeded", "path": str(target)})
            else:
                exports.append(
                    {
                        "format": format_,
                        "status": "failed",
                        "reason": f"export returned missing paths: {candidates}",
                    }
                )
        except Exception as exc:  # noqa: BLE001 - keep long training jobs from failing only on optional export
            exports.append({"format": format_, "status": "failed", "reason": str(exc)})
    return exports


def compression_summary(args: argparse.Namespace) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    if args.distill:
        items.append(
            {
                "strategy": "distill",
                "status": "skipped",
                "teacher": args.teacher or None,
                "reason": "knowledge distillation is not implemented in the local runner yet",
            }
        )
    if args.prune:
        items.append(
            {
                "strategy": "prune",
                "method": args.prune,
                "ratio": args.prune_ratio,
                "status": "skipped",
                "reason": "pruning is not implemented in the local runner yet",
            }
        )
    if args.quantize:
        items.append(
            {
                "strategy": "quantize",
                "method": args.quantize,
                "backend": args.quant_backend,
                "status": "skipped",
                "reason": "quantization is not implemented in the local runner yet",
            }
        )
    return items


def training_metrics(result: Any, task: str = "detect") -> dict[str, Any]:
    raw = getattr(result, "results_dict", None)
    if not isinstance(raw, dict):
        return {"evaluation_split": "validation"}

    # Segmentation uses (M) for mask metrics, detection uses (B) for box metrics
    suffix = "M" if task == "segment" else "B"
    aliases = {
        f"metrics/precision({suffix})": "precision",
        f"metrics/recall({suffix})": "recall",
        f"metrics/mAP50({suffix})": "mAP50",
        f"metrics/mAP50-95({suffix})": "mAP50-95",
        "fitness": "fitness",
    }
    metrics: dict[str, Any] = {"evaluation_split": "validation"}
    for source, target in aliases.items():
        value = raw.get(source)
        if value is None:
            continue
        try:
            metrics[target] = round(float(value), 8)
        except (TypeError, ValueError):
            continue
    return metrics


def main() -> int:
    args = parse_args()
    if args.task == "classify":
        from wave_classify import run as run_classification

        return run_classification(
            args,
            print_runtime=print_runtime,
            normalize_optimizer=normalize_optimizer,
            export_formats=export_formats,
            write_artifact_manifest=write_artifact_manifest,
        )
    if args.dataset_format.lower() not in {"yolo", "coco-seg"}:
        raise ValueError(
            "tools/wave_train.py supports YOLO datasets and platform-materialized coco-seg datasets only"
        )

    output_dir = Path(args.output).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    os.environ.setdefault("YOLO_CONFIG_DIR", str(output_dir / ".ultralytics"))
    os.environ.setdefault("MPLCONFIGDIR", str(output_dir / ".matplotlib"))
    os.environ.setdefault("WANDB_DISABLED", "true")
    Path(os.environ["YOLO_CONFIG_DIR"]).mkdir(parents=True, exist_ok=True)
    Path(os.environ["MPLCONFIGDIR"]).mkdir(parents=True, exist_ok=True)
    runtime_yaml, materialized = load_dataset_config(
        args.data,
        output_dir,
        fraction=args.fraction,
        materialize=args.materialize,
    )
    runtime = print_runtime()

    YOLO = _require_yolo()

    start = time.time()
    model_name = normalize_model(args.model, task=args.task)
    train_kwargs: dict[str, Any] = {
        "data": str(runtime_yaml),
        "epochs": args.epochs,
        "imgsz": args.imgsz,
        "batch": normalize_batch(args.batch),
        "workers": args.workers,
        "device": args.device,
        "project": str(output_dir),
        "name": args.name,
        "exist_ok": True,
        "seed": args.seed,
        "optimizer": normalize_optimizer(args.optimizer),
        "lr0": args.lr,
        "plots": False,
        "verbose": True,
        "amp": not args.disable_amp,
    }
    if 0 < args.fraction < 1 and not materialized:
        train_kwargs["fraction"] = args.fraction

    print(json.dumps({"train": {"model": model_name, **train_kwargs}}, ensure_ascii=False), flush=True)
    result = YOLO(model_name).train(**train_kwargs)
    run_dir = Path(getattr(result, "save_dir", output_dir / args.name))
    copy_best_artifacts(run_dir, output_dir)
    test_results = training_metrics(result, task=args.task)
    print(
        json.dumps(
            {
                "type": "metrics",
                "epoch": args.epochs,
                **test_results,
            },
            ensure_ascii=False,
        ),
        flush=True,
    )

    requested_exports = export_formats(args.export)
    exports = export_trained_model(
        find_best_weight(output_dir, run_dir),
        requested_exports,
        output_dir,
        args.imgsz,
        args.device,
    )
    compression = compression_summary(args)

    summary = {
        "status": "succeeded",
        "task": args.task,
        "model": model_name,
        "dataset_format": args.dataset_format,
        "dataset_yaml": str(runtime_yaml),
        "train_kwargs": train_kwargs,
        "run_dir": str(run_dir),
        "output_dir": str(output_dir),
        "duration_sec": round(time.time() - start, 3),
        "runtime": runtime,
        "test_results": test_results,
        "exports": exports,
        "compression": compression,
        "artifacts": sorted(p.name for p in output_dir.iterdir() if p.is_file()),
    }
    (output_dir / "train_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    write_artifact_manifest(output_dir)
    print(json.dumps({"summary": summary}, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

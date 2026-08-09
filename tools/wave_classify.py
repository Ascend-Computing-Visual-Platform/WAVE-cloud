from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path
import shutil
import time
from typing import Any, Callable


IMAGE_EXTENSIONS = {".bmp", ".jpeg", ".jpg", ".png", ".webp"}


def model_name(value: str) -> str:
    normalized = value.strip().lower().replace("-", "").replace("_", "")
    aliases = {"alexnet": "alexnet", "resnet": "resnet50", "resnet50": "resnet50"}
    try:
        return aliases[normalized]
    except KeyError as exc:
        raise ValueError(
            f"Unsupported classification model {value!r}; choose alexnet or resnet50"
        ) from exc


def dataset_dirs(data_arg: str, *, split_root: Path | None = None) -> tuple[Path, Path]:
    root = Path(data_arg).expanduser().resolve()
    train_dir = root / "train"
    val_dir = root / "val"
    if train_dir.is_dir() and val_dir.is_dir():
        return train_dir, val_dir

    source_root = train_dir if train_dir.is_dir() else root
    class_dirs = sorted(path for path in source_root.iterdir() if path.is_dir())
    if len(class_dirs) < 2:
        raise FileNotFoundError(
            "ImageFolder data must contain at least two class directories"
        )
    if split_root is None:
        raise FileNotFoundError(
            "ImageFolder data needs train/<class>/ and val/<class>/, or a split output directory"
        )
    return _materialize_split(class_dirs, split_root)


def _materialize_split(class_dirs: list[Path], split_root: Path) -> tuple[Path, Path]:
    if split_root.exists():
        shutil.rmtree(split_root)
    train_dir = split_root / "train"
    val_dir = split_root / "val"
    for class_dir in class_dirs:
        images = sorted(
            path
            for path in class_dir.rglob("*")
            if path.is_file()
            and "zone.identifier" not in path.name.casefold()
            and path.suffix.lower() in IMAGE_EXTENSIONS
            and path.stat().st_size > 0
        )
        if len(images) < 2:
            raise ValueError(
                f"ImageFolder class {class_dir.name!r} needs at least two images"
            )
        ordered = sorted(
            images,
            key=lambda path: hashlib.sha256(str(path).encode("utf-8")).hexdigest(),
        )
        val_sources = set(ordered[: max(1, round(len(ordered) * 0.2))])
        for source in images:
            split_dir = val_dir if source in val_sources else train_dir
            target_dir = split_dir / class_dir.name
            target_dir.mkdir(parents=True, exist_ok=True)
            digest = hashlib.sha256(str(source).encode("utf-8")).hexdigest()[:10]
            shutil.copy2(source, target_dir / f"{digest}_{source.name}")
    return train_dir, val_dir


def run(
    args: Any,
    *,
    print_runtime: Callable[..., dict[str, Any]],
    normalize_optimizer: Callable[[str], str],
    export_formats: Callable[[str], list[str]],
    write_artifact_manifest: Callable[[Path], dict[str, Any]],
) -> int:
    if args.dataset_format.lower() != "imagefolder":
        raise ValueError("Classification tasks require --dataset-format imagefolder")
    output_dir = Path(args.output).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    train_dir, val_dir = dataset_dirs(
        args.data, split_root=output_dir / ".imagefolder_split"
    )
    runtime = print_runtime(
        include_ultralytics=False,
        require_cuda=args.device.strip().lower() != "cpu",
    )
    import torch
    from torch import nn
    from torch.utils.data import DataLoader
    from torchvision import datasets, models, transforms

    device = _device(args.device, torch)
    torch.manual_seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(args.seed)

    normalize = transforms.Normalize(
        [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]
    )
    train_dataset = datasets.ImageFolder(
        train_dir,
        transform=transforms.Compose(
            [
                transforms.RandomResizedCrop(args.imgsz),
                transforms.RandomHorizontalFlip(),
                transforms.ToTensor(),
                normalize,
            ]
        ),
    )
    val_dataset = datasets.ImageFolder(
        val_dir,
        transform=transforms.Compose(
            [
                transforms.Resize(args.imgsz + max(16, args.imgsz // 8)),
                transforms.CenterCrop(args.imgsz),
                transforms.ToTensor(),
                normalize,
            ]
        ),
    )
    if train_dataset.class_to_idx != val_dataset.class_to_idx:
        raise ValueError("train and val ImageFolder classes must match")
    if len(train_dataset.classes) < 2:
        raise ValueError("Classification requires at least 2 classes")

    batch = 32 if str(args.batch).lower() == "auto" else int(args.batch)
    loader_options = {
        "batch_size": batch,
        "num_workers": args.workers,
        "pin_memory": device.type == "cuda",
    }
    train_loader = DataLoader(train_dataset, shuffle=True, **loader_options)
    val_loader = DataLoader(val_dataset, shuffle=False, **loader_options)
    model, resolved_model = _build_model(
        args.model, len(train_dataset.classes), models, nn
    )
    model.to(device)
    criterion = nn.CrossEntropyLoss()
    optimizer = _optimizer(
        model.parameters(), args.optimizer, args.lr, normalize_optimizer, torch
    )
    start = time.time()
    best_accuracy = -1.0
    rows: list[dict[str, float | int]] = []

    for epoch in range(1, args.epochs + 1):
        train_values = _epoch(
            model, train_loader, criterion, device, optimizer=optimizer
        )
        val_values = _epoch(model, val_loader, criterion, device)
        metrics: dict[str, float | int] = {
            "epoch": epoch,
            "loss": train_values["loss"],
            "accuracy": train_values["accuracy"],
            "val_loss": val_values["loss"],
            "val_accuracy": val_values["accuracy"],
            "lr": float(optimizer.param_groups[0]["lr"]),
        }
        rows.append(metrics)
        print(json.dumps({"type": "metrics", **metrics}), flush=True)
        checkpoint = {
            "task": "classify",
            "model": resolved_model,
            "classes": train_dataset.classes,
            "class_to_idx": train_dataset.class_to_idx,
            "imgsz": args.imgsz,
            "epoch": epoch,
            "metrics": metrics,
            "state_dict": model.state_dict(),
        }
        torch.save(checkpoint, output_dir / "last.pt")
        if float(metrics["val_accuracy"]) > best_accuracy:
            best_accuracy = float(metrics["val_accuracy"])
            torch.save(checkpoint, output_dir / "best.pt")

    with (output_dir / "results.csv").open(
        "w", encoding="utf-8", newline=""
    ) as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    (output_dir / "classes.json").write_text(
        json.dumps(train_dataset.classes, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    (output_dir / "training_metrics.json").write_text(
        json.dumps(rows[-1], ensure_ascii=False, indent=2), encoding="utf-8"
    )
    exports = _export(model, output_dir, export_formats(args.export), args.imgsz, device, torch)
    summary = {
        "status": "succeeded",
        "task": "classify",
        "model": resolved_model,
        "dataset_format": "imagefolder",
        "classes": train_dataset.classes,
        "train_images": len(train_dataset),
        "val_images": len(val_dataset),
        "duration_sec": round(time.time() - start, 3),
        "runtime": runtime,
        "test_results": rows[-1],
        "exports": exports,
        "artifacts": sorted(path.name for path in output_dir.iterdir() if path.is_file()),
    }
    (output_dir / "train_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    write_artifact_manifest(output_dir)
    print(json.dumps({"summary": summary}, ensure_ascii=False), flush=True)
    return 0


def _device(value: str, torch: Any) -> Any:
    normalized = value.strip().lower()
    if normalized == "cpu":
        return torch.device("cpu")
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA is not available inside the training container")
    index = normalized[5:] if normalized.startswith("cuda:") else normalized
    index = index or "0"
    return torch.device(f"cuda:{index}")


def _build_model(value: str, class_count: int, models: Any, nn: Any) -> tuple[Any, str]:
    resolved = model_name(value)
    if resolved == "alexnet":
        try:
            model = models.alexnet(weights=None)
        except TypeError:
            model = models.alexnet(pretrained=False)
        model.classifier[-1] = nn.Linear(model.classifier[-1].in_features, class_count)
    else:
        try:
            model = models.resnet50(weights=None)
        except TypeError:
            model = models.resnet50(pretrained=False)
        model.fc = nn.Linear(model.fc.in_features, class_count)
    return model, resolved


def _optimizer(
    parameters: Any,
    value: str,
    lr: float,
    normalize_optimizer: Callable[[str], str],
    torch: Any,
) -> Any:
    resolved = normalize_optimizer(value)
    if resolved == "auto":
        resolved = "AdamW"
    factories = {
        "SGD": lambda: torch.optim.SGD(parameters, lr=lr, momentum=0.9),
        "Adam": lambda: torch.optim.Adam(parameters, lr=lr),
        "AdamW": lambda: torch.optim.AdamW(parameters, lr=lr),
        "RMSProp": lambda: torch.optim.RMSprop(parameters, lr=lr),
    }
    try:
        return factories[resolved]()
    except KeyError as exc:
        raise ValueError(f"Unsupported classification optimizer: {value}") from exc


def _epoch(
    model: Any,
    loader: Any,
    criterion: Any,
    device: Any,
    *,
    optimizer: Any | None = None,
) -> dict[str, float]:
    import torch

    training = optimizer is not None
    model.train(training)
    total_loss = 0.0
    correct = 0
    seen = 0
    context = torch.enable_grad() if training else torch.no_grad()
    with context:
        for images, targets in loader:
            images = images.to(device, non_blocking=True)
            targets = targets.to(device, non_blocking=True)
            if optimizer is not None:
                optimizer.zero_grad(set_to_none=True)
            logits = model(images)
            loss = criterion(logits, targets)
            if optimizer is not None:
                loss.backward()
                optimizer.step()
            total_loss += float(loss.item()) * images.size(0)
            correct += int((logits.argmax(dim=1) == targets).sum().item())
            seen += images.size(0)
    return {"loss": total_loss / max(1, seen), "accuracy": correct / max(1, seen)}


def _export(
    model: Any,
    output_dir: Path,
    formats: list[str],
    image_size: int,
    device: Any,
    torch: Any,
) -> list[dict[str, str]]:
    model.eval()
    dummy = torch.zeros(1, 3, image_size, image_size, device=device)
    results: list[dict[str, str]] = []
    for format_ in formats:
        if format_ == "onnx":
            target = output_dir / "best.onnx"
            torch.onnx.export(
                model,
                dummy,
                target,
                input_names=["images"],
                output_names=["logits"],
                dynamic_axes={"images": {0: "batch"}, "logits": {0: "batch"}},
                opset_version=13,
            )
            results.append({"format": format_, "status": "succeeded", "path": str(target)})
        elif format_ == "torchscript":
            target = output_dir / "best.torchscript.pt"
            torch.jit.trace(model, dummy).save(str(target))
            results.append({"format": format_, "status": "succeeded", "path": str(target)})
        else:
            results.append(
                {
                    "format": format_,
                    "status": "skipped",
                    "reason": "classification export supports ONNX and TorchScript",
                }
            )
    return results

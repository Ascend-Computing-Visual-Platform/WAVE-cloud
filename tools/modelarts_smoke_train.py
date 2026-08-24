"""Tiny ModelArts validation job with no project data or third-party packages."""

from __future__ import annotations

import csv
import argparse
import hashlib
import json
import os
from pathlib import Path

import torch
from torch import nn


def write_artifact_manifest(output: Path) -> None:
    artifacts = []
    for path in sorted(output.iterdir()):
        if not path.is_file() or path.name == "artifact_manifest.json":
            continue
        artifacts.append(
            {
                "path": path.name,
                "size_bytes": path.stat().st_size,
                "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            }
        )
    (output / "artifact_manifest.json").write_text(
        json.dumps(
            {"version": 1, "algorithm": "sha256", "artifacts": artifacts},
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--train_url", default=os.environ.get("train_url", "outputs"))
    args, _ = parser.parse_known_args()
    output = Path(args.train_url)
    output.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(7)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    x = torch.randn(64, 4, device=device)
    y = (x.sum(dim=1, keepdim=True) > 0).float()
    model = nn.Sequential(nn.Linear(4, 8), nn.ReLU(), nn.Linear(8, 1)).to(device)
    optimizer = torch.optim.SGD(model.parameters(), lr=0.1)
    loss_fn = nn.BCEWithLogitsLoss()
    rows: list[dict[str, object]] = []
    for epoch in range(1, 2):
        optimizer.zero_grad()
        loss = loss_fn(model(x), y)
        loss.backward()
        optimizer.step()
        value = float(loss.detach().cpu())
        print(f"epoch={epoch} loss={value:.6f} device={device}", flush=True)
        rows.append({"epoch": epoch, "loss": value, "device": str(device)})
    torch.save(model.state_dict(), output / "model.pt")
    with (output / "result.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=["epoch", "loss", "device"])
        writer.writeheader()
        writer.writerows(rows)
    (output / "training.log").write_text("ModelArts smoke training completed\n", encoding="utf-8")
    write_artifact_manifest(output)


if __name__ == "__main__":
    main()

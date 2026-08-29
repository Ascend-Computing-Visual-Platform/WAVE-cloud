from __future__ import annotations

import json
import sys
from types import SimpleNamespace

from app.tasks.training_agent_worker import (
    TrainingAgentWorker,
    collect_local_training_capabilities,
)


def test_local_capability_probe_reports_gpu_cuda_and_packages(monkeypatch) -> None:
    monkeypatch.setattr(
        "app.tasks.training_agent_worker.resolve_training_python",
        lambda: __import__("pathlib").Path(sys.executable),
    )
    monkeypatch.setattr(
        "app.tasks.training_agent_worker.shutil.which",
        lambda name: "nvidia-smi" if name == "nvidia-smi" else None,
    )

    def fake_check_output(args, **_kwargs):
        if "--query-gpu=name,memory.total,driver_version" in args:
            return "NVIDIA RTX 4090, 24564, 560.01\n"
        return json.dumps(
            {
                "packages": {
                    "torch": True,
                    "torchvision": True,
                    "ultralytics": True,
                    "PIL": True,
                },
                "cuda_available": True,
                "cuda_version": "12.1",
                "python_version": "3.11.9",
            }
        )

    monkeypatch.setattr(
        "app.tasks.training_agent_worker.subprocess.check_output",
        fake_check_output,
    )

    capabilities = collect_local_training_capabilities()

    assert capabilities["ready"] is True
    assert capabilities["gpu_name"] == "NVIDIA RTX 4090"
    assert capabilities["gpu_memory_mb"] == 24564
    assert capabilities["cuda_available"] is True
    assert capabilities["issues"] == []


def test_local_capability_probe_reports_missing_packages_without_probe_failure(
    monkeypatch,
) -> None:
    monkeypatch.setattr(
        "app.tasks.training_agent_worker.resolve_training_python",
        lambda: __import__("pathlib").Path(sys.executable),
    )
    monkeypatch.setattr(
        "app.tasks.training_agent_worker.shutil.which",
        lambda name: "nvidia-smi" if name == "nvidia-smi" else None,
    )

    def fake_check_output(args, **_kwargs):
        if "--query-gpu=name,memory.total,driver_version" in args:
            return "NVIDIA RTX 4050, 6141, 610.62\n"
        return json.dumps(
            {
                "packages": {
                    "torch": False,
                    "torchvision": False,
                    "ultralytics": False,
                    "PIL": True,
                },
                "cuda_available": False,
                "cuda_version": None,
                "python_version": "3.12.6",
            }
        )

    monkeypatch.setattr(
        "app.tasks.training_agent_worker.subprocess.check_output",
        fake_check_output,
    )

    capabilities = collect_local_training_capabilities()

    assert capabilities["ready"] is False
    assert capabilities["issues"] == [
        "训练环境缺少依赖: torch, torchvision, ultralytics"
    ]


def test_worker_uses_registered_agent_callback_routes() -> None:
    worker = TrainingAgentWorker()
    calls: list[tuple[str, dict | None]] = []
    worker._api_post = lambda path, body=None: calls.append((path, body))  # type: ignore[method-assign]

    worker._send_metrics("job-1", {"loss": 0.2})
    worker._send_log("job-1", "line")
    worker._finish_job("job-1", status="succeeded")

    assert [path for path, _ in calls] == [
        "/api/jobs/job-1/metrics",
        "/api/jobs/job-1/logs",
        "/api/jobs/job-1/finish",
    ]


def test_worker_claims_only_local_gpu_agent_jobs() -> None:
    worker = TrainingAgentWorker(runner_id="gpu-a")
    captured: dict[str, object] = {}

    def fake_post(path, body=None):
        captured["path"] = path
        captured["body"] = body
        return {"ok": True, "data": {"claimed": False, "job": None}}

    worker._api_post = fake_post  # type: ignore[method-assign]
    assert worker._claim_job() is None
    assert captured["path"] == "/api/jobs/agent/claim"
    assert captured["body"] == {
        "mode": "local",
        "runner_id": "gpu-a",
        "provider": "local_gpu_agent",
    }


def test_worker_sends_dedicated_heartbeat_while_busy() -> None:
    worker = TrainingAgentWorker(runner_id="gpu-b")
    captured: dict[str, object] = {}

    def fake_post(path, body=None):
        captured["path"] = path
        captured["body"] = body
        return {"ok": True}

    worker._api_post = fake_post  # type: ignore[method-assign]
    worker._send_heartbeat()

    assert captured == {
        "path": "/api/jobs/agent/heartbeat",
        "body": {
            "runner_id": "gpu-b",
            "provider": "local_gpu_agent",
        },
    }


def test_worker_includes_capabilities_in_heartbeat_when_available() -> None:
    worker = TrainingAgentWorker(runner_id="gpu-c")
    worker._capabilities = {"ready": True, "gpu_name": "RTX 4090"}
    captured: dict[str, object] = {}
    worker._api_post = lambda path, body=None: captured.update(  # type: ignore[method-assign]
        path=path,
        body=body,
    )

    worker._send_heartbeat()

    assert captured["body"] == {
        "runner_id": "gpu-c",
        "provider": "local_gpu_agent",
        "capabilities": {"ready": True, "gpu_name": "RTX 4090"},
    }


def test_worker_maps_nested_task_spec_to_real_training_command(
    tmp_path,
    monkeypatch,
) -> None:
    dataset_root = tmp_path / "dataset"
    dataset_root.mkdir()
    captured: dict[str, object] = {}

    class FakeProcess:
        returncode = 0
        stdout = []

        def communicate(self, timeout=None):
            return ("", "")

    class FakeThread:
        def __init__(self, *, target, args, daemon):
            captured["thread_target"] = target
            captured["thread_args"] = args
            captured["thread_daemon"] = daemon

        def start(self) -> None:
            captured["thread_started"] = True
            # Run the target function so Popen is called and captured
            target_fn = captured.get("thread_target")
            if target_fn:
                target_fn(*captured.get("thread_args", ()))

    def fake_popen(args, **kwargs):
        captured["args"] = args
        captured["popen_kwargs"] = kwargs
        return FakeProcess()

    monkeypatch.setattr(
        "app.config.get_settings",
        lambda: SimpleNamespace(data_dir=str(tmp_path)),
    )
    monkeypatch.setattr(
        "app.tasks.training_agent_worker.subprocess.Popen",
        fake_popen,
    )
    monkeypatch.setattr(
        "app.tasks.training_agent_worker.threading.Thread",
        FakeThread,
    )

    worker = TrainingAgentWorker()
    worker._send_log = lambda *_args, **_kwargs: None  # type: ignore[method-assign]
    worker._api_post = lambda *a, **k: {"ok": True}  # prevent curl from calling Popen
    worker._materialize_platform_dataset = (  # type: ignore[method-assign]
        lambda *_args, **_kwargs: dataset_root
    )
    worker._spawn_training(
        {
            "id": "job-nested",
            "name": "nested training",
            "hyperparams": {
                "task_spec": {
                    "task_type": "detect",
                    "dataset": {"id": "dataset-1", "format": "yolo"},
                    "model": {"name": "yolo26"},
                    "train": {
                        "epochs": 7,
                        "batch": "auto",
                        "imgsz": 640,
                        "optimizer": "adamw",
                        "lr": 0.001,
                        "workers": 2,
                        "seed": 42,
                    },
                    "compression": {},
                    "export": {"formats": ["onnx", "torchscript"]},
                }
            },
        }
    )

    args = captured["args"]
    assert isinstance(args, list)
    assert args[args.index("--epochs") + 1] == "7"
    assert args[args.index("--model") + 1] == "yolo26"
    assert args[args.index("--data") + 1] == str(dataset_root)
    assert args[args.index("--export") + 1] == "onnx,torchscript"
    assert "coco8.yaml" not in args
    assert captured["thread_started"] is True


def test_worker_maps_classification_task_to_platform_runner(
    tmp_path,
    monkeypatch,
) -> None:
    dataset_root = tmp_path / "dataset"
    dataset_root.mkdir()
    captured: dict[str, object] = {}

    class FakeThread:
        def __init__(self, *, target, args, daemon):
            self.target = target
            self.args = args
            self.daemon = daemon

        def start(self) -> None:
            self.target(*self.args)

    monkeypatch.setattr(
        "app.config.get_settings", lambda: SimpleNamespace(data_dir=str(tmp_path))
    )
    monkeypatch.setattr("app.tasks.training_agent_worker.threading.Thread", FakeThread)
    worker = TrainingAgentWorker()
    worker._send_log = lambda *_args, **_kwargs: None  # type: ignore[method-assign]
    worker._run_training_sync = (  # type: ignore[method-assign]
        lambda job_id, args, output_dir: captured.update(
            job_id=job_id,
            args=args,
            output_dir=output_dir,
        )
    )
    worker._heartbeat_while_running = (  # type: ignore[method-assign]
        lambda _process: None
    )
    worker._materialize_platform_dataset = (  # type: ignore[method-assign]
        lambda *_args, **_kwargs: dataset_root
    )

    worker._spawn_training(
        {
            "id": "job-classify",
            "name": "classification",
            "hyperparams": {
                "task_spec": {
                    "task_type": "classify",
                    "dataset": {"id": "demo-5", "format": "imagefolder"},
                    "model": {"name": "resnet50"},
                    "train": {"epochs": 1, "batch": 4, "imgsz": 224},
                    "compression": {},
                    "export": {"formats": ["onnx"]},
                }
            },
        }
    )

    args = captured["args"]
    assert isinstance(args, list)
    assert args[args.index("--task") + 1] == "classify"
    assert args[args.index("--dataset-format") + 1] == "imagefolder"
    assert args[args.index("--model") + 1] == "resnet50"


def test_worker_preserves_classification_metrics() -> None:
    worker = TrainingAgentWorker()

    summary = worker._summarize_metrics(
        [
            {
                "epoch": 1,
                "loss": 0.4,
                "accuracy": 0.75,
                "val_loss": 0.5,
                "val_accuracy": 0.7,
                "lr": 0.001,
            }
        ]
    )

    assert summary == {
        "total_metrics_records": 1,
        "final_epoch": 1,
        "loss": 0.4,
        "accuracy": 0.75,
        "val_loss": 0.5,
        "val_accuracy": 0.7,
        "lr": 0.001,
    }

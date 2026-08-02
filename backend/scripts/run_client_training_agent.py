"""Dependency-light WAVE-client local Training Agent.

The controller uses only Python's standard library. The selected training
Python must provide PyTorch, Ultralytics and the requested export runtime.
All HTTP traffic is restricted to a loopback WAVE-client API.
"""

from __future__ import annotations

import argparse
import json
import os
import signal
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
TRAIN_SCRIPT = REPO_ROOT / "tools" / "wave_train.py"
DATA_ROOT = REPO_ROOT / "backend" / "data" / "files" / "trainings"
OFFLINE_POLICY_DIR = REPO_ROOT / "backend" / "scripts" / "client_offline_policy"
STOPPED = threading.Event()


class LocalApi:
    def __init__(self, base_url: str, agent_token: str) -> None:
        parsed = urllib.parse.urlsplit(base_url)
        if parsed.scheme not in {"http", "https"} or parsed.hostname not in {
            "127.0.0.1",
            "localhost",
            "::1",
        }:
            raise ValueError("WAVE-client Agent 仅允许连接本机 API")
        self.base_url = base_url.rstrip("/")
        self.agent_token = agent_token
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def json(
        self,
        path: str,
        payload: dict[str, Any] | None = None,
        *,
        method: str | None = None,
    ) -> dict[str, Any]:
        data = (
            json.dumps(payload, ensure_ascii=False).encode("utf-8")
            if payload is not None
            else None
        )
        for attempt in range(6):
            request = urllib.request.Request(
                self.base_url + path,
                data=data,
                method=method or ("POST" if data is not None else "GET"),
                headers={
                    "Content-Type": "application/json",
                    "X-Agent-Token": self.agent_token,
                },
            )
            try:
                with self.opener.open(request, timeout=30) as response:
                    return json.loads(response.read().decode("utf-8"))
            except urllib.error.HTTPError as exc:
                if exc.code not in {429, 502, 503, 504} or attempt == 5:
                    raise
                retry_after = exc.headers.get("Retry-After")
                delay = (
                    float(retry_after)
                    if retry_after and retry_after.isdigit()
                    else min(2**attempt, 10)
                )
                time.sleep(delay)
            except (OSError, urllib.error.URLError):
                if attempt == 5:
                    raise
                time.sleep(min(2**attempt, 10))
        raise RuntimeError("本机 API 请求重试耗尽")

    def best_effort_json(
        self,
        path: str,
        payload: dict[str, Any],
    ) -> dict[str, Any]:
        try:
            return self.json(path, payload)
        except (OSError, urllib.error.URLError):
            return {}

    def download(self, path: str, destination: Path) -> None:
        request = urllib.request.Request(
            self.base_url + path,
            headers={"X-Agent-Token": self.agent_token},
        )
        with self.opener.open(request, timeout=120) as response:
            destination.write_bytes(response.read())


def _load_config(job: dict[str, Any]) -> dict[str, Any]:
    raw = job.get("config_json") or job.get("hyperparams")
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, str):
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, dict) else {}
        except json.JSONDecodeError:
            return {}
    return {}


def _metrics(line: str) -> dict[str, Any] | None:
    try:
        value = json.loads(line)
    except json.JSONDecodeError:
        return None
    if not isinstance(value, dict):
        return None
    if value.get("type") == "metrics":
        return {key: item for key, item in value.items() if key != "type"}
    if isinstance(value.get("metrics"), dict):
        result = dict(value["metrics"])
        if "epoch" in value:
            result["epoch"] = value["epoch"]
        return result
    keys = {"loss", "mAP50", "mAP50-95", "mAP", "precision", "recall", "lr"}
    return value if any(key in value for key in keys) else None


def _safe_extract(archive_path: Path, destination: Path) -> None:
    destination_root = destination.resolve()
    with zipfile.ZipFile(archive_path) as archive:
        for member in archive.infolist():
            target = (destination / member.filename).resolve()
            if destination_root not in target.parents and target != destination_root:
                raise ValueError("训练数据归档包含不安全路径")
        archive.extractall(destination)


def _command(
    job: dict[str, Any],
    dataset_path: Path,
    output_dir: Path,
    training_python: Path,
    device: str,
) -> list[str]:
    config = _load_config(job)
    spec = (
        config.get("task_spec") if isinstance(config.get("task_spec"), dict) else config
    )
    train = spec.get("train") if isinstance(spec.get("train"), dict) else spec
    dataset = spec.get("dataset") if isinstance(spec.get("dataset"), dict) else spec
    model = spec.get("model") if isinstance(spec.get("model"), dict) else spec
    export = spec.get("export") if isinstance(spec.get("export"), dict) else spec
    compression = (
        spec.get("compression") if isinstance(spec.get("compression"), dict) else {}
    )
    export_formats = export.get("formats") or ["onnx"]
    if isinstance(export_formats, list):
        export_formats = ",".join(str(item) for item in export_formats)
    command = [
        str(training_python),
        str(TRAIN_SCRIPT),
        "--task",
        str(spec.get("task_type") or "detect"),
        "--model",
        str(model.get("checkpoint") or model.get("name") or "yolo26"),
        "--epochs",
        str(train.get("epochs", 10)),
        "--batch",
        str(train.get("batch", 4)),
        "--imgsz",
        str(train.get("imgsz", 640)),
        "--optimizer",
        str(train.get("optimizer", "adamw")),
        "--lr",
        str(train.get("lr", 0.001)),
        "--workers",
        str(train.get("workers", 2)),
        "--seed",
        str(train.get("seed", 42)),
        "--dataset-format",
        str(dataset.get("format") or "yolo"),
        "--name",
        str(job.get("name") or "wave-client-training"),
        "--output",
        str(output_dir),
        "--data",
        str(dataset_path),
        "--device",
        device,
        "--export",
        str(export_formats),
    ]
    distill = compression.get("distill", {})
    prune = compression.get("prune", {})
    quantize = compression.get("quantize", {})
    if isinstance(distill, dict) and distill.get("enabled"):
        command.extend(
            ["--distill", "--teacher", str(distill.get("teacher_model") or "")]
        )
    if isinstance(prune, dict) and prune.get("enabled"):
        command.extend(
            [
                "--prune",
                str(prune.get("method") or "magnitude"),
                "--prune-ratio",
                str(prune.get("ratio", 0.2)),
            ]
        )
    if isinstance(quantize, dict) and quantize.get("enabled"):
        command.extend(
            [
                "--quantize",
                str(quantize.get("method") or "int8_ptq"),
                "--quant-backend",
                str(quantize.get("backend") or "torch"),
            ]
        )
    return command


def _heartbeat(api: LocalApi, runner_id: str) -> None:
    while not STOPPED.wait(10):
        try:
            api.json(
                "/api/jobs/agent/heartbeat",
                {"runner_id": runner_id, "provider": "local_gpu_agent"},
            )
        except (OSError, urllib.error.URLError):
            pass


def _run_job(
    api: LocalApi,
    job: dict[str, Any],
    training_python: Path,
    device: str,
    runner_id: str,
) -> None:
    job_id = str(job["id"])
    output_dir = DATA_ROOT / job_id
    output_dir.mkdir(parents=True, exist_ok=True)
    archive_path = output_dir / "dataset.zip"
    try:
        api.download(f"/api/jobs/{job_id}/agent/dataset", archive_path)
        _safe_extract(archive_path, output_dir)
        dataset_path = output_dir / "dataset"
        if not (dataset_path / "data.yaml").is_file():
            raise ValueError("本地训练数据缺少 data.yaml")
        command = _command(
            job,
            dataset_path,
            output_dir,
            training_python,
            device,
        )
        api.best_effort_json(
            f"/api/jobs/{job_id}/logs",
            {"line": f"[client-agent] 使用本机设备 {device} 启动训练"},
        )
        process_env = os.environ.copy()
        existing_pythonpath = process_env.get("PYTHONPATH", "").strip()
        process_env.update(
            {
                "HF_HUB_OFFLINE": "1",
                "TRANSFORMERS_OFFLINE": "1",
                "WANDB_DISABLED": "true",
                "YOLO_OFFLINE": "true",
                "ULTRALYTICS_OFFLINE": "true",
                "COMET_MODE": "DISABLED",
                "COMET_START_ONLINE": "0",
                "CLEARML_OFFLINE_MODE": "1",
                "PYTHONUTF8": "1",
                "PYTHONPATH": os.pathsep.join(
                    part
                    for part in (str(OFFLINE_POLICY_DIR), existing_pythonpath)
                    if part
                ),
            }
        )
        process = subprocess.Popen(
            command,
            cwd=REPO_ROOT,
            env=process_env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        records: list[dict[str, Any]] = []
        output_line_count = 0
        assert process.stdout is not None
        for raw_line in process.stdout:
            line = raw_line.rstrip()
            if not line:
                continue
            print(line, flush=True)
            output_line_count += 1
            metric = _metrics(line)
            should_report_log = (
                output_line_count % 20 == 0
                or metric is not None
                or "epochs completed" in line
                or "export success" in line
                or line.startswith("[client-agent]")
            )
            if should_report_log:
                api.best_effort_json(f"/api/jobs/{job_id}/logs", {"line": line})
            if metric:
                records.append(metric)
                api.best_effort_json(f"/api/jobs/{job_id}/metrics", metric)
        exit_code = process.wait()
        final_metrics: dict[str, Any] = {
            "total_metrics_records": len(records),
        }
        if records:
            final_metrics.update(records[-1])
        if exit_code != 0:
            raise RuntimeError(f"本机训练进程退出码 {exit_code}")
        synced = api.json(
            f"/api/jobs/{job_id}/agent/sync-output",
            {"final_metrics": final_metrics},
        ).get("data", {})
        final_metrics["output_model_id"] = synced.get("output_model_id")
        final_metrics["artifact_count"] = len(synced.get("artifacts") or [])
        api.json(
            f"/api/jobs/{job_id}/finish",
            {
                "status": "succeeded",
                "runner_id": runner_id,
                "message": "[client-agent] 本机训练、测试与模型登记已完成",
                "metrics": final_metrics,
            },
        )
    except Exception as exc:
        try:
            api.json(
                f"/api/jobs/{job_id}/finish",
                {
                    "status": "failed",
                    "runner_id": runner_id,
                    "message": "[client-agent] 本机训练失败",
                    "error": str(exc),
                },
            )
        except Exception:
            pass
        raise
    finally:
        archive_path.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--api-base", default="http://127.0.0.1:5100")
    parser.add_argument("--poll-seconds", type=float, default=2.0)
    parser.add_argument("--runner-id", default="wave-client-local")
    parser.add_argument("--training-python", default=sys.executable)
    parser.add_argument("--device", default="0")
    args = parser.parse_args()

    token = os.environ.get("JOB_AGENT_SECRET", "").strip()
    if not token:
        raise SystemExit("JOB_AGENT_SECRET 未配置")
    training_python = Path(args.training_python).resolve()
    if not training_python.is_file():
        raise SystemExit(f"训练 Python 不存在: {training_python}")
    api = LocalApi(args.api_base, token)

    def stop(_signum: int, _frame: object) -> None:
        STOPPED.set()

    signal.signal(signal.SIGINT, stop)
    signal.signal(signal.SIGTERM, stop)
    threading.Thread(
        target=_heartbeat,
        args=(api, args.runner_id),
        daemon=True,
    ).start()
    print(
        f"WAVE-client Local Agent 已启动: device={args.device}, python={training_python}",
        flush=True,
    )
    while not STOPPED.is_set():
        try:
            claimed = api.json(
                "/api/jobs/agent/claim",
                {
                    "mode": "local",
                    "runner_id": args.runner_id,
                    "provider": "local_gpu_agent",
                },
            ).get("data", {})
            job = claimed.get("job") if claimed.get("claimed") else None
            if job:
                _run_job(
                    api,
                    job,
                    training_python,
                    args.device,
                    args.runner_id,
                )
        except (OSError, ValueError, RuntimeError, urllib.error.URLError) as exc:
            print(f"[client-agent] {exc}", file=sys.stderr, flush=True)
        STOPPED.wait(args.poll_seconds)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

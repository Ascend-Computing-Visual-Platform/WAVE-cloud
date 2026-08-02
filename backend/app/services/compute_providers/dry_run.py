from __future__ import annotations

import shlex

from app.schemas.pipeline_spec import DryRunCommand
from app.schemas.task_spec import TaskSpec
from app.services.compute_providers.base import ComputeProvider


def build_dry_run_command(task_spec: TaskSpec) -> DryRunCommand:
    providers: dict[str, ComputeProvider] = {
        "local_docker": LocalDockerProvider(),
        "ssh_gpu": SSHGpuProvider(),
        "huawei_modelarts": HuaweiModelArtsProvider(),
        "aliyun_pai": AliyunPAIProvider(),
    }
    return providers[task_spec.compute.provider].dry_run(task_spec)


class LocalDockerProvider(ComputeProvider):
    name = "local_docker"

    def dry_run(self, task_spec: TaskSpec) -> DryRunCommand:
        dataset_path = task_spec.dataset.local_path or task_spec.dataset.id
        train_args = _train_args(
            task_spec,
            dataset_path="/workspace/dataset",
            output_path="/workspace/artifacts",
        )
        script_command = (
            "powershell -ExecutionPolicy Bypass -File scripts/run-local-gpu-train.ps1 "
            f"-DatasetPath {_quote(dataset_path)} "
            f"-Model {_quote(_normalize_local_model(task_spec.model.name or 'yolo11n.yaml'))} "
            f"-Epochs {task_spec.train.epochs} "
            f"-ImgSz {task_spec.train.imgsz} "
            f"-Batch {_quote(str(task_spec.train.batch))} "
            f"-Workers {task_spec.train.workers} "
            f"-DatasetFormat {_quote(task_spec.dataset.format or 'yolo')} "
            f"-Optimizer {_quote(task_spec.train.optimizer)} "
            f"-Lr {task_spec.train.lr} "
            f"-Export {_quote(','.join(task_spec.export.formats))}"
            f"{_powershell_compression_flags(task_spec)}"
        )
        command = (
            "docker run --rm --gpus all "
            f"--mount type=bind,source={_quote(dataset_path)},target=/workspace/dataset,readonly "
            "--mount type=bind,source=%cd%\\artifacts,target=/workspace/artifacts "
            "wave-trainer:latest "
            f"{train_args}"
        )
        return DryRunCommand(
            provider=self.name,
            command=script_command,
            commands=[
                "docker build -f docker/trainer.Dockerfile -t wave-trainer:latest .",
                script_command,
                command,
            ],
            working_directory="仓库根目录",
            safety_notes=[
                "dry-run 只生成命令，不会启动训练",
                "scripts/run-local-gpu-train.ps1 会构建训练镜像并在本地 GPU 上运行",
                "真实运行前需人工确认 GPU、数据集路径和 artifacts 挂载目录",
            ],
        )


class SSHGpuProvider(ComputeProvider):
    name = "ssh_gpu"

    def dry_run(self, task_spec: TaskSpec) -> DryRunCommand:
        dataset_path = task_spec.dataset.local_path or task_spec.dataset.id
        remote_root = "~/wave-runs"
        profile = task_spec.compute.profile_id or "ssh_profile_id"
        train_args = _train_args(
            task_spec,
            dataset_path=f"{remote_root}/dataset",
            output_path=f"{remote_root}/artifacts",
        )
        commands = [
            f"scp -r {_quote(dataset_path)} <user>@<host>:{remote_root}/dataset",
            f"ssh <user>@<host> 'cd {remote_root} && python tools/wave_train.py {train_args}'",
        ]
        return DryRunCommand(
            provider=self.name,
            command=" && ".join(commands),
            commands=commands,
            working_directory=remote_root,
            required_profile_fields=[
                "host",
                "port",
                "username",
                "private_key_ref",
                "workspace_path",
            ],
            safety_notes=[
                f"使用 compute.profile_id={profile} 查找 SSH 配置",
                "不在命令或日志中展开 SSH 私钥内容",
                "真实远程执行必须二次审批",
            ],
        )


class HuaweiModelArtsProvider(ComputeProvider):
    name = "huawei_modelarts"

    def dry_run(self, task_spec: TaskSpec) -> DryRunCommand:
        payload = _cloud_payload(task_spec)
        payload.update(
            {
                "provider": "huawei_modelarts",
                "required_credentials": [
                    "MODELARTS_PROJECT_ID",
                    "MODELARTS_ENDPOINT",
                    "OBS dataset/checkpoint paths",
                ],
            }
        )
        return DryRunCommand(
            provider=self.name,
            command="modelarts jobs create <payload.json>",
            commands=["modelarts jobs create <payload.json>"],
            required_profile_fields=[
                "project_id",
                "endpoint",
                "obs_bucket",
                "agency_name",
            ],
            safety_notes=[
                "第一版仅生成提交参数，不调用 ModelArts API",
                "AK/SK 必须来自 profile/config，禁止写入 payload 预览和日志",
            ],
            submit_payload_preview=payload,
        )


class AliyunPAIProvider(ComputeProvider):
    name = "aliyun_pai"

    def dry_run(self, task_spec: TaskSpec) -> DryRunCommand:
        payload = _cloud_payload(task_spec)
        payload.update(
            {
                "provider": "aliyun_pai",
                "required_credentials": [
                    "PAI workspace_id",
                    "OSS dataset/checkpoint paths",
                    "RAM role or profile reference",
                ],
            }
        )
        return DryRunCommand(
            provider=self.name,
            command="aliyun pai CreateJob --body file://payload.json",
            commands=["aliyun pai CreateJob --body file://payload.json"],
            required_profile_fields=[
                "workspace_id",
                "region",
                "oss_bucket",
                "role_arn",
            ],
            safety_notes=[
                "第一版仅生成提交参数，不调用 PAI DLC API",
                "AccessKey/Secret 只允许通过 profile 引用，不写入日志",
            ],
            submit_payload_preview=payload,
        )


def _train_args(task_spec: TaskSpec, *, dataset_path: str, output_path: str) -> str:
    compression_flags: list[str] = []
    if task_spec.compression.distill.enabled:
        teacher = task_spec.compression.distill.teacher_model or ""
        compression_flags.extend(["--distill", "--teacher", teacher])
    if task_spec.compression.prune.enabled:
        compression_flags.extend(
            [
                "--prune",
                task_spec.compression.prune.method,
                "--prune-ratio",
                str(task_spec.compression.prune.ratio),
            ]
        )
    if task_spec.compression.quantize.enabled:
        compression_flags.extend(
            [
                "--quantize",
                task_spec.compression.quantize.method,
                "--quant-backend",
                task_spec.compression.quantize.backend,
            ]
        )

    args = [
        "--task",
        task_spec.task_type,
        "--model",
        task_spec.model.name or "",
        "--data",
        dataset_path,
        "--output",
        output_path,
        "--dataset-format",
        task_spec.dataset.format or "",
        "--epochs",
        str(task_spec.train.epochs),
        "--batch",
        str(task_spec.train.batch),
        "--imgsz",
        str(task_spec.train.imgsz),
        "--optimizer",
        task_spec.train.optimizer,
        "--lr",
        str(task_spec.train.lr),
        "--workers",
        str(task_spec.train.workers),
        "--seed",
        str(task_spec.train.seed),
        "--export",
        ",".join(task_spec.export.formats),
        *compression_flags,
    ]
    return " ".join(shlex.quote(arg) for arg in args if arg != "")


def _powershell_compression_flags(task_spec: TaskSpec) -> str:
    flags: list[str] = []
    if task_spec.compression.distill.enabled:
        flags.append(" -Distill")
        if task_spec.compression.distill.teacher_model:
            flags.append(
                f" -Teacher {_quote(task_spec.compression.distill.teacher_model)}"
            )
    if task_spec.compression.prune.enabled:
        flags.append(f" -Prune {_quote(task_spec.compression.prune.method)}")
        flags.append(f" -PruneRatio {task_spec.compression.prune.ratio}")
    if task_spec.compression.quantize.enabled:
        flags.append(f" -Quantize {_quote(task_spec.compression.quantize.method)}")
        flags.append(f" -QuantBackend {_quote(task_spec.compression.quantize.backend)}")
    return "".join(flags)


def _cloud_payload(task_spec: TaskSpec) -> dict:
    return {
        "task_type": task_spec.task_type,
        "model": task_spec.model.model_dump(),
        "dataset": {
            "id": task_spec.dataset.id,
            "version_id": task_spec.dataset.version_id,
            "format": task_spec.dataset.format,
        },
        "train": task_spec.train.model_dump(),
        "compression": task_spec.compression.model_dump(),
        "export": task_spec.export.model_dump(),
        "limits": {
            "max_budget": task_spec.compute.max_budget,
            "max_hours": task_spec.compute.max_hours,
            "gpu_type": task_spec.compute.gpu_type,
        },
    }


def _normalize_local_model(model: str) -> str:
    aliases = {
        "yolo26": "yolo11n.yaml",
        "yolov26": "yolo11n.yaml",
        "yolov11": "yolo11n.yaml",
        "yolo11": "yolo11n.yaml",
        "yolov8": "yolov8n.yaml",
        "yolo8": "yolov8n.yaml",
    }
    return aliases.get(model.lower(), model)


def _quote(path: str) -> str:
    if " " in path or ":" in path or "\\" in path:
        return f'"{path}"'
    return path

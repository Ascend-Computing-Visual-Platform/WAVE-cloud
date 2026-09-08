# Train Studio

## Configure a Huawei account in the training page

Select Huawei Cloud in the compute provider section and choose **Configure
Huawei key**. Enter the IAM user's AK and SK, then save. The form fields are
password inputs and are cleared after the request. A successful save refreshes
provider readiness and the Huawei wallet query immediately.

This UI configures only the current user's cloud identity. Administrators must
still configure `CREDENTIAL_ENCRYPTION_KEY`, ModelArts project/endpoint,
runtime/flavor and OBS bucket settings on the backend. The create button stays
disabled and the readiness panel lists missing platform settings until that
server configuration is complete.

Replacing the key pair requires entering both values again. The stored SK is
never displayed. Removing the key pair from the same dialog also removes any
personal OBS credentials stored in the shared credential record.

## Session recovery and deployable results

The page stores the current compute-session ID for fast reloads, but that
browser value is only a cache. If it is absent or stale, the page asks
`GET /api/compute/sessions?project_id=<id>&limit=1` for the latest owned session
and restores its linked job. This keeps training history available after local
storage is cleared.

Live jobs must have either one dedicated `job_sync_worker` process or embedded
sync enabled for single-process development. The worker continues status, log,
artifact, and ONNX registration after the page is closed. A successful job
without an ONNX export is displayed as training success but not deployment
ready; the job result includes a concrete `deployment_blocker`.

## Platform-owned classification training

Classification is now a first-class platform task. The user only supplies an
ImageFolder directory and selects `classify`; the platform owns the training
entrypoint and does not ask the user to write or upload a Python training
script.

Accepted input layouts are either `dataset/<class>/*` or the explicit layout
`dataset/train/<class>/*` and `dataset/val/<class>/*`. For an unsplit dataset,
the backend creates a deterministic per-class validation split before it
uploads or runs the job. Empty files and Windows `Zone.Identifier` sidecar
files are ignored. At least two classes and two images per class are required
when the split must be generated.

The platform runner is `tools/wave_train.py --task classify`; its implementation
is in `tools/wave_classify.py`. It uses the selected platform model (AlexNet or
ResNet50), writes checkpoints, metrics, class names, a summary and optional
ONNX/TorchScript exports. ModelArts, AutoDL and Alibaba PAI upload this runner
as part of the job preparation. The frontend validation endpoint is
`POST /api/task-specs/validate-dataset`.

The Training Agent preserves classification metrics (`accuracy`,
`val_accuracy`, `loss`, and `val_loss`) and imports `train_summary.json` when
it registers the generated checkpoints and deployable ONNX model. This keeps
classification results available through the same job result APIs as
detection training.

本文说明项目训练页的当前控制面、实际执行路径和验收边界。项目级状态见 [project-progress.md](project-progress.md)，云供应商细节见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 当前能力

Train Studio 可以：

- 选择任务、模型、数据集、epoch、batch、图像尺寸和优化参数。
- 创建 `TrainingJob`，查看状态、日志和指标。
- 使用 Agent API 领取任务并回写执行结果。
- 在满足开关和配置时，由本地 Training Agent 自动启动 `tools/wave_train.py`。
- 为 AutoDL、ModelArts 等创建算力会话，并在支持的供应商上查询远端状态。

页面能创建任务不代表所选后端一定真实执行。每条执行路径必须单独确认。

## 任务规格

前端把训练选择写入任务配置和 `TaskSpec`。供应商和 runner 应从同一规格生成：

- 任务类型和模型。
- 数据集 ID、格式和路径。
- epoch、batch、imgsz、优化器、学习率。
- 芯片、镜像、时长和产物目录。

当前本地 worker 直接读取 `TrainingJob.config_json` 顶层字段，而部分 Train Studio 数据仍可能嵌套在 `task_spec` 中。字段没有对齐时会回退到 `coco8.yaml` 和默认参数，因此在补齐映射测试前，不能把“任务创建成功”当作“按页面配置训练成功”。

## 本地训练

### 手工 Agent 回写

```bash
export JOB_AGENT_SECRET=<secret>
python backend/scripts/agent_ingest_demo.py --steps 5
```

该脚本演示 claim、日志、指标和 finish，不执行真实模型训练。

### 自动 Training Agent

```dotenv
JOB_AGENT_SECRET=<secret>
WAVE_TRAINING_AGENT_ENABLED=true
WAVE_TRAINING_PYTHON=D:\path\to\cuda-env\python.exe
```

后端生命周期会启动 `training_agent_worker.py`。worker 领取 `mode=local` 的任务，启动 `tools/wave_train.py`，解析 stdout 中的指标并回写任务。

Windows 本地 GPU 推荐把训练依赖与 FastAPI 环境隔离：

```powershell
python -m venv backend\.venv-training
.\backend\.venv-training\Scripts\python.exe -m pip install --upgrade pip setuptools wheel
.\backend\.venv-training\Scripts\python.exe -m pip install torch==2.7.0 torchvision==0.22.0 --index-url https://download.pytorch.org/whl/cu126
.\backend\.venv-training\Scripts\python.exe -m pip install "ultralytics>=8.3.40,<9" "onnx>=1.17,<2" "onnxscript>=0.3,<1" "PyYAML>=6,<7"
```

根目录 `.env` 配置示例：

```dotenv
JOB_AGENT_SECRET=<本机随机长密钥>
WAVE_TRAINING_AGENT_ENABLED=true
WAVE_TRAINING_PYTHON=C:/path/to/WAVE-cloud/backend/.venv-training/Scripts/python.exe
WAVE_TRAINING_AGENT_RUNNER_ID=local-gpu
```

`JOB_AGENT_SECRET` 和机器绝对路径只保存在 Git 忽略的 `.env`，不得提交。训练子进程的
Ultralytics 配置目录固定在 `backend/data/ultralytics`，避免依赖用户 Roaming 目录。Windows
使用独立进程组和 `terminate/kill` 终止训练；Linux 使用 POSIX process group。

6GB 显存的笔记本 GPU 建议从 nano 模型、`imgsz=320`、`batch=2` 或 `4`、`workers=0`
开始，再根据显存占用逐步增大；显存不足不是 Agent 离线，应降低 batch 或图像尺寸。

推荐生产和 Docker 开发环境让 API 保持
`WAVE_TRAINING_AGENT_ENABLED=false`，在 GPU 宿主机单独运行：

```powershell
.\backend\.venv\Scripts\python.exe backend\scripts\run_training_agent.py
```

首次启动前可只做环境检查，不领取训练任务：

```powershell
.\backend\.venv\Scripts\python.exe backend\scripts\run_training_agent.py --check
```

Linux/macOS 对应命令使用
`backend/.venv/bin/python backend/scripts/run_training_agent.py --check`。Agent
启动后会通过心跳上报脱敏后的运行能力。训练页的本地训练区域会分别显示后端认证、Agent
连接、训练 Python、NVIDIA GPU 和 PyTorch CUDA 五项检查，并展示 GPU 名称、显存、驱动和
问题原因。平台不会上报环境变量值、共享密钥或完整 Python 路径。能力检查不通过时，页面会
阻止创建本地任务，避免任务长期停留在 `queued`。

已知限制：

- 进程内线程和子进程无法在后端重启后恢复。
- 取消、重试、租约、去重和资源隔离未完整实现。
- 没有统一 GPU 调度与并发配额。
- 把 Agent 放进 Web lifespan 时，多 Gunicorn worker 会各启动一份；独立进程模式可避免这一问题。

## AutoDL

Detection and segmentation training require at least two images with saved
annotations so the platform can build non-empty training and validation sets.
The project uploader accepts images together with same-name YOLO `.txt`, VOC
`.xml`, or supported JSON annotation files. Uploading images alone does not
create labels; existing images can instead be labelled and saved in the
project annotation page. Label files selected after the images were uploaded
are matched to existing dataset images by case-insensitive basename, so users
do not need to upload duplicate image bytes merely to attach labels.

AutoDL is platform-managed and does not use `compute.profile_id`. The training
page therefore does not ask users for a configuration ID when AutoDL is
selected. The backend resolves `AUTODL_TOKEN`, the selected GPU specification
UUID and the runtime image UUID from server configuration. `profile_id` is
reserved for the `ssh_gpu` execution backend, where it identifies a stored SSH
host profile; it must never contain a cloud token or private key.

The WAVE endpoint `GET /api/compute/autodl/instances` returns a normalized
array of redacted instance objects. Provider-specific response envelopes must
not leak into React state. The frontend API adapter also accepts the previous
AutoDL `{data: {list: [...]}}` response during rolling upgrades and rejects
malformed payloads before the training page renders them. This prevents the
instance panel from replacing the whole page with the global error boundary.

真实项目训练需同时满足：

```dotenv
WAVE_COMPUTE_PROVIDER_MODE=live
AUTODL_ENABLE_REAL_CREATE=true
AUTODL_PROJECT_TRAINING_ENABLED=true
AUTODL_TOKEN=<token>
AUTODL_IMAGE_UUID=<image-id>
```

AutoDL provider readiness and wallet sufficiency are checked separately. Live
mode, the server-side token, and the real-training switches determine provider
readiness; the real wallet and compute quote determine whether a session can be
created. A low balance must not be reported as missing provider configuration.

后端会导出项目 YOLO 数据、创建实例、等待 SSH、上传数据、启动训练、回写日志和下载产物。训练后默认关机，释放实例必须由用户确认。

这条链路已有一次真实 RTX 4090 + YOLO11n 一轮训练验收记录，但后台训练仍是 FastAPI 进程内任务。真实库存、单价和最终费用以 AutoDL 返回值与账单为准。

## ModelArts

ModelArts adapter 已实现 create/status/log/stop，并能从 OBS 回写/列出产物。2026-07-27 已从 Train Studio 链路使用项目现有 8 张标注图片，在 Tesla V100 上完成 1 epoch YOLO 训练；关联任务最终为 `succeeded`，会话已释放，OBS 中存在权重、指标、摘要和通过校验的 ONNX。该验收不等于完成了所有地域、规格、失败恢复和生产容灾。

产物面板按文件名去重；如果训练器同时在输出根目录和内部运行目录写入同名权重或指标，页面优先显示输出根目录中的规范文件。云端原始对象不会因页面去重而被删除。

实际操作与脱敏验收要求见 [modelarts-live-operations.md](modelarts-live-operations.md)。

## Alibaba PAI

PAI adapter 已使用独立 `ALIYUN_*` 配置和官方 SDK，并具备 create/status/log/stop 与项目数据导出代码；当前仍缺真实账号验收，因此不能把 readiness 或 payload 预览写成真实作业成功。完成 PAI-DLC 与 OSS artifact 端到端验收后才能升级状态。

阿里云供应商选项暂不在 Train Studio 页面展示。后端适配器继续保留兼容能力；旧版浏览器配置中的 `aliyun_cloud` 会在加载时回退到 AutoDL，避免页面保留不可用的隐藏选项。

Train Studio 创建真实托管训练时，先完成配置检查、报价和费用确认；用户确认后才持久化 `TrainingJob`，再由唯一的 `ComputeSession` 提交远端作业，避免取消确认后遗留排队任务，也避免一次点击产生两个付费任务。页面按项目保存当前会话 ID，刷新后从后端恢复状态、日志和产物；运行中可停止，终态可释放，OBS 下载通过后端生成短期签名地址，前端不接触云密钥。

## 训练模式选择

训练模式与云平台供应商是两个不同概念：

- `本地训练` 固定使用本机 `local_gpu_agent`。页面只检查 Training Agent 是否在线，不查询云端余额、报价或配置，也不会产生云端费用。
- 本地模式的“重新检测”会刷新 Agent 心跳和 GPU/Python/CUDA 能力；“如何启动本机 Agent”可直接复制自检与启动命令。
- `云端训练` 使用统一的云端 TaskSpec，再通过算力市场供应商选择 AutoDL 或华为云。页面会展示 GPU、镜像、预算和最长时长，并在创建前要求确认费用。
- 旧版保存配置没有 `execution_mode` 时，`local_gpu_agent`、`local_docker`、`ssh_gpu` 会迁移为本地模式，`huawei_modelarts` 会迁移为云端模式。
- 云端确认框选择取消时，不创建 `TrainingJob` 或 `ComputeSession`，本机 Agent 也不会领取任务。
- 云端任务已创建但会话提交失败时，任务会进入 `failed`，提交错误保存在任务指标快照的 `cloud_submission.error`。

前端提交的 `TaskSpec.execution_mode` 只能是 `local` 或 `cloud`。后端同时校验执行模式与 `compute.provider` 的组合；旧客户端未传该字段时，后端根据 provider 推断以保持兼容。

## 状态与停止

本地任务和算力会话是不同对象：

- `TrainingJob`：描述训练任务及日志、指标和结果。
- `ComputeSession`：描述云实例或托管训练作业及供应商 ID、状态和费用信息。

对托管供应商查询会话时，后端可能刷新远端状态、日志和产物。不同操作也必须区分：

- `stop`：停止训练作业。
- `power_off`：关闭实例并停止主要 GPU 计费。
- `release`：删除/释放实例，通常不可恢复。

页面不得把 WAVE 本地状态更新等同于供应商资源已经回收。

## 压缩与导出边界

`tools/wave_train.py` 主要覆盖 YOLO detect。ONNX/TorchScript 是训练后 best-effort 导出；TensorRT/Ascend OM 需要目标工具链。蒸馏、剪枝和量化配置可能只进入 summary 并标记 skipped，不得仅凭表单选项写成真实压缩已执行。

## 最小验收

### 本地 worker

1. 创建带固定参数和数据集的本地任务。
2. 确认 worker 领取的是目标任务。
3. 确认 runner 实际参数与页面一致，而不是默认 `coco8`。
4. 确认日志、指标和最终状态进入网页。
5. 验证失败、取消、重复 worker 和后端重启后的行为。

### 云供应商

1. readiness 不返回任何密钥。
2. 创建前显示供应商、SKU、时长和费用风险。
3. 记录真实远端 job/instance ID。
4. 能查询远端状态和日志。
5. 产物能回写或枚举并校验。
6. stop/power_off/release 后在供应商控制台确认资源已停止计费。
7. 留存脱敏验收记录，并明确单次测试不代表模型精度或生产可靠性。

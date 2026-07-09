# TrainStudio 低代码训练配置

TrainStudio 是 WAVE-cloud 的项目内低代码训练配置能力，入口为项目侧栏的 **模型 / 训练**，路由为 `/projects/:projectSlug/train`。当前已经打通训练任务规格、YOLO 数据集结构校验、Pipeline Preview、Provider dry-run、命名自定义配置保存、从 TrainStudio 直接创建 `TrainingJob`，以及模拟算力市场的询价、余额冻结和开机会话。

当前边界：创建任务会把 `task_spec`、Pipeline Preview、dry-run 命令和 warnings 固化到 `training_jobs.config_json`，状态为 `queued`；算力市场会创建 `ComputeSession(status=running)` 模拟实例并冻结余额；它不会自动启动本地训练进程，也不会真实调用 SSH、AutoDL、华为云、ModelArts 或 PAI。

## 本地 Docker 运行

在仓库根目录准备 `.env` 后启动控制台：

```powershell
docker compose up --build
```

访问：

- 前端：http://127.0.0.1:5173
- 后端健康检查：http://127.0.0.1:5000/health

打开前端后进入某个项目，在 **数据集** 页或 **标注** 页点击 **训练模型**，或从项目侧栏进入 **训练**。默认会填入：

- 数据集路径：`E:\test_drone_data`
- 任务：检测
- 模型：YOLOv26
- Provider：本地 Docker
- 导出：ONNX + Ascend OM

## 页面动作

| 动作 | 后端接口 | 结果 |
|------|----------|------|
| 保存/载入自定义配置 | 浏览器 localStorage | 按项目保存命名配置，便于复用不同模型、训练参数、云平台和芯片组合 |
| 校验 YOLO | `POST /api/task-specs/validate-yolo` | 读取本地路径结构、`data.yaml`、图片/标签计数 |
| 生成 Pipeline | `POST /api/pipelines/preview` | 返回 dataset/train/evaluate/export 等步骤预览 |
| 生成 dry-run | `POST /api/pipelines/dry-run` | 返回可复制命令，不执行训练 |
| 创建训练任务 | `POST /api/pipelines/jobs` | 创建 `TrainingJob(status=queued)`，并返回 job、pipeline、dry-run、warnings |
| 拉取算力 SKU | `GET /api/compute/skus` | 返回 AutoDL / 华为云模拟 SKU、显卡、价格、库存 |
| 查询/充值余额 | `GET /api/compute/account` / `POST /api/compute/account/dev-grant` | 查询模拟 CNY 余额、冻结金额；开发环境模拟充值 |
| 算力询价 | `POST /api/compute/quote` | 根据任务规格、Provider、显卡和最长运行时间返回推荐运行环境、预估费用、可替代 SKU |
| 开机/停止算力 | `POST /api/compute/sessions` / `POST /api/compute/sessions/{id}/stop` | 创建或停止模拟算力会话，冻结/扣减/释放模拟余额 |

`POST /api/pipelines/jobs` 会根据 provider 写入任务模式：

- `local_docker` / `ssh_gpu`：`mode=local`
- `huawei_modelarts` / `aliyun_pai`：`mode=cloud`

## 模拟算力市场

第一版算力市场位于 `backend/app/services/compute_market.py` 和 `backend/app/routers/compute.py`，用于先把产品流程跑通：选择 Provider、选择显卡、看价格和库存、估算运行环境、冻结余额、创建开机会话。

支持的 Provider：

- `autodl`：AutoDL 模拟目录
- `huawei_cloud`：华为云模拟目录
- `aliyun_cloud`：阿里云模拟目录

支持的显卡：`RTX 3080`、`RTX 3090`、`RTX 4080`、`RTX 4090`、`RTX 5090`、`RTX 5090D`。

询价逻辑会读取当前 TrainStudio 任务规格，并结合 `task_type`、`imgsz`、`batch`、`distill`、`export` 等字段估算：

- 最低/推荐显存
- vCPU、内存、磁盘容量
- 推荐镜像标签
- 选择原因与 warnings
- 按最长运行时间计算的预估冻结金额

如果用户选择的 Provider + 显卡没有空余库存，或者显存低于任务估算需求，接口会返回可替代 SKU，并提示用户切换。当前价格、库存和运行环境均为 mock catalog，不代表真实 AutoDL 或华为云报价。

### 余额与计费模拟

首次查询 `GET /api/compute/account` 会为当前用户创建 100 CNY 模拟余额。开发接口 `POST /api/compute/account/dev-grant` 可追加模拟余额。

创建 `ComputeSession` 时会按 `price_cents_per_hour * max_hours` 冻结余额；停止会话时会至少扣除 0.01 CNY，并释放剩余冻结金额。账变记录写入 `billing_ledgers`，会话记录写入 `compute_sessions`。

### 真实云接入边界

当前开机返回的 `provider_payload` 明确标记 `mode=simulation`，不会向 AutoDL、华为云或阿里云发送真实创建实例请求。后续接真实 Provider 时，应把 AutoDL / 华为云 / 阿里云 Token 放在服务端环境变量或密钥管理系统中，由后端代表平台统一账号调用 Provider API；不要让用户在聊天或前端输入平台主账号密钥。

真实接入的后端 adapter、云账号配置和验收标准见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## YOLO 数据集结构

YOLO 校验支持两种常见目录：

```text
E:\test_drone_data
  data.yaml
  images/
    train/
    val/
  labels/
    train/
    val/
```

或：

```text
E:\test_drone_data
  data.yaml
  train/
    images/
    labels/
  val/
    images/
    labels/
```

校验只读取目录、`data.yaml` 和文件名统计，不会执行训练脚本。

## dry-run 边界

`POST /api/pipelines/dry-run` 只生成命令，不会执行 Docker、SSH、ModelArts 或 PAI 调用。

- `local_docker`：生成 `scripts/run-local-gpu-train.ps1` 和底层 `docker run` 命令。执行该脚本会构建 `docker/trainer.Dockerfile` 并在本地 GPU 上启动训练。
- `ssh_gpu`：生成 `scp` / `ssh` 模板，并列出需要的 profile 字段。模板假设远端已有仓库、Python 环境和 `tools/wave_train.py`。
- `huawei_modelarts`：生成脱敏提交 payload 预览，不记录 AK/SK，不调用 ModelArts API。
- `aliyun_pai`：生成脱敏 PAI DLC payload 预览，不记录 AccessKey/Secret，不调用 PAI API。

真实远程执行和云资源创建必须另走人工审批或后续 Agent/Provider 执行层。

## 本地 GPU 冒烟训练

仓库提供一个最小真实训练 runner，用于先验证本机 GPU、数据集和 artifacts 链路。入口包括：

- `tools/wave_train.py`
- `scripts/run-local-gpu-train.ps1`
- `scripts/run-local-gpu-train-conda.ps1`
- `docker/trainer.Dockerfile`

runner 当前支持 `detect` + YOLO 数据集。TrainStudio 生成的主要参数已能被 runner 接收：`--dataset-format`、`--optimizer`、`--lr`、`--export`、`--distill`、`--teacher`、`--prune`、`--prune-ratio`、`--quantize`、`--quant-backend`。

执行行为：

- `optimizer` 和 `lr` 会传给 Ultralytics `YOLO.train()`。
- `onnx` / `torchscript` 会在训练后对 `best.pt` 或 `last.pt` 做 best-effort 导出。
- `tensorrt` / `ascend_om` 会写入 `train_summary.json` 为 skipped，因为需要目标机器上的 TensorRT 或 CANN/ATC 工具链。
- 蒸馏、剪枝、量化参数会写入 `train_summary.json` 为 skipped；当前 runner 尚未实现压缩训练。

如果本机已有 `yolo26` Conda 环境，推荐先走 Conda 路径：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run-local-gpu-train-conda.ps1 `
  -CondaEnv yolo26 `
  -DatasetPath "E:\test_drone_data" `
  -Model yolo11n.yaml `
  -Epochs 1 `
  -ImgSz 320 `
  -Batch 4 `
  -Workers 0 `
  -Fraction 0.05 `
  -Optimizer adamw `
  -Lr 0.001 `
  -Export onnx
```

Docker 路径用于验证容器化训练：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run-local-gpu-train.ps1 `
  -DatasetPath "E:\test_drone_data" `
  -Model yolo11n.yaml `
  -Epochs 1 `
  -ImgSz 320 `
  -Batch 4 `
  -Workers 2 `
  -Fraction 0.2 `
  -Optimizer adamw `
  -Lr 0.001 `
  -Export onnx
```

输出会写入 `artifacts/train-runs/<run-name>/`。脚本会为训练运行时生成一份 `runtime-data.yaml`，覆盖原始 `data.yaml` 中可能过期的 `path`。训练结束后会写入 `train_summary.json`，记录 runtime、训练参数、导出结果、压缩策略处理状态和 artifacts 列表。

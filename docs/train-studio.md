# TrainStudio 低代码训练配置

TrainStudio 是 WAVE-cloud 的项目内低代码训练配置模块。组件、状态管理和后端 API 已覆盖训练任务规格、YOLO 数据集校验、Pipeline Preview、Provider dry-run、命名配置、`TrainingJob` 创建、算力询价和会话创建。

用户入口已挂载：项目侧栏和数据集页面可进入 `/projects/:projectSlug/train`，由 `ProjectTrainPage` 把当前项目、数据集和版本信息绑定到 TrainStudio。

执行边界：创建任务会把 `task_spec`、Pipeline Preview、dry-run 和 warnings 固化到 `training_jobs.config_json`，状态为 `queued`；默认算力模式只创建模拟 `ComputeSession` 并冻结模拟余额。当前工作树可在 `WAVE_COMPUTE_PROVIDER_MODE=live` 且 `AUTODL_ENABLE_REAL_CREATE=true` 时提交 AutoDL 实例创建；首次联调可再开启 `AUTODL_SMOKE_TRAINING=true`，用官方 COCO8 执行一次真实 GPU 烟雾训练。当前还不会轮询实例、真实关机/释放、采集日志或回写 checkpoint。华为云 ModelArts 与阿里云 PAI 仍只生成预检和脱敏 payload。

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
| 查询 Provider 就绪状态 | `GET /api/compute/providers/status` | 返回模式、已配置项与缺失项，不返回密钥值 |
| 查询/充值余额 | `GET /api/compute/account` / `POST /api/compute/account/dev-grant` | 查询模拟 CNY 余额、冻结金额；开发环境模拟充值 |
| 算力询价 | `POST /api/compute/quote` | 根据任务规格、Provider、显卡和最长运行时间返回推荐运行环境、预估费用、可替代 SKU |
| 创建/停止算力会话 | `POST /api/compute/sessions` / `POST /api/compute/sessions/{id}/stop` | 默认处理模拟会话；双开关开启时 AutoDL create 可发真实请求，但 stop 尚未调用 AutoDL |

`POST /api/pipelines/jobs` 会根据 provider 写入任务模式：

- `local_docker` / `ssh_gpu`：`mode=local`
- `huawei_modelarts` / `aliyun_pai`：`mode=cloud`

## 算力市场与受控 AutoDL 创建

算力市场位于 `backend/app/services/compute_market.py` 和 `backend/app/routers/compute.py`。SKU、价格、库存、余额和计费仍是产品流程模拟；Provider adapter 负责 readiness、请求预览和受控的 AutoDL create。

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

- 默认 `WAVE_COMPUTE_PROVIDER_MODE=simulation`：`provider_payload.mode=simulation`，不发送真实请求。
- `WAVE_COMPUTE_PROVIDER_MODE=live`：生成 readiness 和脱敏请求预览。
- AutoDL 还需显式设置 `AUTODL_ENABLE_REAL_CREATE=true` 才会调用 create。创建成功后会话为 `starting`，当前没有自动轮询和生命周期同步。
- 首次联调可设置 `AUTODL_SMOKE_TRAINING=true`。启动命令会安装 Ultralytics，用官方 COCO8 和 `yolo11n.pt` 跑真实 GPU 训练，日志位于 `/root/autodl-tmp/trainstudio-smoke.log`，产物位于 `/root/autodl-tmp/wave-runs/trainstudio-smoke/`。
- 华为云与阿里云没有真实 create adapter。
- Provider 密钥只允许放在服务端环境变量或密钥管理系统，不能由前端或聊天输入。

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

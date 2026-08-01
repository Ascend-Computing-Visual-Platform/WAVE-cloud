# TrainStudio 低代码训练配置

## 定位

TrainStudio 是项目内的训练配置控制面。用户入口已经挂载：

```text
/projects/:projectSlug/train
```

`ProjectTrainPage` 负责注入当前项目、数据集和版本上下文，主模块位于 `frontend/src/pages/TrainStudio/`。

TrainStudio 当前能够完成：

- 保存和恢复命名训练配置。
- 构建统一 `TaskSpec`。
- 校验本地 YOLO 数据集结构。
- 生成 Pipeline Preview 和 Provider dry-run。
- 创建 `TrainingJob(status=queued)`。
- 查询模拟算力 SKU、报价、余额和会话。
- 在严格开关保护下提交 AutoDL create 请求。

它当前不能保证：

- 自动启动本地训练进程。
- 自动轮询云实例或训练作业。
- 真实停止/释放云资源。
- 自动采集日志和回写 checkpoint/artifact。
- 执行蒸馏、剪枝、量化或 Ascend OM/TensorRT 导出闭环。

项目级状态见 [project-progress.md](project-progress.md)，真实云接入见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 关键代码

| 路径 | 用途 |
|---|---|
| `frontend/src/pages/Projects/train/ProjectTrainPage.tsx` | 项目入口与上下文绑定 |
| `frontend/src/pages/TrainStudio/index.tsx` | 主页面 |
| `frontend/src/pages/TrainStudio/trainStudioState.ts` | 默认值、表单状态和 TaskSpec 转换 |
| `frontend/src/api/trainStudio.ts` | TrainStudio API |
| `backend/app/routers/task_specs.py` | 模板和规格校验 |
| `backend/app/routers/pipelines.py` | Preview、dry-run 和 Job 创建 |
| `backend/app/routers/compute.py` | 算力市场和 ComputeSession |
| `backend/app/services/compute_market.py` | 模拟 SKU、报价和运行环境估算 |
| `backend/app/services/compute_providers/` | Provider 预检和 AutoDL client |
| `tools/wave_train.py` | 本地真实 YOLO runner |

## 默认配置

`defaultTrainStudioForm()` 当前默认：

| 字段 | 默认值 |
|---|---|
| 任务 | `detect` |
| 数据集格式 | `yolo` |
| 本地路径 | `E:\test_drone_data` |
| 模型 | `yolo26` |
| epochs | `50` |
| batch | `auto` |
| imgsz | `640` |
| optimizer | `adamw` |
| lr | `0.001` |
| Provider | `local_docker` |
| 算力市场平台 | `autodl` |
| GPU | `RTX 4090` |
| 最长运行 | `2` 小时 |
| 导出 | `onnx`, `ascend_om` |
| 量化配置 | 默认勾选 `int8_ptq` + `ascend`，但 runner 尚不执行真实量化 |

默认值只用于表单初始化，不代表相关能力已完成验证。

## 页面动作

| 动作 | 后端接口 | 结果 |
|---|---|---|
| 保存/载入配置 | `localStorage` | 按浏览器保存命名配置 |
| 读取任务模板 | `GET /api/task-templates` | 分类、检测、跟踪、分割模板 |
| 校验 TaskSpec | `POST /api/task-specs/validate` | 返回规范化配置和 warnings |
| 校验 YOLO | `POST /api/task-specs/validate-yolo` | 读取目录、`data.yaml` 和文件统计 |
| 生成 Pipeline | `POST /api/pipelines/preview` | 生成步骤预览 |
| 生成 dry-run | `POST /api/pipelines/dry-run` | 生成命令或 payload，不执行 |
| 创建训练任务 | `POST /api/pipelines/jobs` | 创建 queued `TrainingJob` 并保存配置快照 |
| 查询 SKU | `GET /api/compute/skus` | 模拟目录和库存 |
| Provider 状态 | `GET /api/compute/providers/status` | readiness/missing，不返回密钥 |
| 查询本地模拟账户 | `GET /api/compute/account`, `POST /api/compute/account/dev-grant` | 仅用于非云 Provider 流程 |
| 查询 AutoDL 钱包 | `GET /api/compute/autodl/wallet` | 服务端调用 AutoDL 官方钱包接口 |
| 查询华为云余额 | `GET /api/compute/huawei/wallet` | 服务端调用 Huawei BSS，前端不接触 AK/SK |
| 报价 | `POST /api/compute/quote` | 资源建议、费用和替代 SKU |
| 创建会话 | `POST /api/compute/sessions` | 默认模拟；可选受控 AutoDL create |
| 查询会话 | `GET /api/compute/sessions/{id}` | 读取数据库快照，不主动轮询 Provider |
| 停止会话 | `POST /api/compute/sessions/{id}/stop` | 只结算模拟 `running` 会话 |

## TaskSpec 与任务快照

`POST /api/pipelines/jobs` 会把以下内容写入 `training_jobs.config_json`：

- `source="train_studio"`
- `task_spec`
- `pipeline_preview`
- `dry_run`
- `warnings`

任务模式按执行 Provider 写入：

- `local_docker`、`ssh_gpu` -> `mode=local`
- `huawei_modelarts`、`aliyun_pai` -> `mode=cloud`

创建 `TrainingJob` 只表示控制面已记录任务，不代表训练已经启动。

## YOLO 数据集校验

支持常见结构：

```text
dataset/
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
dataset/
  data.yaml
  train/
    images/
    labels/
  val/
    images/
    labels/
```

校验接口只检查目录结构、配置和文件统计，不运行训练。

## dry-run 边界

| Provider | dry-run 结果 | 是否执行 |
|---|---|---|
| `local_docker` | 本地 PowerShell / Docker 命令 | 否 |
| `ssh_gpu` | `scp` / `ssh` 模板和所需 profile | 否 |
| `huawei_modelarts` | 脱敏 ModelArts payload | 否 |
| `aliyun_pai` | 脱敏 PAI-DLC payload | 否 |

真实远程执行必须由后续 Agent、worker 或 Provider adapter 完成。

## 本地 GPU runner

入口：

- `tools/wave_train.py`
- `scripts/run-local-gpu-train.ps1`
- `scripts/run-local-gpu-train-conda.ps1`
- `docker/trainer.Dockerfile`

当前 runner 主要支持 YOLO `detect`。可接收模型、数据集、epochs、batch、imgsz、optimizer、lr、export 等参数。

行为边界：

- `onnx` / `torchscript`：训练后 best-effort 导出。
- `tensorrt` / `ascend_om`：需要目标工具链，当前可记录 skipped。
- 蒸馏、剪枝、量化：参数会进入 summary，但当前 runner 不执行真实压缩训练。
- 输出目录：`artifacts/train-runs/<run-name>/`。
- 训练结束写入 `train_summary.json`。

Conda 示例：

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
  -Export onnx
```

Docker 示例：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/run-local-gpu-train.ps1 `
  -DatasetPath "E:\test_drone_data" `
  -Model yolo11n.yaml `
  -Epochs 1 `
  -ImgSz 320 `
  -Batch 4 `
  -Export onnx
```

## 算力市场边界

算力目录支持：

- 平台：AutoDL、华为云、阿里云。
- 跨 Provider 芯片键：RTX 3080、3090、4080、4090、4090D、5090、5090D、H800、RTX PRO 6000。
- AutoDL 当前开放：RTX 3090-48G、RTX 4080(S)-32G、RTX 4090-48G、RTX 5090-32G、H800-80G、RTX PRO 6000-96G、RTX 4090D。
- AutoDL 当前不开放：RTX 3080、RTX 5090D。前端会标记“不可用”并禁选，因为 AutoDL Pro API 没有公开对应规格 ID；其他 Provider 仍按各自目录判断。
- AutoDL 标签保留显存信息，内部仍使用稳定芯片键，并按当前芯片读取对应 `AUTODL_GPU_SPEC_UUID_*`。
- Provider readiness 会携带当前选择的 GPU 芯片查询；选择 3090-48G 时检查 `AUTODL_GPU_SPEC_UUID_RTX_3090`，不再显示默认 4090 的缺失项。
- 页面同时显示 `AUTODL_ENABLE_REAL_CREATE`；live 模式下该值为 `false` 时禁用创建按钮，避免把本地模拟会话误认为 AutoDL 实例。点击创建时会始终按当前平台和芯片重新报价，不复用切换芯片前的旧报价。
- 模拟余额：首次查询创建 100 CNY。
- 模拟计费：创建会话冻结预算，停止模拟会话后结算。

价格、库存和运行环境均是产品流程 mock，不代表 Provider 实时报价或可用实例。

## AutoDL 受控创建

只有同时满足以下条件才会发送真实 create：

```env
WAVE_COMPUTE_PROVIDER_MODE=live
AUTODL_ENABLE_REAL_CREATE=true
```

并且 `AUTODL_TOKEN`、镜像 UUID、GPU 规格 UUID 等配置完整。仅创建实例时，会话状态为 `starting`。

启用 `AUTODL_PROJECT_TRAINING_ENABLED=true` 后，页面会每 3 秒轮询 ComputeSession，并展示 `queued`、`waiting_for_instance`、`uploading_dataset`、`training`、`completed`/`failed` 阶段，以及训练日志尾部和已下载产物。后端会在扣费创建前拒绝无效数据集；训练结束默认自动关机，但必须人工确认并释放实例。

首次真实 GPU 联调和密钥配置见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 验收建议

分别验证，不要合并为一个“训练成功”结论：

1. 项目训练路由可访问。
2. TaskSpec 和 Pipeline Preview 正确。
3. queued TrainingJob 已创建。
4. 本地 runner 可人工完成真实训练。
5. Training Agent 能 claim 并回传真实进程日志。
6. 云 Provider 能创建、轮询、停止、释放并回写 artifact。
7. 压缩和目标格式导出在真实工具链中完成。

当前已覆盖 1–4 的主要控制面与人工路径，5–7 尚需继续闭环。

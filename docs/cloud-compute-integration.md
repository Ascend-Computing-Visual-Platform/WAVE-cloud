# 云算力真实接入

## 文档范围

本文维护 AutoDL、华为云 ModelArts 和阿里云 PAI 的真实 Provider 接入状态、服务端配置和验收标准。TrainStudio 用户操作见 [train-studio.md](train-studio.md)，华为 OBS/STS 专项见 [backend-b-cloud.md](backend-b-cloud.md)。

所有云账号密钥只能保存在后端环境变量或密钥管理系统中，不能进入浏览器、TaskSpec、聊天消息、数据库 payload 或日志。

## 当前状态

| 能力 | 状态 | 当前边界 |
|---|---|---|
| 算力 SKU、库存和价格 | 部分实现 | 当前仍为本地参考目录；AutoDL 最终库存和费用以 create 响应及账单为准 |
| AutoDL 真实钱包余额 | 已实现 | 通过官方 wallet/balance API 查询现金、代金券和累计消费 |
| 华为云真实账户余额 | 已实现 | 通过 BSS balance API 查询现金、代金券、保证金、信用额度和欠款 |
| 阿里云余额 | 未接入 | 页面不得把本地模拟余额展示为阿里云真实余额 |
| Provider readiness | 已实现 | 返回 ready/missing，不返回密钥值 |
| 脱敏 payload 预览 | 已实现 | `live` 模式生成预览，不等于调用云 API |
| AutoDL create | 已实现 | live、真实创建和配置完整时从 HTTP 请求线程调用 create |
| AutoDL list/status/snapshot | 已实现 | 通过受保护后端路由查询，snapshot 会递归脱敏 |
| AutoDL power_on/power_off/release | 已实现 | 训练页按会话归属关闭或释放真实实例；power_on 仍需双开关 |
| ModelArts create/status/log/stop | 已实现 | live 模式调用真实托管训练 API，并同步日志和 OBS 产物 |
| PAI-DLC create/status/log/stop | 已实现 | 真实创建需额外打开付费开关；同步事件、Pod 日志和 OSS 产物 |
| AutoDL 项目训练日志与 artifact 回写 | 已实现 | 进程内后台任务回写日志并下载四类训练产物；生产环境仍需持久化队列 |

前端 `/projects/:projectSlug/train` 在 AutoDL live、真实创建、项目训练和所选 GPU
配置全部就绪时，可创建真实实例并启动项目数据集训练；任一条件不满足时真实创建按钮禁用。

## 代码结构

```text
backend/app/services/compute_providers/
  base.py
  autodl.py
  dry_run.py
  live_preflight.py
```

| 文件 | 当前职责 |
|---|---|
| `compute_market.py` | 模拟 SKU、库存、价格和资源估算 |
| `routers/compute.py` | 报价、账户余额、会话和云实例/训练任务生命周期辅助路由 |
| `live_preflight.py` | readiness、missing、脱敏 payload 和 AutoDL create payload |
| `autodl.py` | AutoDL create/list/status/snapshot/power_on/power_off/release/private image HTTP client |
| `huawei_billing.py` | 华为云 BSS 账户余额查询；只在服务端读取 AK/SK 并签名 |
| `dry_run.py` | 本地、SSH、ModelArts、PAI 命令或 payload 预览 |

当前还没有统一 adapter registry 和持久化后台生命周期 worker。AutoDL 项目训练目前使用
FastAPI 进程内后台任务，适合本地验收，不适合多副本生产部署。

## 统一生命周期目标

```python
class ComputeProviderAdapter(Protocol):
    def quote(self, task_spec, sku): ...
    def start(self, job, session, task_spec): ...
    def status(self, session): ...
    def logs(self, session): ...
    def stop(self, session): ...
    def release(self, session): ...
    def artifacts(self, session): ...
```

Provider 返回的实例 ID、训练 job ID、控制台入口和状态快照可写入 `compute_sessions.provider_payload_json`。密钥不得持久化。

## 模式与安全开关

### 默认模拟模式

```env
WAVE_COMPUTE_PROVIDER_MODE=simulation
AUTODL_ENABLE_REAL_CREATE=false
AUTODL_SMOKE_TRAINING=false
AUTODL_PROJECT_TRAINING_ENABLED=false
```

该模式不应发送真实云资源请求。

### live preflight

```env
WAVE_COMPUTE_PROVIDER_MODE=live
AUTODL_ENABLE_REAL_CREATE=false
```

该模式只生成 readiness、missing 和脱敏 payload。

### AutoDL 真实 create

```env
WAVE_COMPUTE_PROVIDER_MODE=live
AUTODL_ENABLE_REAL_CREATE=true
```

此时 `/api/compute/sessions` 可能调用 AutoDL create。创建调用目前发生在 HTTP 请求线程中，不是异步队列；网络延迟或失败会直接影响请求。

### 网页项目数据集真实训练

真实创建之外，再显式设置：

```env
AUTODL_PROJECT_TRAINING_ENABLED=true
AUTODL_AUTO_POWER_OFF_AFTER_TRAINING=true
AUTODL_SSH_WAIT_SECONDS=300
AUTODL_LIFECYCLE_WAIT_SECONDS=300
AUTODL_TRAINING_TIMEOUT_SECONDS=1800
AUTODL_MAX_DATASET_IMAGES=100
AUTODL_MAX_DATASET_BYTES=268435456
```

完整顺序：

1. `/api/compute/sessions` 在任何付费 create 之前读取当前用户的 Dataset，要求 YOLO 目标检测且至少 2 张已完成矩形框标注的图片。
2. 后端把项目图片和 AnnotationTask 转成 YOLO `images/`、`labels/`、`data.yaml` 压缩包；没有验证集时固定留出 1 张作为验证集。
3. AutoDL 返回实例 ID 后，ComputeSession 为 `starting`，后台任务轮询 Pro API status/snapshot。
4. snapshot 返回连接信息后仍会重试 SSH 端口最多 `AUTODL_SSH_WAIT_SECONDS`，避免实例显示 running 但 SSH 尚未监听时误判失败。
5. SSH 可用后，通过 SFTP 上传压缩包；后端自动探测 Miniconda、Conda 环境或系统 `python3` 的绝对路径，通过清华 PyPI 镜像限时安装固定版本 Ultralytics，将 `data.yaml` 的数据根目录改为会话绝对路径，并从 `yolo11n.yaml` 随机初始化，避免等待 GitHub 预训练权重。
6. 页面每 3 秒读取 ComputeSession，显示阶段、说明和最终日志尾部。
7. `best.pt`、`last.pt`、`results.csv`、`args.yaml` 下载到 `DATA_DIR/artifacts/autodl/<session_id>/`，路径写入 `provider_payload.training.artifacts`。
8. 独立看门线程从后台任务开始即计时，到 `AUTODL_TRAINING_TIMEOUT_SECONDS` 会直接调用 AutoDL power_off，不依赖 SSH 命令自行退出。
9. 训练成功或失败后默认调用 power_off。训练页提供独立的“关闭真实实例”和“释放真实实例”按钮；释放前必须确认云端已关机，并进行不可恢复操作确认。

此实现使用 FastAPI 进程内后台任务，适合当前本地联调。训练过程中不要关闭或 `--reload` 重启后端；生产环境应迁移到持久化任务队列。

### 2026-07-17 真实验收记录

使用 AutoDL RTX 4090-48G Pro 实例完成 1-epoch YOLO11n 目标检测训练：

- 输入：8 张 320x320 合成图片、8 个 `square` 检测框，6 张训练、2 张验证。
- 运行环境：Python 3.8.10、PyTorch 2.0.0+cu118、CUDA RTX 4090 48GB。
- 状态链：`queued -> waiting_for_instance -> waiting_for_ssh -> uploading_dataset -> training -> completed`。
- 训练日志包含 `Starting training for 1 epochs`、`1/1` 和 `wave_training_complete=true`。
- 后端成功下载 `best.pt`、`last.pt`、`results.csv`、`args.yaml`；两个权重文件均约 5.4MB。
- 实例训练后自动关机，人工 release 返回 `Success`，再次查询 AutoDL Pro 实例列表为 0。

该验收只证明真实算力、数据、训练、日志、产物和资源回收链路可用；合成小数据集的 mAP 为 0，不用于证明模型精度。

### 导入一个小型 YOLO 数据集

推荐准备 6 至 20 张图片，目录内容如下：

```text
tiny-drone/
  classes.txt
  image01.jpg
  image01.txt
  image02.jpg
  image02.txt
```

`classes.txt` 每行一个类别，例如 `drone`。每个同名 `.txt` 使用标准 YOLO 检测格式：

```text
0 0.50 0.50 0.25 0.20
```

五列依次为类别编号、框中心 x/y、框宽/高，后四项都归一化到 0 至 1。进入项目“上传”页面后，同时选择图片、同名 `.txt` 和 `classes.txt`；上传完成后到“数据”或“标注”页面确认至少 2 张图片显示标注框，再进入“训练”页面。

测试配置建议：任务选“目标检测”、模型选 YOLO11、epochs=2、batch=4、imgsz=320、AutoDL RTX 4090-48G、最长 1 小时。点击创建算力会话前确认页面真实接入状态为 live、真实创建开关为 true，且项目数据集 ID 已自动填入 TaskSpec。

## AutoDL

### 服务端配置

```env
AUTODL_API_BASE=https://api.autodl.com
AUTODL_TOKEN=
AUTODL_DEFAULT_DATA_CENTERS=
AUTODL_IMAGE_UUID=
AUTODL_GPU_SPEC_UUID_RTX_3080=
AUTODL_GPU_SPEC_UUID_RTX_3090=v-48g-350w
AUTODL_GPU_SPEC_UUID_RTX_4080=v-32g-p
AUTODL_GPU_SPEC_UUID_RTX_4090=v-48g
AUTODL_GPU_SPEC_UUID_RTX_5090=5090-p
AUTODL_GPU_SPEC_UUID_RTX_5090D=
AUTODL_GPU_SPEC_UUID_H800=h800
AUTODL_GPU_SPEC_UUID_RTX_PRO_6000=pro6000-p
AUTODL_GPU_SPEC_UUID_RTX_4090D=4090D
```

TrainStudio 可以为单次任务传入镜像 ID；未传时使用 `AUTODL_IMAGE_UUID`。
真实 create 会按所选 SKU 的 GPU 型号读取对应 `AUTODL_GPU_SPEC_UUID_*`，不会要求配置其他 GPU 的规格 UUID。规格 ID 是 AutoDL 公开目录标识，不是密钥，因此项目为当前公开规格提供默认值；环境变量仍可覆盖这些值。

### 真实余额与充值

后端 `GET /api/compute/autodl/wallet` 使用服务端 `AUTODL_TOKEN` 调用 AutoDL 官方
`POST /api/v1/dev/wallet/balance`。官方响应金额单位为千分之一元，WAVE 返回现金余额、
代金券余额、可用余额和累计消费；负现金余额也会原样保留，避免把欠款显示成零余额。
创建会话接口会在数据集准备和付费 create 之前重新读取真实钱包；余额不足时返回 409，
即使绕过前端也不会提交 AutoDL 创建请求。
Token 不进入浏览器、响应、数据库或日志。

AutoDL 开发者 API 没有充值接口，因此训练页的“打开账号充值页面”只打开 AutoDL
官方账户页面，充值、支付与实名认证仍由账号所有者在 AutoDL 完成。WAVE 的
`/compute/account/dev-grant` 只保留给非 AutoDL 模拟流程；真实 AutoDL 会话不会
检查、冻结或扣减本地模拟账户。

训练页仅在以下条件同时满足时启用“创建真实算力会话”：

1. `WAVE_COMPUTE_PROVIDER_MODE=live`。
2. `AUTODL_ENABLE_REAL_CREATE=true`。
3. `AUTODL_PROJECT_TRAINING_ENABLED=true`。
4. Token、镜像和所选 GPU 规格配置完整。

点击按钮后页面会显示所选 GPU、本地费用估算和最长使用时长，并要求用户再次确认。
规格库存与小时单价仍是本地参考值，真实库存和实际费用以 AutoDL create 响应及账单为准。

### AutoDL Pro GPU 规格矩阵

| 前端显示 | 内部芯片键 | AutoDL 规格 ID | 当前可选 |
|---|---|---|---|
| RTX 3090-48G | `RTX 3090` | `v-48g-350w` | 是 |
| RTX 4080(S)-32G | `RTX 4080` | `v-32g-p` | 是 |
| RTX 4090-48G | `RTX 4090` | `v-48g` | 是 |
| RTX 5090-32G | `RTX 5090` | `5090-p` | 是 |
| H800-80G | `H800` | `h800` | 是 |
| RTX PRO 6000-96G | `RTX PRO 6000` | `pro6000-p` | 是 |
| RTX 4090D | `RTX 4090D` | `4090D` | 是 |
| RTX 3080 | `RTX 3080` | 未公开 | 否 |
| RTX 5090D | `RTX 5090D` | 未公开 | 否 |

该矩阵以 AutoDL Pro API 文档的公开规格表为准。RTX 3080 和 RTX 5090D 仍保留为跨 Provider 的内部芯片选项，但 AutoDL 下库存固定为 0，前端显示“不可用”，不会提交无效的真实创建请求。模拟价格和库存不代表 AutoDL 实时报价或实时库存。

### 当前调用链

1. 页面读取 AutoDL 真实钱包余额并检查 Provider readiness。
2. 用户确认真实费用风险后创建 ComputeSession。
3. 后端读取本地参考 SKU 和 TaskSpec，并在付费 create 前校验项目 YOLO 数据集。
4. `live_preflight.py` 检查 Token、镜像和所选 GPU 规格 UUID。
5. `AutoDLClient.create_instance()` 发送 create，返回实例 ID 后会话写为 `starting`。
6. 进程内后台任务轮询实例与 SSH，上传数据集并执行训练。
7. 日志和阶段写回 ComputeSession，四类产物下载到本地 artifact 目录。
8. 训练结束自动关机；用户也可以在算力会话面板手动关闭实例，再单独确认释放。

### 生命周期辅助路由

以下接口均要求用户 JWT；AutoDL Token 只从后端环境变量读取，不允许前端传入。

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/api/compute/autodl/wallet` | 查询官方真实钱包余额，不返回 Token |
| `GET` | `/api/compute/autodl/instances` | 查询 AutoDL 实例列表 |
| `GET` | `/api/compute/autodl/images/private` | 查询 AutoDL 私有镜像列表 |
| `GET` | `/api/compute/autodl/instances/{instance_uuid}/status` | 查询单个实例状态 |
| `GET` | `/api/compute/autodl/instances/{instance_uuid}/snapshot` | 查询实例 SSH/Jupyter 快照，敏感字段递归脱敏 |
| `POST` | `/api/compute/autodl/instances/{instance_uuid}/power-on` | 开机，需 `WAVE_COMPUTE_PROVIDER_MODE=live` 且 `AUTODL_ENABLE_REAL_CREATE=true` |
| `POST` | `/api/compute/autodl/instances/{instance_uuid}/power-off` | 关机，需 `WAVE_COMPUTE_PROVIDER_MODE=live` |
| `POST` | `/api/compute/autodl/instances/{instance_uuid}/release` | 释放实例，需 `WAVE_COMPUTE_PROVIDER_MODE=live` |
| `POST` | `/api/compute/sessions/{session_id}/power-off` | 按当前用户会话关闭真实实例，等待云端进入 `shutdown` 后返回 `stopped` |
| `POST` | `/api/compute/sessions/{session_id}/release` | 按当前用户会话释放已关机实例，成功后返回 `released`，重复调用幂等 |

训练页使用后两条会话级接口，不接受浏览器传入任意实例 UUID。后端先检查 ComputeSession
归属、AutoDL Provider 和 `pro-*` 实例 ID，再调用服务端 Token。关闭操作保留实例磁盘数据；
释放操作永久删除实例数据并停止后续计费，运行中或关机中的实例不能直接释放。

`AUTODL_LIFECYCLE_WAIT_SECONDS` 控制手动关机最多等待云端 `shutdown` 的秒数。用户发起
关闭或释放后，会话进入 `stopping` 或 `releasing`；训练后台任务不会再把这些状态覆盖为
`running`、`completed` 或 `failed`。

已封装的 AutoDL client 能力：

- wallet balance
- create
- list
- status
- snapshot
- power_on
- power_off
- release
- private image list

AutoDL 项目数据集训练已具备进程内自动轮询、日志写回和 artifact 下载。该实现不是
持久化 worker：训练期间重启后端会中断调度，生产部署仍需迁移到独立任务队列。

### 首次 GPU 烟雾训练

首次联调可临时启用：

```env
AUTODL_SMOKE_TRAINING=true
```

当前启动命令使用 Ultralytics 官方 COCO8 和小模型验证真实 GPU 训练。验收至少检查：

1. create 返回真实实例 ID。
2. AutoDL 控制台显示实例状态。
3. 日志中出现 CUDA 设备和训练过程。
4. `/root/autodl-tmp/wave-runs/trainstudio-smoke/weights/best.pt` 存在。
5. 通过 AutoDL 控制台或 `/api/compute/autodl/instances/{instance_uuid}/power-off`、`/release` 关机并释放实例，避免持续计费。

烟雾训练完成后立即关闭 `AUTODL_SMOKE_TRAINING` 和 `AUTODL_ENABLE_REAL_CREATE`。

## 华为云 ModelArts

### 当前 Settings

```env
MODELARTS_PROJECT_ID=
MODELARTS_ENDPOINT=
HUAWEI_MODELARTS_WORKSPACE_ID=
HUAWEI_MODELARTS_POOL_ID=
HUAWEI_OBS_DATA_BUCKET=
HUAWEI_OBS_ARTIFACT_BUCKET=
HUAWEI_SWR_IMAGE=
```

OBS 通用访问凭据使用：

```env
HW_AK=
HW_SK=
OBS_URL=
```

不要使用文档外的 `HUAWEI_AK`、`HUAWEI_SK` 或 `HUAWEI_PROJECT_ID` 名称；它们不是当前 `Settings` 字段。

### 当前边界

- readiness 和 payload 预览存在。
- 没有 `huawei_modelarts.py` live adapter。
- 没有创建、查询、停止 ModelArts 作业的路由。
- 数据集导出到 OBS、SWR 镜像、日志和 artifact 回写未闭环。

### 目标流程

1. 导出项目数据为 YOLO/COCO。
2. 上传训练数据到 OBS。
3. 生成镜像、启动命令、OBS 输入输出和资源池配置。
4. 后台 worker 创建 ModelArts 作业。
5. 周期同步状态、日志和费用。
6. 将 checkpoint、ONNX、OM 等 artifact 关联回 TrainingJob/项目版本。

## 阿里云 PAI-DLC

### 当前 Settings

```env
ALIYUN_REGION=cn-hangzhou
ALIYUN_ACCESS_KEY_ID=
ALIYUN_ACCESS_KEY_SECRET=
ALIYUN_ENABLE_REAL_CREATE=false
ALIYUN_PROJECT_TRAINING_ENABLED=false
ALIYUN_PAI_WORKSPACE_ID=
ALIYUN_PAI_RESOURCE_ID=
ALIYUN_PAI_ECS_SPEC=
ALIYUN_PAI_ECS_SPEC_MAP=
ALIYUN_OSS_DATA_URI=
ALIYUN_OSS_ARTIFACT_URI=
ALIYUN_ACR_IMAGE=
```

当前已实现真实 `CreateJob`、`GetJob`、`GetJobEvents`、`GetPodLogs` 和 `StopJob`，
远端作业 ID 保存在 `ComputeSession.instance_id`。训练页刷新会同步状态、事件、Pod 日志和
OSS 产物；关闭按钮停止 PAI 作业，释放按钮在作业终止后释放 WAVE 会话记录。

## 仍需实现的公共能力

1. Provider adapter registry。
2. 后台任务队列，避免在 HTTP 请求线程等待云 API。
3. 状态轮询和幂等同步。
4. 将 AutoDL 已有的会话级 stop/release 状态机扩展到 ModelArts 和 PAI。
5. 云端日志流和摘要。
6. 数据集准备、上传和权限控制。
7. checkpoint/artifact 上传、索引和下载。
8. 实际费用同步与模拟账本隔离。
9. 超时、重试、取消和失败补偿。
10. Provider 级审计与密钥轮换。

## 最小真实闭环验收

只有同时满足以下条件，才能把某个 Provider 标记为“真实训练已闭环”：

1. 从项目和数据集生成可训练输入。
2. 后端创建真实实例或训练作业。
3. 前端显示真实 Provider ID 和状态。
4. 后台自动同步日志和失败原因。
5. 可以从 WAVE 发起停止/释放。
6. 训练结束自动回写 checkpoint 和导出产物。
7. 账单或实际费用可以追踪。
8. 异常中断后不会遗留无法发现的计费资源。

当前 AutoDL 已具备受控 create、项目训练、日志与 artifact 回写，以及第 5 项的会话级关闭和释放；实际账单同步与持久化后台队列仍未闭环。ModelArts 与 PAI 尚未达到第 2 项。

## Frontend-Backend Sync / Truth Debt

前端界面在“算力市场”、“TrainStudio”、“Workflows”、“部署面板”和“监控”五个模块上均已暴露功能完整的 UI，但后端多数云能力仍在模拟状态。本节梳理前端已承诺的能力与后端真实能力的差距，以及由此产生的四种代价和对应的缓解策略。

### 前端已兑现、后端未兑现的清单

| 前端模块 | 前端看起来... | 后端实际状态 |
|---|---|---|
| TrainStudio | 完整任务向导：校验、预览、干跑、提交 | `POST /pipelines/jobs` 仅写入 queued 行；banner 警告写明“尚未调用 ModelArts API” |
| 算力市场 | SKU 选择器、报价、余额、充值、会话管理 | AutoDL 已接入真实钱包、创建和会话级关闭/释放；SKU 实时库存、实际账单及其他 Provider 仍未闭环 |
| Workflows 画布 | 完整节点编辑器、运行历史和状态 | 29 个 step handler 均为 stub，返回虚构数据（`image_{i}.jpg`、`count: 100`）；运行“成功”但无实际产出 |
| 部署面板（批量/专有/边缘） | 部署配置和合约展示 | `deploy.py` 云端点返回假合同字典，无真实部署 |
| 任务监控 | 指标/日志 UI | 日志上报端点存在，但仅本地 agent 写入；云作业在 Phase 3 poller 就位前无数据 |

### 四种具体风险

1. **契约漂移（最贵的一种）。** 前端类型（`ComputeSku`、`taskSpec.ts`、job 状态联合）基于虚构数据冻结。真实接入后：风味 ID 从 `autodl-rtx-3080` 变成实例型规格 ID、真实价格不匹配假账单模型、提交耗时从毫秒变成数十秒、出现前端从未见过的新失败模式（配额耗尽、凭证过期、Ascend 镜像缺失）。每处不匹配都是返工。
2. **异步真实现实冲击。** 真实云作业会在 Pending 停留数分钟。当前已有 `/jobs/{id}/refresh` 和 AutoDL ComputeSession 轮询，但生产环境仍需持久化 worker 承接重启恢复。
3. **错误路径盲区。** UI 主要渲染成功路径 + warnings banner。真实接入后会输出前端从未见过的中文 ProviderError。未测试的错误渲染 = 演示中白屏。
4. **期望债务。** 队友或评委看到“完整”UI 会认为平台已全功能运转。在演示前一刻发现 29 个 workflow handler 都是假的，远比现在知道代价大。

### 项目已有的诚实机制

代码库已内置两道诚实防线：
- **warnings 数组**：TrainStudio banner 中渲染，可动态注入“暂未接通”提示。
- **`integration_status()`**：返回 readiness/missing 等非密钥状态标志。

ModelArts 接入计划有意**扩展现有数据结构，而非改变**：job 字典增加 `remote_job_id`/`accelerator`；真实风味映射进现有 `ComputeSku` 形状，从而避免前端大范围改动。

### 建议的执行顺序

1. **按可见度回填真实能力** — Phase 2（真实提交）→ Phase 3（状态轮询）→ Phase 4（真实风味），正好覆盖 UI 最明显说谎的三个位置。这些完成后才做其他优化。
2. **现在冻结契约。** 把 plan 中的 payload/status 映射视作 API 契约；前端据此增加 `remote_job_id`、`accelerator` 和 polling/loading 状态——前后端并行，不等。
3. **对模拟做标记，而非急于消灭。** 账单已标“模拟”，保留即可。对 workflows：要么在 UI 中对 stub 节点打“演示”标签（低成本、诚实），要么只实现演示脚本实际用到的 3–5 个 handler（`dataset_import`、`object_detection`、`model_export` 等），不要试图让全部 29 个都真实。
4. **在此债务清偿前冻结新前端模块。** 每个基于 mock 的新页面都会增加利息。

## 2026-07-18 multi-cloud implementation update

The Train Studio compute market now exposes three provider paths:

- `autodl` uses the existing AutoDL Pro instance lifecycle.
- `huawei_cloud` submits a managed ModelArts training job through the Huawei adapter.
- `aliyun_cloud` submits a managed PAI-DLC PyTorch job through the official Alibaba Cloud SDK (`alibabacloud_pai_dlc20201203`).

The frontend provider selector, quote panel, readiness panel, and compute-session panel are shared by all three providers. In live mode, the backend maps Huawei/Alibaba provider names to `huawei_modelarts` and `aliyun_pai`, submits a remote job, stores its remote ID in `ComputeSession.instance_id`, and polls the remote status when the session is read. The same `power-off` endpoint stops the managed job. The `release` endpoint then marks the WAVE session released after the managed job is stopped; managed training platforms release compute when the job stops or reaches a terminal state, so this is not an AutoDL container deletion call.

### Huawei ModelArts configuration

Set these server-side variables only; do not put them in frontend Vite variables:

```env
WAVE_COMPUTE_PROVIDER_MODE=live
HW_AK=
HW_SK=
MODELARTS_PROJECT_ID=
MODELARTS_ENDPOINT=https://modelarts.<region>.myhuaweicloud.com
HUAWEI_MODELARTS_WORKSPACE_ID=
HUAWEI_MODELARTS_POOL_ID=
HUAWEI_OBS_DATA_BUCKET=
HUAWEI_OBS_ARTIFACT_BUCKET=
HUAWEI_SWR_IMAGE=
```

The IAM identity needs ModelArts create/get/stop permissions and access to the OBS buckets and SWR image. The GPU SKU in WAVE is a catalog choice; the final `spec_id` must be mapped to a ModelArts resource flavor actually available in the account.

### Alibaba Cloud PAI-DLC configuration

```env
WAVE_COMPUTE_PROVIDER_MODE=live
ALIYUN_ENABLE_REAL_CREATE=false
ALIYUN_REGION=cn-hangzhou
ALIYUN_ACCESS_KEY_ID=
ALIYUN_ACCESS_KEY_SECRET=
ALIYUN_PAI_ENDPOINT=
ALIYUN_PAI_WORKSPACE_ID=
ALIYUN_PAI_RESOURCE_ID=
ALIYUN_PAI_ECS_SPEC=
ALIYUN_PAI_ECS_SPEC_MAP={"RTX 4090":"<account-ecs-spec>"}
ALIYUN_OSS_ENDPOINT=https://oss-cn-hangzhou.aliyuncs.com
ALIYUN_OSS_DATA_URI=oss://<bucket>/<dataset-prefix>/
ALIYUN_OSS_ARTIFACT_URI=oss://<bucket>/<artifact-prefix>/
ALIYUN_ACR_IMAGE=<region>.cr.aliyuncs.com/<namespace>/<image>:<tag>
```

`ALIYUN_PAI_ECS_SPEC` is the fallback specification. For multiple frontend GPU choices,
configure `ALIYUN_PAI_ECS_SPEC_MAP` as JSON from WAVE chip labels to account-owned DLC
specifications. `GET /api/compute/aliyun/ecs-specs` queries `ListEcsSpecs` using server-side
credentials and returns no secret values. `ALIYUN_ENABLE_REAL_CREATE` remains `false` until
the operator confirms the paid run. The RAM identity needs PAI create/get/stop/spec/log/event
permissions, read access to the dataset URI, write/list access to the artifact URI, and image
pull access. PAI-DLC is a managed training job service, not a general-purpose container API.

### Safe verification

1. Keep `WAVE_COMPUTE_PROVIDER_MODE=simulation` while checking the UI and unit tests. No cloud API is called in this mode.
2. Open `http://127.0.0.1:5173/projects/my-first-project-345oeqkz7hyc/train?workspace=1-u1` and select Huawei Cloud or Alibaba Cloud.
3. The readiness line must list the provider and missing configuration keys. A secret value must never appear in the response.
4. In live mode, the create button remains unavailable until that provider is configured. Alibaba Cloud additionally requires `ALIYUN_ENABLE_REAL_CREATE=true`. A successful create response shows the remote ModelArts job ID or PAI-DLC job ID in the compute-session card.
5. Refreshing the session moves through `queued` and `running`, then `succeeded`, `failed`, or `stopped`. Use the close button to stop an active managed job, then the release button to release the WAVE session.
6. Confirm the remote job in the Huawei ModelArts or Alibaba PAI-DLC console. Billing is reported by the cloud provider; WAVE does not display a fake balance or fake recharge for these providers.

For Alibaba Cloud, setting `ALIYUN_PROJECT_TRAINING_ENABLED=true` makes session creation
validate and package the selected WAVE YOLO detection dataset, upload the archive to a
job-specific OSS prefix, and prepend an extraction step to the PAI command. The guarded
dataset limits currently reuse `AUTODL_MAX_DATASET_IMAGES` and
`AUTODL_MAX_DATASET_BYTES`. The training image must contain
`/opt/wave/tools/wave_train.py` and Python's standard `zipfile` module. Huawei ModelArts
still expects data to be available through its configured OBS path. Account-specific
resource specifications, images, storage paths, and permissions are required before a
paid end-to-end run.

Official API references:

- Huawei ModelArts CreateTrainingJob: https://support.huaweicloud.com/intl/en-us/api-modelarts/CreateTrainingJob.html
- Alibaba Cloud PAI-DLC CreateJob: https://help.aliyun.com/en/pai/developer-reference/api-pai-dlc-2020-12-03-createjob
- Alibaba Cloud PAI-DLC GetJob: https://help.aliyun.com/en/pai/developer-reference/api-pai-dlc-2020-12-03-getjob
- Alibaba Cloud PAI-DLC StopJob: https://help.aliyun.com/en/pai/developer-reference/api-pai-dlc-2020-12-03-stopjob

## 2026-07-18 provider configuration hardening

The live Huawei ModelArts adapter now uses the current `CreateTrainingJob` request shape:
`kind`, `metadata`, `algorithm`, and `spec.resource`. The resource must contain the
account-specific `flavor_id` returned by ModelArts. WAVE no longer guesses that an
RTX label is equivalent to a V100/P4/T4/A100 flavor.

Configure one of the following server-side variables:

- `MODELARTS_FLAVOR_ID`: one fixed flavor for a controlled test;
- `MODELARTS_FLAVOR_MAP`: JSON mapping from the WAVE chip label to the account flavor,
  for example `{"RTX 4090":"<flavor_id-from-account>"}`.

To obtain valid Huawei values, call `GET /v2/{project_id}/training-job-flavors?flavor_type=GPU`
or use the ModelArts console. Copy the returned `flavor_id`, not `flavor_name`. If a
private resource pool is used, also configure `HUAWEI_MODELARTS_POOL_ID`. The live
preflight requires IAM credentials, project/endpoint, OBS data and artifact buckets,
SWR image, and a flavor mapping. Missing any item blocks creation before an API request.

Alibaba Cloud uses PAI-DLC through the official SDK. Configure the server only with
secret environment variables and account-owned resource identifiers:
`ALIYUN_ACCESS_KEY_ID`, `ALIYUN_ACCESS_KEY_SECRET`, `ALIYUN_REGION`,
`ALIYUN_PAI_WORKSPACE_ID`, one of `ALIYUN_PAI_ECS_SPEC` or
`ALIYUN_PAI_ECS_SPEC_MAP`, `ALIYUN_OSS_DATA_URI`, `ALIYUN_OSS_ARTIFACT_URI`, and
`ALIYUN_ACR_IMAGE`. `ALIYUN_PAI_RESOURCE_ID` and `ALIYUN_OSS_ENDPOINT` are optional.
The ECS spec should be selected from the account's `ListEcsSpecs` response; the WAVE chip
label is mapped server-side and is not itself an Alibaba resource ID.

In live mode, WAVE creates a managed training job, stores the returned remote job ID,
polls its status, and sends the same stop action from the training page. The release
button releases the WAVE session after the managed provider job is stopped or reaches
a terminal state. PAI events and Pod logs are copied into `provider_payload.training`,
and each submitted job receives isolated OSS data and artifact prefixes. When project
training is enabled, the selected frontend dataset is packaged and uploaded before
`CreateJob`; when disabled, PAI reads the pre-staged `ALIYUN_OSS_DATA_URI` directly.
Simulation mode never calls either provider.

Official references:

- Huawei [CreateTrainingJob](https://support.huaweicloud.com/intl/en-us/api-modelarts/CreateTrainingJob.html)
  and [ShowTrainingJobFlavors](https://support.huaweicloud.com/api-modelarts/ShowTrainingJobFlavors.html)
- Alibaba [PAI-DLC training guide](https://help.aliyun.com/en/pai/create-a-training-task)

## 2026-07-23 Huawei Cloud real billing balance

TrainStudio now shows Huawei Cloud account data from the backend instead of a local
simulation when the Huawei provider is selected in live mode. The backend endpoint is:

```text
GET /api/compute/huawei/wallet
```

It calls the Huawei BSS endpoint
`GET https://bss.myhuaweicloud.com/v2/accounts/customer-accounts/balances` with a
server-side AK/SK signature. The response keeps money in milli-CNY to avoid floating
point rounding. WAVE exposes cash, bonus, deposit, credit limit, debt, and the computed
available amount. Available amount is cash + bonus + deposit - debt; the credit limit is
reported separately and is not silently treated as spendable cash.

The IAM identity needs the least privilege required for the account balance read,
including `billing:balance:view`. `HW_AK` and `HW_SK` stay in the backend environment or
secret manager. They are never sent to Vite, stored in a task, written to the database,
or included in logs. The refresh button only re-queries the backend endpoint.

Huawei recharge is deliberately a browser redirect to the official Huawei Cloud account
portal. WAVE does not implement payment or recharge using AK/SK. A paid session checks
the latest available amount immediately before submission and returns a conflict when
the configured budget is insufficient.

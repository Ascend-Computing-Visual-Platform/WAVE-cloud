# 云算力真实接入

## 文档范围

本文维护 AutoDL、华为云 ModelArts 和阿里云 PAI 的真实 Provider 接入状态、服务端配置和验收标准。TrainStudio 用户操作见 [train-studio.md](train-studio.md)，华为 OBS/STS 专项见 [backend-b-cloud.md](backend-b-cloud.md)。

所有云账号密钥只能保存在后端环境变量或密钥管理系统中，不能进入浏览器、TaskSpec、聊天消息、数据库 payload 或日志。

## 当前状态

| 能力 | 状态 | 当前边界 |
|---|---|---|
| 模拟 SKU、库存、价格和余额 | 已实现 | 仅用于产品流程，不代表 Provider 实时数据 |
| Provider readiness | 已实现 | 返回 ready/missing，不返回密钥值 |
| 脱敏 payload 预览 | 已实现 | `live` 模式生成预览，不等于调用云 API |
| AutoDL create | 部分实现 | 双开关且配置完整时从 HTTP 请求线程调用 create |
| AutoDL status/snapshot | 未接路由 | client 已封装，尚未进入生命周期同步 |
| AutoDL power_off/release | 未接路由 | `/sessions/{id}/stop` 不调用真实 Provider |
| ModelArts create/status | 未实现 | 只有配置和 payload 预览 |
| PAI-DLC create/status | 未实现 | 只有配置和 payload 预览 |
| 云日志/checkpoint/artifact 回写 | 未实现 | 尚无后台 worker 和统一 artifact 同步 |

前端 `/projects/:projectSlug/train` 已可创建报价、TrainingJob 和 ComputeSession，但这不等于真实训练已启动。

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
| `routers/compute.py` | 报价、模拟账户、会话和受控 AutoDL create |
| `live_preflight.py` | readiness、missing、脱敏 payload 和 AutoDL create payload |
| `autodl.py` | AutoDL create/status/snapshot/power_off/release HTTP client |
| `dry_run.py` | 本地、SSH、ModelArts、PAI 命令或 payload 预览 |

当前还没有统一 adapter registry 和后台生命周期 worker。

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

## AutoDL

### 服务端配置

```env
AUTODL_API_BASE=https://api.autodl.com
AUTODL_TOKEN=
AUTODL_DEFAULT_DATA_CENTERS=beijingDC2,westDC3
AUTODL_IMAGE_UUID=
AUTODL_GPU_SPEC_UUID_RTX_3080=
AUTODL_GPU_SPEC_UUID_RTX_3090=
AUTODL_GPU_SPEC_UUID_RTX_4080=
AUTODL_GPU_SPEC_UUID_RTX_4090=
AUTODL_GPU_SPEC_UUID_RTX_5090=
AUTODL_GPU_SPEC_UUID_RTX_5090D=
```

TrainStudio 可以为单次任务传入镜像 ID；未传时使用 `AUTODL_IMAGE_UUID`。

### 当前调用链

1. 用户创建 ComputeSession。
2. 后端读取模拟 SKU 和 TaskSpec。
3. `live_preflight.py` 检查 Token、镜像和 GPU 规格 UUID。
4. 满足双开关后，`AutoDLClient.create_instance()` 发送 create。
5. 返回实例 ID 后，会话写为 `starting`，`provider_payload.mode=live_create_submitted`。
6. 后续状态、SSH/Jupyter 信息、日志、关机、释放和产物仍需人工或后续 worker 处理。

### client 已封装但未接生命周期的接口

- create
- status
- snapshot
- power_off
- release

不要因为 client 方法存在，就把功能写成已完成。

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
5. 人工关机并释放实例，避免持续计费。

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
ALIYUN_PAI_WORKSPACE_ID=
ALIYUN_PAI_RESOURCE_ID=
ALIYUN_OSS_DATA_URI=
ALIYUN_ACR_IMAGE=
```

当前只有 readiness 和脱敏 PAI-DLC payload 预览，没有真实 `CreateJob`、状态查询或 artifact 同步。

## 仍需实现的公共能力

1. Provider adapter registry。
2. 后台任务队列，避免在 HTTP 请求线程等待云 API。
3. 状态轮询和幂等同步。
4. 真实 stop/release，处理创建中、运行中、失败和已释放状态。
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

当前 AutoDL 只达到第 2 项的受控 create；ModelArts 与 PAI 尚未达到第 2 项。

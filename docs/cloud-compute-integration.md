# 云算力真实接入方案

本文说明 TrainStudio 算力市场从模拟控制面升级到真实云执行层的现状、配置和验收边界。云账号密钥只能保存在后端环境变量或密钥管理系统中。

## 当前状态

- 前端：项目训练页 `/projects/:projectSlug/train` 能保存命名自定义配置，选择 AutoDL / 华为云 / 阿里云模拟 SKU，生成报价并创建算力会话。
- 后端：`backend/app/services/compute_market.py` 提供模拟 SKU、库存、价格和运行环境估算；模拟模式创建 `ComputeSession(status=running)`。
- 就绪检查：`GET /api/compute/providers/status` 会返回 AutoDL / 华为云 / 阿里云真实接入缺失项，不暴露密钥值。
- 提交预览：`WAVE_COMPUTE_PROVIDER_MODE=live` 时，算力会话的 `provider_payload` 会切换为 live preflight，生成真实 API 请求预览和缺失配置清单。
- AutoDL 创建：只有模式为 `live`、`AUTODL_ENABLE_REAL_CREATE=true` 且配置完整时，`POST /api/compute/sessions` 才会调用 AutoDL create；成功后 `provider_payload.mode=live_create_submitted`，会话状态为 `starting`。
- 边界：AutoDL 仅接通创建请求，尚未把 status/snapshot/power_off/release 接入会话生命周期；训练状态、日志和 checkpoint 也未回写。华为云与阿里云仍只有预检和请求预览。
- 前端入口：`/projects/:projectSlug/train` 已挂载 `ProjectTrainPage`，可从项目侧栏或数据集页面进入。

## Provider 适配器现状

当前目录：

```text
backend/app/services/compute_providers/
  base.py
  autodl.py
  dry_run.py
  live_preflight.py
```

三类 Provider 的状态：

| Provider | 推荐执行方式 | 原因 |
|---|---|---|
| AutoDL | create 已接路由；client 已封装 status/snapshot/power_off/release | 需后台轮询、真实停止/释放、日志与产物同步 |
| 华为云 | readiness + ModelArts payload 预览 | 需 `huawei_modelarts.py` 与真实作业 API |
| 阿里云 | readiness + PAI-DLC payload 预览 | 需 `aliyun_pai.py` 与真实作业 API |

目标统一接口：

```python
class ComputeProviderAdapter(Protocol):
    def quote(self, task_spec: TaskSpec, sku: ComputeSku) -> ProviderQuote: ...
    def start(self, job: TrainingJob, session: ComputeSession, task_spec: TaskSpec) -> ProviderStartResult: ...
    def status(self, session: ComputeSession) -> ProviderStatus: ...
    def stop(self, session: ComputeSession) -> ProviderStopResult: ...
```

`compute_sessions.provider_payload_json` 存 provider 返回的实例 ID / job ID / SSH 或控制台入口；密钥只存在环境变量或云密钥管理，不落库、不返回前端。

## AutoDL 配置

AutoDL 适合作为最快的真实闭环。这里不要按“已有长租服务器 SSH”来设计；正确链路是 WAVE 后端在用户点击训练时调用 AutoDL 容器实例 Pro API 创建按量实例，把训练启动命令作为 `start_command` 传给 AutoDL。实例创建成功后，再用实例详情接口拿到 SSH/Jupyter 等连接信息用于调试或日志兜底。

上线后建议采用平台统一 AutoDL 账号：`AUTODL_TOKEN` 只保存在后端环境变量或密钥管理系统中，普通用户只在 TrainStudio 里选择镜像环境、GPU、训练参数和预算。WAVE 后端负责把这些配置转换为 AutoDL `create` 请求，并把创建成功/失败结果返回给前端。

1. 完成 AutoDL 个人或企业认证。
2. 在 AutoDL 控制台进入账号设置，生成开发者 Token。
3. 准备基础镜像：可以直接用官方公共 PyTorch / Miniconda 镜像；如果要少装依赖，先手工配置一次环境后保存私有镜像。
4. 查 AutoDL 容器实例 Pro API 附录中的 `gpu_spec_uuid` 与公共/私有 `image_uuid`，把 WAVE 支持的显卡映射到真实规格 ID。
5. 后端配置环境变量：

```env
WAVE_COMPUTE_PROVIDER_MODE=live
AUTODL_API_BASE=https://api.autodl.com
AUTODL_ENABLE_REAL_CREATE=false
AUTODL_SMOKE_TRAINING=false
AUTODL_TOKEN=***
AUTODL_DEFAULT_DATA_CENTERS=beijingDC2,westDC3
AUTODL_IMAGE_UUID=base-image-l2t43iu6uk
AUTODL_GPU_SPEC_UUID_RTX_4090=v-48g
AUTODL_GPU_SPEC_UUID_RTX_3090=v-48g-350w
AUTODL_GPU_SPEC_UUID_RTX_5090=5090-p
```

`AutoDLClient` 已封装以下接口，但目前只有 create 从 `/api/compute/sessions` 调用：

- `POST /api/v1/dev/instance/pro/create` 创建实例。
- `GET /api/v1/dev/instance/pro/status` 轮询状态。
- `GET /api/v1/dev/instance/pro/snapshot` 获取实例详情和 SSH/Jupyter 信息。
- `POST /api/v1/dev/instance/pro/power_off` 停机。
- `POST /api/v1/dev/instance/pro/release` 释放实例。

`start_command` 建议执行一个 WAVE agent bootstrap：拉取代码/训练包，下载数据，运行 `tools/wave_train.py`，把日志和 checkpoint 上传回 WAVE 后端或对象存储。

用户侧不需要提供已有服务器的 SSH 密钥，也不需要提供自己的 AutoDL Token。WAVE 只需要后端环境变量中的平台级 `AUTODL_TOKEN`、GPU 规格 UUID 和可选数据中心；镜像 UUID 可以由 TrainStudio 每次任务选择，也可以从服务端默认 `AUTODL_IMAGE_UUID` 兜底。SSH 信息是 AutoDL 创建实例后的结果，不是创建前置条件。

TrainStudio 当前内置的 AutoDL 镜像选项：

- `base-image-l2t43iu6uk`：PyTorch 2.0 / CUDA 11.8 / Ubuntu 20.04
- `base-image-mbr2n4urrc`：Miniconda / CUDA 11.6 / Ubuntu 20.04
- `base-image-u9r24vthlk`：PyTorch 1.10 / CUDA 11.3 / Ubuntu 20.04
- 自定义镜像 UUID：适合后续保存了 WAVE 训练依赖的私有镜像

### 第一次真实 GPU 训练验收

第一次联调不上传本地测试数据集，使用 Ultralytics 官方 COCO8 小数据集验证真实计费实例和 GPU 训练链路：

1. 在后端 `.env` 设置 `WAVE_COMPUTE_PROVIDER_MODE=live`、`AUTODL_ENABLE_REAL_CREATE=true`、`AUTODL_SMOKE_TRAINING=true`，并填写 `AUTODL_TOKEN` 和对应显卡规格 UUID。
2. 重建 API 容器后，进入 `/projects/:projectSlug/train`，选择 `detect`、AutoDL、RTX 4090、PyTorch 2.0 / CUDA 11.8 镜像；epochs 设为 1，batch 设为 4，imgsz 设为 320。
3. 先刷新报价，再创建算力会话。成功响应应包含真实 `pro-...` 实例 ID，状态为 `starting`，且 `provider_payload.mode=live_create_submitted`。
4. 在 AutoDL 控制台确认实例为运行中，通过 JupyterLab 查看 `/root/autodl-tmp/trainstudio-smoke.log`；日志应出现 CUDA GPU 信息和 1 epoch 训练结果。
5. 检查 `/root/autodl-tmp/wave-runs/trainstudio-smoke/weights/best.pt`。保存需要的结果后立即在 AutoDL 控制台关机并释放实例，避免持续计费。

`start_command` 的成功与否不影响 AutoDL 实例保持运行，因此第 4 步必须查看日志和产物，不能只凭实例创建成功判断训练成功。烟雾模式只用于首次真实链路验收；完成后把 `AUTODL_SMOKE_TRAINING` 和 `AUTODL_ENABLE_REAL_CREATE` 改回 `false`。

## 华为云配置

华为云建议按 ModelArts 原生训练链路接入：

1. 创建 IAM 子用户或委托，只授予 OBS、SWR、ModelArts 必要权限。
2. 创建 OBS 桶，例如 `wave-train-datasets`、`wave-train-artifacts`。
3. 构建训练镜像并推送 SWR，镜像内包含 `tools/wave_train.py`、Ultralytics、CANN/ATC 或必要依赖。
4. 在 ModelArts 中确认可用资源池、工作空间、项目 ID、区域。
5. 后端配置环境变量：

```env
WAVE_COMPUTE_PROVIDER_MODE=live
HUAWEI_REGION=cn-north-4
HUAWEI_PROJECT_ID=***
HUAWEI_AK=***
HUAWEI_SK=***
HUAWEI_OBS_DATA_BUCKET=wave-train-datasets
HUAWEI_OBS_ARTIFACT_BUCKET=wave-train-artifacts
HUAWEI_SWR_IMAGE=swr.cn-north-4.myhuaweicloud.com/wave/trainer:latest
HUAWEI_MODELARTS_WORKSPACE_ID=***
HUAWEI_MODELARTS_POOL_ID=***
```

后端流程：

1. 把数据集导出成 YOLO/COCO 结构并上传 OBS。
2. 生成 ModelArts 训练作业 payload：镜像、启动命令、OBS 输入、OBS 输出、资源池、环境变量。
3. 创建训练作业并把返回的 job ID 写入 `compute_sessions.provider_payload_json`。
4. 周期性查询状态和日志，把 checkpoint / ONNX / OM 路径写回 `training_jobs.config_json` 或独立 artifacts 表。

## 阿里云配置

阿里云建议接 PAI-DLC：

```env
WAVE_COMPUTE_PROVIDER_MODE=live
ALIYUN_REGION=cn-hangzhou
ALIYUN_ACCESS_KEY_ID=***
ALIYUN_ACCESS_KEY_SECRET=***
ALIYUN_PAI_WORKSPACE_ID=***
ALIYUN_PAI_RESOURCE_ID=***
ALIYUN_OSS_DATA_URI=oss://bucket/path/
ALIYUN_ACR_IMAGE=registry.cn-hangzhou.aliyuncs.com/wave/trainer:latest
```

PAI-DLC `CreateJob` 需要把 TrainStudio spec 映射为：

- `DisplayName`: WAVE job 名称。
- `JobType`: `PyTorchJob`。
- `JobSpecs`: 镜像地址、启动命令、资源规格、副本数。
- `DataSources`: OSS 数据路径和容器挂载路径。
- `CodeSource`: 可选，代码源或镜像内置代码二选一。
- `JobMaxRunningTimeMinutes`: TrainStudio 的最长小时数换算为分钟。
- `WorkspaceId` / `ResourceId`: 工作空间和资源配额。

## WAVE 需要补的后端能力

1. `compute_providers` adapter registry：按 `provider` 和 `WAVE_COMPUTE_PROVIDER_MODE` 路由 dry-run 或 live adapter。
2. 云密钥配置校验接口：只返回 ready/missing，不返回密钥值。
3. 训练启动 worker：`POST /api/compute/sessions` 不应在请求线程里长时间等待云任务，应该入队后台 worker。
4. 状态同步任务：定时把云端状态、日志、费用、artifact 路径同步到 `ComputeSession` / `TrainingJob`。
5. 数据准备层：把项目标注导出成 YOLO/COCO，上传到 OBS/OSS/AutoDL 实例可读位置。
6. 安全边界：用户只选平台、规格、预算和配置；平台主账号密钥由服务端统一保管。

## 验收标准

最小真实闭环不是“页面能点开机”，而是：

1. 项目完成标注并导出训练数据。
2. TrainStudio 载入或保存自定义配置。
3. 选择 AutoDL / 华为云 / 阿里云任一真实 provider。
4. 后端创建真实云实例或云训练作业。
5. 前端能看到真实 provider job ID、状态、日志摘要。
6. 训练结束后 checkpoint、导出模型和指标回写到 WAVE 项目。

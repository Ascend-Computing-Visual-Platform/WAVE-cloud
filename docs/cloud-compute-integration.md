# 云算力真实接入方案

本文说明如何把 TrainStudio 的算力市场从模拟 SKU / 模拟开机升级为后端真实可用的云算力执行层。当前代码已经具备控制面基础：`TaskSpec`、Pipeline Preview、dry-run、`TrainingJob`、`ComputeSession`、模拟余额和 provider payload。下一步应增加真实 Provider adapter，而不是把云账号密钥放进前端。

## 当前状态

- 前端：项目训练页 `/projects/:projectSlug/train` 能保存命名自定义配置，选择 AutoDL / 华为云 / 阿里云模拟 SKU，生成报价并创建算力会话。
- 后端：`backend/app/services/compute_market.py` 提供模拟 SKU、库存、价格和运行环境估算；`backend/app/routers/compute.py` 创建 `ComputeSession(status=running)`。
- 就绪检查：`GET /api/compute/providers/status` 会返回 AutoDL / 华为云 / 阿里云真实接入缺失项，不暴露密钥值。
- 提交预览：`WAVE_COMPUTE_PROVIDER_MODE=live` 时，算力会话的 `provider_payload` 会切换为 live preflight，生成真实 API 请求预览和缺失配置清单，但不会实际创建云资源。
- 边界：`provider_payload.mode` 仍是 `simulation`。真实云资源创建、训练启动、日志采集、checkpoint 回写还没有接入。

## 后端改造目标

第一阶段建议只做三类 adapter：

| Provider | 推荐执行方式 | 原因 |
|---|---|---|
| AutoDL | 创建容器实例 Pro，开机后用 `start_command` 启动 WAVE 训练 agent | API 明确支持实例创建、状态、开机、关机、释放，适合快速闭环 |
| 华为云 | OBS + SWR + ModelArts 训练作业 | 更符合华为赛道和 Ascend/ModelArts 展示目标 |
| 阿里云 | OSS + ACR + PAI-DLC `CreateJob` | PAI-DLC 原生支持镜像、命令、数据源、资源组和最长运行时长 |

建议新增目录：

```text
backend/app/services/compute_providers/
  base.py
  autodl.py
  huawei_modelarts.py
  aliyun_pai.py
  dry_run.py
```

统一接口：

```python
class ComputeProviderAdapter(Protocol):
    def quote(self, task_spec: TaskSpec, sku: ComputeSku) -> ProviderQuote: ...
    def start(self, job: TrainingJob, session: ComputeSession, task_spec: TaskSpec) -> ProviderStartResult: ...
    def status(self, session: ComputeSession) -> ProviderStatus: ...
    def stop(self, session: ComputeSession) -> ProviderStopResult: ...
```

`compute_sessions.provider_payload_json` 存 provider 返回的实例 ID / job ID / SSH 或控制台入口；密钥只存在环境变量或云密钥管理，不落库、不返回前端。

## AutoDL 配置

AutoDL 适合作为最快的真实闭环：

1. 完成 AutoDL 个人或企业认证。
2. 在 AutoDL 控制台进入账号设置，生成开发者 Token。
3. 准备基础镜像：用官方 PyTorch / Miniconda 镜像，或先手工配置一次环境后保存私有镜像。
4. 查 AutoDL 容器实例 Pro API 附录中的 `gpu_spec_uuid` 与公共/私有 `image_uuid`，把 WAVE 支持的显卡映射到真实规格 ID。
5. 后端配置环境变量：

```env
WAVE_COMPUTE_PROVIDER_MODE=live
AUTODL_API_BASE=https://api.autodl.com
AUTODL_TOKEN=***
AUTODL_DEFAULT_DATA_CENTERS=beijingDC2,westDC3
AUTODL_IMAGE_UUID=base-image-l2t43iu6uk
AUTODL_GPU_SPEC_UUID_RTX_4090=v-48g
AUTODL_GPU_SPEC_UUID_RTX_3090=v-48g-350w
AUTODL_GPU_SPEC_UUID_RTX_5090=5090-p
```

后端 `start()` 应调用：

- `POST /api/v1/dev/instance/pro/create` 创建实例。
- `GET /api/v1/dev/instance/pro/status` 轮询状态。
- `POST /api/v1/dev/instance/pro/power_off` 停机。
- `POST /api/v1/dev/instance/pro/release` 释放实例。

`start_command` 建议执行一个 WAVE agent bootstrap：拉取代码/训练包，下载数据，运行 `tools/wave_train.py`，把日志和 checkpoint 上传回 WAVE 后端或对象存储。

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

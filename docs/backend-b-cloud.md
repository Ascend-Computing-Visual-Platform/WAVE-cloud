# 华为云接入状态

## 文档范围

本文只维护华为云专项能力：OBS、本地存储回退、checkpoint、STS 契约，以及 ModelArts、SWR、FunctionGraph 的当前边界。

- 通用认证、媒体访问和 CodeArts：见 [integrations.md](integrations.md)
- 环境变量：见 [configuration.md](configuration.md)
- 三类云算力 Provider：见 [cloud-compute-integration.md](cloud-compute-integration.md)
- 项目级完成状态：见 [project-progress.md](project-progress.md)

## 当前状态

| 能力 | 状态 | 当前边界 |
|---|---|---|
| OBS / 本地文件双模式 | 已实现 | OBS 配置完整时上传和预签名；否则写入本地文件 |
| 云集成 readiness | 已实现 | 只返回配置是否完整和缺失项，不返回密钥 |
| checkpoint 列表 | 已实现 | OBS 或本地目录统一返回 checkpoint 元数据 |
| 路径级 STS 契约 | 部分实现 | 端点定义受限前缀、TTL 和动作，但以 501 明确表示尚未签发凭据 |
| ModelArts | 未闭环 | 只有 Settings、readiness 和 payload 预览，没有真实作业 API |
| SWR | 未闭环 | 只有配置项，没有镜像构建、推送或版本管理闭环 |
| FunctionGraph | 未闭环 | 只有配置项和 readiness，没有真实触发调用 |
| 云训练 artifact 回写 | 未闭环 | checkpoint、日志、ONNX/OM 等尚未由云 worker 自动同步 |

## 关键代码

| 路径 | 用途 |
|---|---|
| `backend/app/services/obs.py` | OBS URL 解析、上传、列表和预签名 |
| `backend/app/storage_local.py` | 本地文件回退和路径安全 |
| `backend/app/services/huawei_cloud.py` | 华为云 readiness 汇总 |
| `backend/app/routers/datasets.py` | 数据集图片上传和读取 |
| `backend/app/routers/models.py` | 模型文件上传和下载 |
| `backend/app/routers/jobs.py` | checkpoint 列表和 TrainingJob |
| `backend/app/routers/deploy.py` | 云状态、STS 契约和部署控制面 |
| `backend/app/config.py` | 华为云 Settings |

## OBS 与本地回退

启用 OBS 需要同时配置：

```env
HW_AK=
HW_SK=
OBS_URL=https://<bucket>.obs.<region>.myhuaweicloud.com
```

三项任一缺失或 `OBS_URL` 无法解析时，后端使用 `backend/data/files`。

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant API as FastAPI
    participant OBS as Huawei OBS
    participant FS as Local FS

    FE->>API: 上传数据集图片或模型文件
    API->>API: 生成安全 storage_key
    alt OBS configured
        API->>OBS: put object
        API-->>FE: presigned URL metadata
    else local fallback
        API->>FS: write local file
        API-->>FE: media-token URL metadata
    end
```

对象桶应保持私有；浏览器通过后端返回的预签名 URL 访问。生产环境应使用最小权限 IAM 子用户或委托，不使用主账号长期 AK/SK。

## 云状态接口

```text
GET /api/deploy/cloud/status
```

该接口用于检查 OBS、ModelArts、SWR、FunctionGraph 和 STS 的配置就绪程度。返回内容应只包含：

- `configured` / `ready`
- 桶、区域或非敏感资源标识
- 缺失环境变量名
- 当前存储模式

不得返回 AK、SK、Token、签名原文或完整敏感 payload。

## checkpoint 列表

```text
GET /api/jobs/{job_id}/checkpoints
```

当前行为：

- OBS 模式：按任务 checkpoint 前缀列出对象。
- 本地模式：扫描对应本地目录。
- 返回文件名、storage key/URI、大小和 `is_latest` 等元数据。

该接口只负责列举已存在的 checkpoint；当前没有云训练 worker 自动上传或恢复 checkpoint。

## STS 契约

```text
POST /api/deploy/cloud/sts
```

目标是向可信 Training Agent 或 Executor 签发限定以下条件的临时凭据：

- 只能访问指定任务的对象前缀。
- 只允许必要的读写动作。
- 有较短 TTL。
- 可审计、可吊销、不可跨任务使用。

当前端点返回 501，表示协议存在但没有真实凭据签发。不得以长期 `HW_AK` / `HW_SK` 代替 STS 下发给客户端。

## ModelArts / SWR 配置

当前 Settings 名称：

```env
MODELARTS_PROJECT_ID=
MODELARTS_ENDPOINT=
HUAWEI_MODELARTS_WORKSPACE_ID=
HUAWEI_MODELARTS_POOL_ID=
HUAWEI_OBS_DATA_BUCKET=
HUAWEI_OBS_ARTIFACT_BUCKET=
HUAWEI_SWR_IMAGE=
SWR_ENDPOINT=
SWR_NAMESPACE=
FUNCTIONGRAPH_ENDPOINT=
FUNCTIONGRAPH_URN=
```

注意：当前代码使用 `HW_AK`、`HW_SK` 作为 OBS 访问凭据，不存在独立的 `HUAWEI_AK`、`HUAWEI_SK` Settings 字段。

## 目标训练链路

```mermaid
flowchart LR
  Project[Project / Dataset]
  Export[YOLO or COCO export]
  DataOBS[OBS dataset prefix]
  Image[SWR training image]
  MA[ModelArts job]
  Sync[Lifecycle worker]
  Artifacts[OBS artifacts]
  Job[TrainingJob / ProjectVersion]

  Project --> Export --> DataOBS
  Image --> MA
  DataOBS --> MA
  MA --> Sync --> Artifacts --> Job
```

尚需实现：

1. 正式 YOLO/COCO 导出与数据准备。
2. SWR 训练镜像构建、推送和版本固定。
3. ModelArts create/status/stop API adapter。
4. 后台状态、日志和费用同步。
5. checkpoint、ONNX、OM 等 artifact 回写。
6. STS 或服务端代理访问，避免将长期凭据交给执行端。
7. 失败补偿、重试、取消和资源清理。

## 验收标准

不能只凭 readiness 为绿色或 payload 已生成就标记“华为云已接通”。最小闭环应同时满足：

1. 项目数据可以导出并上传到受限 OBS 前缀。
2. 后端创建真实 ModelArts 作业并保存真实 job ID。
3. 前端可查看真实状态和日志摘要。
4. WAVE 可以停止任务并处理失败状态。
5. checkpoint 和导出模型自动写回项目/任务记录。
6. 执行端不接触平台长期密钥。
7. 异常结束后没有遗留计费资源。

当前主要完成 OBS 存储、readiness、checkpoint 列表和 STS 契约；ModelArts 训练闭环仍未实现。

# 华为云接入状态

本文只维护华为云专项能力：OBS、本地回退、checkpoint、临时访问契约、ModelArts、BSS、SWR 和 FunctionGraph。项目状态见 [project-progress.md](project-progress.md)。

## 当前状态

| 能力 | 状态 | 当前边界 |
|---|---|---|
| OBS / 本地文件双模式 | 已实现 | OBS 配置完整时上传/预签名，否则写本地文件 |
| checkpoint 列表 | 已实现 | OBS 或本地目录统一返回元数据 |
| 华为 BSS 钱包 | 已实现 | 查询现金、代金券、保证金、信用额度和欠款 |
| ModelArts 真实训练 | 已实现 | compute Provider 路径完成 create、status/log、stop 和 OBS artifact 真实验收 |
| `/deploy/cloud/modelarts/*` | 预览契约 | 仍返回 readiness/payload preview；不是上述真实 Provider 路径 |
| 账号级 OBS | 已实现 | 每个用户独立保存 Fernet 加密凭证，文件按用户前缀写入个人 OBS 或本地回退，不回显 AK/SK |
| OBS 上传代理 | 已实现 | 返回用户级 authenticated proxy 契约，校验 Job 归属、路径前缀和大小，不向客户端返回 AK/SK |
| SWR | 只读验收已实现 | 支持签名查询标签详情、摘要、可信与扫描状态；镜像构建、推送和签名仍由发布流水线负责 |
| FunctionGraph | 已实现 | simulation 返回安全预览，live 模式执行签名异步调用并返回 request ID |
| 云 artifact 回写 | 已实现 | 训练端生成 SHA-256 清单，并支持服务端限量流式下载复算、状态持久化和摘要不一致拒绝 |
| 云 Job 同步 | 已实现 | 独立 `job-sync-worker` 进程轮询，避免 Web 多进程重复同步 |

## 关键代码

| 路径 | 用途 |
|---|---|
| `backend/app/services/obs.py` | OBS URL、上传、列表和预签名 |
| `backend/app/services/user_cloud_credentials.py` | 账号 OBS 凭证加密、读取与删除 |
| `backend/app/services/user_storage.py` | 用户前缀隔离、个人 OBS 与本地存储回退 |
| `backend/app/routers/user_storage.py` | 当前用户 OBS 配置、严格代理上传和删除 API |
| `backend/app/services/artifact_integrity.py` | OBS 产物流式 SHA-256 复算和大小上限 |
| `backend/app/storage_local.py` | 本地文件回退和路径安全 |
| `backend/app/services/compute_providers/huawei_modelarts.py` | ModelArts 真实请求和生命周期 |
| `backend/app/services/huawei_signed_http.py` | 华为云签名请求的超时、瞬时错误重试和安全错误边界 |
| `backend/app/services/compute_providers/provider_registry.py` | compute Provider submit/status/stop |
| `backend/app/routers/compute.py` | 真实训练会话、钱包和归属检查 |
| `backend/app/routers/deploy.py` | 云状态、STS/ModelArts/SWR/FunctionGraph 辅助契约和 ONNX serving |
| `backend/app/routers/jobs.py` | checkpoint 与 TrainingJob |
| `backend/app/tasks/job_sync_worker.py` | 云 Job 状态与 artifact 同步 |

## OBS 与本地回退

```dotenv
HW_AK=
HW_SK=
HW_REGION=cn-east-3
OBS_URL=https://<bucket>.obs.<region>.myhuaweicloud.com
```

关键项缺失或 URL 无法解析时，后端使用本地 `DATA_DIR`。对象桶应保持私有；浏览器通过预签名 URL 或后端媒体接口访问。生产应使用最小权限 IAM 委托，避免长期主账号 AK/SK。

```mermaid
flowchart LR
  Upload[Dataset / model]
  Check{OBS configured?}
  OBS[Private OBS]
  Local[Local data dir]
  Read[Presigned / media token]

  Upload --> Check
  Check -->|yes| OBS --> Read
  Check -->|no| Local --> Read
```

本地回退适合开发。多实例生产环境若没有共享卷，容器间无法看到彼此文件。

## checkpoint

```text
GET /api/jobs/{job_id}/checkpoints
GET /api/v1/jobs/{job_id}/checkpoints
```

OBS 模式按任务前缀列对象，本地模式扫描任务目录，返回文件名、URI/key、大小和 latest 等元数据。ModelArts artifact 同步会回写产物；高价值 OBS 产物可调用 `POST /api/compute/sessions/{session_id}/artifacts/verify` 执行服务端 SHA-256 复算。复算受字节数和超时硬限制，摘要不一致返回 409 并持久化 `mismatch` 状态。

## 临时访问契约

```text
POST /api/deploy/cloud/sts
POST /api/v1/deploy/cloud/sts
```

端点保留兼容名称，但不再伪装成客户端 STS。它会校验当前用户对目标 Job 的归属，返回 `authenticated_proxy` 契约和用户级对象前缀。客户端携带现有 Bearer Token 调用 `POST /api/storage/objects?key=...`；后端限制上传大小、拒绝 `..`、反斜杠和其他用户前缀，再写入该用户的 OBS 或本地回退。删除走同一用户隔离规则。

这条代理链路已经可用。若未来业务必须让客户端直传 OBS，可另行接入 IAM agency/真正的临时 AK/SK/security token；不得把长期 `HW_AK` / `HW_SK` 下发给浏览器、Training Agent 或 Executor。

不得把长期 `HW_AK` / `HW_SK` 下发给浏览器、Training Agent 或 Executor。

## ModelArts 真实链路

```mermaid
flowchart LR
  Project[Project data]
  OBS[OBS input/code]
  Job[ModelArts job]
  Sync[Sync worker]
  Artifact[OBS artifacts]
  Wave[TrainingJob / project]

  Project --> OBS --> Job --> Sync --> Artifact --> Wave
```

真实路径由 `backend/app/routers/compute.py` → `backend/app/services/compute_providers/provider_registry.py` → `backend/app/services/compute_providers/huawei_modelarts.py` 组成；已完成 create、status/log、stop 和 artifact 验收。`backend/app/routers/deploy.py` 中 `/cloud/modelarts/jobs` 仍是旧的 readiness/payload preview contract，不应被用来否定或替代真实 compute 路径。

操作与验收见 [modelarts-live-operations.md](modelarts-live-operations.md)。

## ModelArts / SWR 配置

```dotenv
MODELARTS_PROJECT_ID=
MODELARTS_ENDPOINT=
MODELARTS_FLAVOR_ID=
MODELARTS_FLAVOR_MAP=
MODELARTS_ENGINE_ID=
MODELARTS_BOOT_FILE=
HUAWEI_MODELARTS_WORKSPACE_ID=
HUAWEI_MODELARTS_POOL_ID=
HUAWEI_OBS_DATA_BUCKET=
HUAWEI_OBS_ARTIFACT_BUCKET=
HUAWEI_OBS_CODE_URI=
HUAWEI_SWR_IMAGE=
SWR_ENDPOINT=
SWR_NAMESPACE=
FUNCTIONGRAPH_ENDPOINT=
FUNCTIONGRAPH_URN=
```

ModelArts 当前复用 `HW_AK`、`HW_SK`、`HW_REGION`；不存在独立 `HUAWEI_AK` / `HUAWEI_SK` Settings 字段。

SWR 标签验收与 FunctionGraph 触发接口：

```text
POST /api/deploy/cloud/swr/images/verify
POST /api/deploy/cloud/functiongraph/triggers
```

SWR 校验是只读操作，返回镜像 digest、扫描和可信状态。FunctionGraph 只有在 `WAVE_COMPUTE_PROVIDER_MODE=live` 时发起真实异步调用；其他模式只返回预览。两条链路均由后端读取凭证，响应不会包含 AK/SK 或签名头。

## 仍需加固

1. 真实租户使用最小权限 IAM/agency 完成 OBS、ModelArts、SWR 与 FunctionGraph 实云验收。
2. 在数据库层增加并发唯一约束，进一步强化同一 Job 同时创建算力会话的竞争保护。
3. 将 SWR 镜像构建、推送、签名和 digest 固定纳入部署团队的发布流水线；后端已可读取扫描/可信状态供门禁使用。
4. 在真实租户补做跨地域、额度不足、OBS 不可达、权限失败和账单异常演练；仓库测试已覆盖超限、摘要不一致、未知 Job 和跨用户路径。

配置预览或 readiness 为绿色，只证明请求前置条件，不等于真实训练或生产就绪。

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
| 用户 OBS 凭证 | 已实现 | 按用户 Fernet 加密保存，支持保存前真实桶访问校验，不回显 AK/SK |
| CCE 集群验收 | 已实现 | 配置检查、SDK-HMAC 签名集群查询和安全状态响应 |
| OBS 临时访问 | 未实现 | 已移除伪 STS 返回；接入 IAM agency 前不会向客户端下发 Token 或长期 AK/SK |
| SWR | 只读验收已实现 | 支持签名查询标签详情、摘要、可信与扫描状态；镜像构建、推送和签名仍由发布流水线负责 |
| FunctionGraph | 已实现 | simulation 返回安全预览，live 模式执行签名异步调用并返回 request ID |
| 云 artifact 回写 | 已实现 | 训练端生成 SHA-256 清单，回写 OBS ETag、来源、远程任务及项目版本绑定；下载复算验收仍需按产物大小执行 |

## 关键代码

| 路径 | 用途 |
|---|---|
| `backend/app/services/obs.py` | OBS URL、上传、列表和预签名 |
| `backend/app/services/user_cloud_credentials.py` | 用户凭证加密、读取和删除 |
| `backend/app/services/huawei_cce.py` | CCE 配置检查、签名请求和集群验收 |
| `backend/app/routers/cloud_credentials.py` | OBS 凭证与 CCE/OBS 验收 API |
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

OBS 模式按任务前缀列对象，本地模式扫描任务目录，返回文件名、URI/key、大小和 latest 等元数据。ModelArts artifact 同步已能回写产物，但恢复训练、校验和失败补偿仍需单独验收。

## 临时访问契约

```text
POST /api/deploy/cloud/sts
POST /api/v1/deploy/cloud/sts
```

端点只返回 Job 对象前缀、TTL 和允许动作契约。OBS 未配置时返回本地存储模式；OBS 已配置但 IAM agency 适配器未接入时返回 `501`。它不会返回 IAM Token、长期 AK/SK 或不可用的掩码凭证。

路径级 OBS STS 的关闭标准：

1. 使用 IAM agency/STS 获得真正的短期 AK/SK/security token；
2. policy 只允许目标 workspace/job 前缀和必要动作；
3. 端点校验当前用户对目标 Job 的归属；
4. 完成过期、吊销、越权前缀、重放和审计测试；
5. 若保留 proxy 模式，上传路由、大小限制和权限需端到端验收。

不得把长期 `HW_AK` / `HW_SK` 下发给浏览器、Training Agent 或 Executor。

## CCE / OBS 真实验收

```powershell
.\backend\.venv\Scripts\python.exe scripts\verify_huawei_cloud.py --require-live
```

完整配置、API 和验收标准见 [huawei-cloud-live-acceptance.md](huawei-cloud-live-acceptance.md)。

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

1. 将 Job 同步从 Web lifespan 拆为独立 worker，避免 Gunicorn 多进程重复轮询。
2. 在现有瞬时错误退避基础上补 create/stop 的业务幂等键、失败补偿和资源清理。
3. 对高价值 OBS artifact 执行下载复算，将训练端声明的 SHA-256 升级为服务端已验证状态。
4. 完成最小权限 IAM、真正路径级临时凭据或严格 proxy 上传。
5. 将 SWR 镜像构建、推送、签名和 digest 固定纳入发布流水线；后端已可读取扫描/可信状态供门禁使用。
6. 完成跨地域、额度不足、OBS 不可达、权限失败和账单异常测试。

配置预览或 readiness 为绿色，只证明请求前置条件，不等于真实训练或生产就绪。

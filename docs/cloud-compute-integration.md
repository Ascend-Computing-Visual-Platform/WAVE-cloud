# 云算力真实接入

## User-managed Huawei credentials

Train Studio lets an authenticated user configure `HW_AK` and `HW_SK` from
the Huawei provider panel. The browser sends the values only to
`PUT /api/storage/huawei`; it never stores them in local storage and the API
never returns either secret. The backend encrypts both values with Fernet and
returns only a masked access-key hint.

The server must define a stable `CREDENTIAL_ENCRYPTION_KEY`. Platform-owned
ModelArts settings such as region, project ID, endpoints, OBS buckets, runtime
and flavor remain server environment variables. User credentials override the
server-level `HW_AK` and `HW_SK` only for that user's wallet, readiness,
create/status/stop, OBS upload and artifact requests. Server credentials remain
the fallback when the user has not configured a key pair.

`MODELARTS_ENDPOINT` may be configured as either a full `https://` URL or a
bare Huawei Cloud hostname. The adapter normalizes a bare hostname to HTTPS
before signing requests and rejects empty or unsupported URL schemes. This
prevents readiness from succeeding while real job submission later fails with
an invalid request URL.

The authenticated endpoints are:

- `GET /api/storage/huawei`: report configuration source and masked AK hint.
- `PUT /api/storage/huawei`: encrypt and replace the current user's AK/SK.
- `DELETE /api/storage/huawei`: remove the current user's stored credentials.

Deleting the Huawei credentials also removes the same user's personal OBS
credential row. Existing cloud jobs are not deleted; their next status or
artifact request must use another valid credential source.

## Readiness, recovery, and artifact synchronization

`GET /api/compute/providers/status` separates three facts for every provider:
configuration completeness, the server-side execution switch, and final
`ready_for_training`. A configured credential is not enough to create a real
job when live mode or the provider execution switch is disabled. Missing
Huawei credentials are a configuration conflict (`409`), not an upstream
provider failure (`502`).

Compute sessions are persisted and can be recovered with
`GET /api/compute/sessions`, filtered by `job_id`, `project_id`, or `status`.
The project training page uses this endpoint when its local session pointer is
missing or stale. A dedicated or embedded job-sync worker follows the same
session synchronization path as the browser endpoint, so closing the page does
not prevent status, logs, OBS/OSS artifacts, or exported ONNX models from being
written back.

A terminal `succeeded` status proves that training ended successfully; it does
not by itself prove that the result is deployable. Job results expose
`deployment_ready` and `deployment_blocker`. The former is true only after an
ONNX artifact has been found and registered as a `ModelFile`.

If dataset preparation or provider submission fails before a remote session is
created, the linked `TrainingJob` is persisted as `failed`. Its
`metrics_summary.cloud_submission` field contains the sanitized provider
reason, and no `ComputeSession` is created. This prevents a rejected cloud
request from remaining indefinitely as a misleading `queued` job.

## 2026-08-26 live acceptance record

AutoDL completed a real one-epoch YOLO detection run from the Train Studio API
path with the existing eight annotated project images. The run used an RTX
3090-48G instance, reported CUDA and the RTX 3090 in the training log, produced
`best.pt`, `last.pt`, `best.onnx`, `results.csv` and metrics, then powered off
and released the WAVE compute session. The local artifact root is scoped by the
compute-session ID under `backend/data/files/artifacts/autodl/`.

The same dataset was prepared and uploaded for Huawei ModelArts. The configured
free V100 flavor was rejected before remote job creation with
`ModelArts.2901`, because that flavor does not support the current IAM user
group. The account-visible flavor endpoint
`GET /v2/{project_id}/training-job-flavors` listed the paid V100 flavor
`modelarts.p3.large.public`. After separate cost authorization, WAVE submitted
one paid V100 job through the same Train Studio API path. The job moved through
`Pending -> Running -> Completed`, used a Tesla V100-PCIE-32GB, loaded seven
training images and one validation image, and completed one epoch with AdamW.
OBS contains `best.pt`, `last.pt`, `best.onnx`, `results.csv`,
`train_summary.json`, validation images and the artifact manifest. WAVE
persisted both the linked job and compute session as `succeeded`, marked the
result deployment-ready, generated an artifact download URL, and reported no
active Huawei compute sessions after completion.

## Classification dataset contract

For `classify` jobs, users provide only an ImageFolder dataset. The platform
supplies `tools/wave_train.py` and `tools/wave_classify.py`; user training
scripts are not required. Both `dataset/<class>/*` and explicit
`dataset/train/<class>/*` plus `dataset/val/<class>/*` layouts are accepted.
The backend validates classes, ignores zero-byte and `Zone.Identifier` files,
and creates a deterministic validation split when the input has no split.
The resulting archive is used consistently by local Agent, AutoDL, Huawei
ModelArts and Alibaba PAI preparation paths.

本文维护 AutoDL、华为 ModelArts 和阿里云 PAI 的**当前真实接入边界**。项目级结论见 [project-progress.md](project-progress.md)，ModelArts 操作见 [modelarts-live-operations.md](modelarts-live-operations.md)。

所有云账号密钥只能保存在后端环境变量或密钥管理系统中，不能进入浏览器、TaskSpec、聊天消息、数据库 payload 或日志。

## 当前状态

| Provider / 能力 | 状态 | 当前证据与边界 |
|---|---|---|
| AutoDL 钱包 | 已实现 | 查询现金、代金券和累计消费；真实值来自 Provider API |
| AutoDL 生命周期 | 已实现 | create、list/status、训练、artifact、power off/release 已接入并完成 4090 + YOLO11n 一轮训练验收 |
| 华为 BSS 钱包 | 已实现 | 查询现金、代金券、保证金、信用额度和欠款 |
| 华为 ModelArts | 已实现 | create、status/log、stop 和 OBS artifact 回写已完成真实环境验收 |
| 阿里云 PAI | 未闭环 | adapter 已改为独立 `ALIYUN_*` 配置和官方 SDK，但尚无真实账号验收证据 |
| 阿里云钱包 | 未接入 | UI/API 不得把本地模拟余额标成阿里云真实余额 |
| SKU、库存和参考价格 | 部分实现 | 含本地参考/模拟目录；最终资源与费用必须以 Provider 响应和账单为准 |
| Provider readiness | 已实现 | 只返回 ready/missing，不返回密钥值；readiness 不等于真实作业验收 |
| 脱敏 payload 预览 | 已实现 | 用于检查请求结构，不等于调用云 API |
| 云任务同步 | 已实现 | 默认以独立 `job-sync-worker` 进程运行；单进程开发可显式启用嵌入模式 |

不要用“已支持三云训练”概括当前状态。准确说法是：**AutoDL 与 ModelArts 已有真实闭环；PAI adapter 尚未达到可启用状态。**

## 代码结构

```text
backend/app/services/
  autodl_project_training.py
  compute_providers/
    autodl.py
    huawei_modelarts.py
    aliyun_pai.py
    provider_registry.py
backend/app/tasks/
  job_sync_worker.py
backend/app/routers/
  compute.py
```

| 模块 | 职责 |
|---|---|
| `compute.py` | 会话创建、Provider action、钱包和用户归属检查 |
| `compute_providers/provider_registry.py` | Provider 选择与统一 submit/status/stop 入口 |
| `compute_providers/autodl.py` | AutoDL 钱包与实例生命周期 HTTP client |
| `autodl_project_training.py` | 项目数据导出、SSH 训练、日志、产物下载与回收 |
| `compute_providers/huawei_modelarts.py` | ModelArts 请求签名、作业生命周期和 OBS artifact |
| `compute_providers/aliyun_pai.py` | PAI adapter；当前仍有配置映射缺陷 |
| `job_sync_worker.py` | 后台轮询 Provider 并回写训练 Job 状态 |

## 模式与安全边界

Provider 的 live 模式必须在服务端显式启用，并同时满足配置完整、用户有权限和目标 Provider 可用。任何条件不满足时，应返回 readiness/preflight 结果或拒绝操作，不能静默把模拟结果当成真实作业。

华为余额面板调用官方 BSS `GET /v2/accounts/customer-accounts/balances`
接口，不读取 WAVE 模拟账户。页面以现金账户余额作为主金额，分别展示现金、
奖励金、信用和保证金，不把保证金等分项自行合并为“可用额度”，并明确最终
可消费额度以华为云费用中心为准。BSS 成功返回零金额表示该 AK/SK
所属账号在这些账户分项中的实时值为零；它不代表代金券、资源包、伙伴拨款或
其他企业账号资金。若费用中心显示非零但 WAVE 返回零，应先核对 AK/SK 所属
账号，并确认 IAM 用户具备 `billing:balance:view` 权限。

通用规则：

1. 浏览器只提交 Provider、资源规格和项目/任务标识，不提交 AK/SK/token。
2. 后端日志、异常和响应必须脱敏。
3. create、status、stop/release 和 artifact 必须按当前用户或 workspace 校验归属。
4. 模拟 SKU、价格和余额必须带 `source`/`simulated` 语义；前端不得省略标识。
5. 真实 create 需要幂等键；停止、释放和 artifact 下载必须能安全重试。

## AutoDL

### Instance list contract

`GET /api/compute/autodl/instances` exposes a WAVE-owned contract: `data` is
always an array of redacted instance objects. The router extracts AutoDL's raw
`data.list` payload and returns HTTP 502 when the provider response is malformed.
Frontend callers retain legacy-envelope compatibility for rolling upgrades,
but must never pass an unvalidated provider payload to list rendering.

### 已验收链路

```text
项目数据集 → 创建 TrainingJob → 创建 AutoDL 实例
          → 启动 YOLO 训练 → 同步日志/状态
          → 下载训练产物 → 关机或释放实例
```

真实验收覆盖钱包、实例创建、训练、四类产物回收和资源释放。该证据证明单次闭环可用，不证明生产级调度、账单对账或故障恢复已经完成。

### 仍需加固

- 将进程内后台任务迁移到可靠队列；
- 为 create/stop/release 增加稳定幂等和失败补偿；
- 区分参考价、Provider 实际费用和平台收费；
- 验证超时、实例失联、训练失败和 artifact 不完整场景。

## 华为 ModelArts

### 已验收链路

```text
TaskSpec → ModelArts create → status/log 轮询
        → OBS artifact 回写 → stop/终态同步
```

### 2026-07-27 YOLO 实训验收

- 数据集：WAVE 数据集 `a0e4277c-ac64-4446-ab4a-6d8c5a09484f`，8 张已标注图片、8 个标注框，按 6/2 划分训练集和验证集。
- 远端作业：`c8f20c01-df1e-48ad-9d17-d7d5c7a6a95c`，Tesla V100-PCIE-32GB，真实完成 `1/1 epoch`。
- 状态同步：ModelArts `Completed`，关联 WAVE `TrainingJob` 为 `succeeded`，`ComputeSession` 已释放。
- 产物前缀：`obs://wave-train-artifacts-bj/wave/jobs/wave-detect-3a4e3836b5d4/output/`。
- 产物：`best.pt`、`last.pt`、`results.csv`、`train_summary.json`、验证图片和 `best.onnx`；下载后的 ONNX 已通过 `onnx.checker.check_model`。
- 产物列表按文件名去重；当输出根目录与 Ultralytics 运行子目录存在同名文件时，优先展示输出根目录版本，避免前端出现重复的 `best.pt`、`last.pt` 和 `results.csv`。

ModelArts Python 3.7/PyTorch 1.8 运行时固定使用兼容的 NumPy、ONNX 和 protobuf 版本；旧版 Ultralytics 的优化器名称与导出路径返回值也在 runner 中统一转换。验收记录不包含 AK/SK 或临时签名 URL。

真实环境已验证 create、状态/日志、终止和 OBS 产物路径；BSS 钱包另有真实查询。具体操作与故障排查以 [modelarts-live-operations.md](modelarts-live-operations.md) 为准。

### 仍需加固

- 将同步 worker 从 Web 进程分离，避免多 worker 重复轮询；
- 完善幂等、退避、失败补偿、账单对账和跨地域验收；
- 明确 OBS bucket、SWR image、IAM 权限的最小权限模板；
- 对 artifact 完整性和 TrainingJob 状态转换增加端到端测试。

## 阿里云 PAI

### 当前阻塞

`aliyun_pai.py` 已改为读取独立的 `ALIYUN_*` 配置，并通过官方 PAI-DLC SDK 执行 create/status/log/stop。项目数据导出和 OSS 挂载代码已存在，但尚未使用真实阿里云账号完成端到端训练验收。

因此当前规则是：

- 不把 PAI 标记为“已实现”或“已打通”；
- 不在共享/生产环境开启 PAI live；
- payload 预览和 adapter 存在只算代码骨架证据；
- 修复后仍需完成真实 create/status/log/stop/OSS artifact 验收才能升级状态。

### 关闭标准

1. `aliyun_pai.py` 只读取 `ALIYUN_*` 配置，endpoint、region、凭据、OSS 和 image 契约一致。
2. readiness 能准确列出缺失字段且不泄露密钥。
3. 完成最小训练作业 create、状态/日志、停止、artifact 下载与资源释放。
4. 用失败凭据、无权限 RAM、错误地域、OSS 不可达和超时场景验证错误映射。
5. 保存脱敏请求/响应和 artifact 作为验收证据。

## 生产部署注意事项

- `job_sync_worker` 和 Training Agent 由 FastAPI lifespan 启动；Gunicorn 4 worker 会产生 4 份进程内 worker。生产必须拆为独立服务或使用分布式锁。
- 不要依赖 SQLite 承载并发 Job 状态；`WAVE_PRODUCTION=true` 会拒绝 SQLite。
- Provider 密钥使用 secret manager 注入并定期轮换。
- 对昂贵操作设置用户配额、审批、共享限流、预算告警和自动释放策略。
- 真实云 API 的错误、账单和资源状态是最终事实；本地缓存只能作为加速层。

## 验收模板

每个 Provider 升级为“已实现”前至少记录：

| 项目 | 必需证据 |
|---|---|
| 身份 | readiness + 最小权限账号，不暴露密钥 |
| 创建 | Provider 真实 Job/实例 ID 与幂等行为 |
| 运行 | status/log 可持续同步，异常可解释 |
| 结束 | stop/release 可重试，资源确实释放 |
| 产物 | artifact 可下载、校验并关联到项目/版本 |
| 费用 | Provider 账单来源与平台展示口径明确 |
| 失败 | 超时、权限、额度、地域、存储错误测试 |

只有配置预览、模拟响应、adapter 类或一次未经记录的手工调用，不满足上述标准。

## 训练执行模式契约

Train Studio 的 `execution_mode` 与算力市场供应商分开处理：

- `local` 只允许本地 provider，主流程固定为 `local_gpu_agent`，不创建 `ComputeSession`。
- `cloud` 只允许云端 provider，具体供应商由 `marketProvider` 选择 AutoDL、华为云或阿里云。
- 云端顺序必须是“配置检查 -> 报价 -> 用户确认 -> 创建 TrainingJob -> 创建 ComputeSession”。取消确认不得写入任务。
- ComputeSession 提交失败后，关联 TrainingJob 必须标记 `failed`，并在 `cloud_submission.error` 保存脱敏错误。
- 本机 Training Agent 的 claim 接口拒绝 `mode=cloud`，防止云端任务被本机误领。

## 2026-08-26 account-aware ModelArts flavor validation

The Train Studio compute SKU endpoint now queries
`GET /v2/{project_id}/training-job-flavors` with the current user's encrypted
Huawei credentials in live mode. Huawei GPU choices that are not visible to
that IAM principal are disabled. Quote and session APIs repeat the validation,
so callers cannot bypass it by invoking the backend directly.

The legacy global `MODELARTS_FLAVOR_ID` cannot satisfy a different identifiable
accelerator. For example, a V100 `modelarts.p3.*` flavor cannot be submitted as
A100. Use `MODELARTS_FLAVOR_MAP` for explicit authorized private-pool mappings.
On the configured `cn-north-4` account, ModelArts exposed V100
(`modelarts.p3.large.public`) and no A100 flavor. A100 therefore remains
unavailable until the Huawei Cloud administrator grants the IAM user group
access to an A100 resource pool.

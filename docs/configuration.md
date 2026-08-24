# 配置与环境变量

> 以 `backend/app/config.py` 和 `.env.example` 为最终事实源。本文只保留需要理解的配置分组、默认行为和生产安全边界，不复制所有字段默认值。

## 1. 加载与安全原则

WAVE 后端通过 `pydantic-settings` 读取环境变量/`.env`。基本原则：

- 开发环境可用 `.env`；**不要提交 `.env`**。
- 生产凭据应由容器 Secret、平台 Secret 或进程环境注入。
- 浏览器、TaskSpec、聊天上下文和普通日志不得保存云 AK/SK、LLM Key、数据库密码或 OAuth Client Secret。
- 用户自带的华为云凭据如需持久化，必须经过平台凭据加密能力处理，而不是明文写数据库。
- `WAVE_PRODUCTION=true` 会启用额外配置校验，不能依赖“运维人员记得配对”。

## 2. 最小开发配置

典型本地开发只需要：

```dotenv
JWT_SECRET=<至少替换默认值>
DATABASE_URL=sqlite:///...
CORS_ORIGINS=["http://127.0.0.1:5173","http://localhost:5173"]
```

其余 Provider、Agent、OAuth、OBS 可按需启用。未配置外部对象存储时，开发环境允许使用本地文件存储。

## 3. 生产模式强制约束

设置：

```dotenv
WAVE_PRODUCTION=true
```

后端会拒绝以下配置：

- 默认、`change-me`/`replace-` 风格或长度不足的 JWT secret。
- SQLite `DATABASE_URL`。
- `CORS_ORIGINS=*`。
- 非 HTTPS 的生产 CORS origin。
- 非 HTTPS 的 Web OAuth callback。
- 只填写一部分的 OAuth Provider 配置。
- `AUTH_TEST_LOGIN_ENABLED=true`。
- `HUAWEI_IAM_DEMO=true`。

生产模式不是“生产已经安全”的证明；数据库、TLS、共享限流、任务 worker、备份/恢复仍需部署层验收。

## 4. 数据库

主要字段：

| 环境变量 | 作用 |
|---|---|
| `DATABASE_URL` | SQLAlchemy URL；生产必须是外部数据库 |
| `DATABASE_SSL_CA` | 可选 CA 路径 |
| `DATABASE_POOL_SIZE` | 连接池基础大小 |
| `DATABASE_MAX_OVERFLOW` | 连接池额外连接 |
| `DATABASE_POOL_TIMEOUT_SECONDS` | 等待连接池连接的超时 |
| `DATABASE_POOL_RECYCLE_SECONDS` | 云数据库连接回收 |
| `DATABASE_CONNECT_TIMEOUT_SECONDS` | **driver-level TCP/login 超时；默认 5 秒** |

`DATABASE_CONNECT_TIMEOUT_SECONDS` 会映射到 PyMySQL/psycopg 的连接参数。它解决的是“数据库地址不可达时请求长时间挂起”，不是数据库故障本身。

健康检查把数据库视为 hard dependency：数据库不可访问时 `/health` 应失败，而不是伪装成正常。

## 5. 文件、OBS 与日志

常用字段：

- `DATA_DIR`
- `OBS_ENABLED`
- `OBS_URL`
- `HW_AK` / `HW_SK` / `HW_REGION`
- `OBS_BUCKET`
- `HUAWEI_OBS_DATA_BUCKET`
- `HUAWEI_OBS_ARTIFACT_BUCKET`
- `LOG_LEVEL`
- `LOG_DIR`
- `LOG_FILE_ENABLED`
- `LOG_DB_ENABLED`

对象结构见 [storage-file-structure.md](storage-file-structure.md)。

原则：

- 数据 bucket 和 artifact bucket 可以分离。
- OBS 没有配置完整时的本地回退只适合允许本地文件的部署模式。
- 任何公开文档不得记录真实 AK/SK。

## 6. 认证与 OAuth

### 应用认证

- `JWT_SECRET`
- `JWT_ALGORITHM`
- `JWT_EXPIRE_MINUTES`
- 密码复杂度/锁定相关 `PASSWORD_*`
- 测试账号 `AUTH_TEST_*`（生产禁止）

### OAuth/OIDC

WAVE 当前保留：

- 通用 OIDC：`OIDC_*`
- GitHub：`GITHUB_CLIENT_*`
- WeChat Web/Mobile：`WECHAT_*`
- Huawei Consumer：`HUAWEI_CONSUMER_*`
- Web/App callback：`OAUTH_WEB_CALLBACK_URI`、`OAUTH_APP_CALLBACK_URI`

`OAUTH_APP_CALLBACK_URI` 必须保持 `waveapp://oauth/callback` 结构，以与 WAVE-app 原生回调契约一致。

## 7. CodeArts

主要字段：

- `CODEARTS_BASE_URL`
- `CODEARTS_TOKEN`

CodeArts Token 是服务端 Secret，不应出现在前端构建变量或比赛源码包中的明文文件。

比赛对 CodeArts 的“使用过程证据”属于外部事实，仓库配置只能证明接口准备，不能替代真实 CodeArts 操作记录。

## 8. 云算力模式

### 总开关

- `WAVE_COMPUTE_PROVIDER_MODE`
- `COMPUTE_MOCK_GRANT_ENABLED`

生产/公开演示应明确关闭不需要的 mock 路径，并在 UI/API 中区分真实 Provider、目录参考值和模拟值。

### AutoDL

配置集中在：

- `AUTODL_TOKEN`
- `AUTODL_API_BASE`
- `AUTODL_ENABLE_REAL_CREATE`
- `AUTODL_PROJECT_TRAINING_ENABLED`
- `AUTODL_*_TIMEOUT_SECONDS`
- `AUTODL_IMAGE_UUID`
- `AUTODL_GPU_SPEC_UUID_*`

真实完成度见 [cloud-compute-integration.md](cloud-compute-integration.md)。

### 华为 ModelArts / OBS / BSS / SWR

常用字段：

- `MODELARTS_PROJECT_ID` / `HUAWEI_PROJECT_ID`
- `MODELARTS_ENDPOINT`
- `HUAWEI_MODELARTS_WORKSPACE_ID`
- `HUAWEI_MODELARTS_POOL_ID`
- `MODELARTS_FLAVOR_ID` / `MODELARTS_FLAVOR_MAP`
- `MODELARTS_PROJECT_TRAINING_ENABLED`
- `HUAWEI_OBS_DATA_BUCKET`
- `HUAWEI_OBS_ARTIFACT_BUCKET`
- `HUAWEI_BILLING_ENABLED`
- `HUAWEI_BSS_ENDPOINT`
- `HUAWEI_SWR_IMAGE`
- `SWR_*`

平台还支持由用户在产品内配置自己的华为账号凭据。服务端必须加密持久化，运行时解密使用；不得把用户凭据写回 TaskSpec 或前端缓存。

### 阿里云 PAI

- `ALIYUN_REGION`
- `ALIYUN_ACCESS_KEY_ID`
- `ALIYUN_ACCESS_KEY_SECRET`
- `ALIYUN_PAI_ENDPOINT`
- `ALIYUN_PAI_WORKSPACE_ID`
- `ALIYUN_PAI_RESOURCE_ID`
- `ALIYUN_OSS_DATA_URI`
- `ALIYUN_OSS_ARTIFACT_URI`
- `ALIYUN_ACR_IMAGE`
- `ALIYUN_PROJECT_TRAINING_ENABLED`

这些字段存在不代表 PAI 已真实验收；当前状态仍是未闭环。

## 9. Training Agent / Job Sync

常用字段：

- `JOB_AGENT_SECRET`
- `WAVE_TRAINING_AGENT_ENABLED`
- `WAVE_TRAINING_PYTHON`
- `WAVE_TRAINING_AGENT_RUNNER_ID`
- `WAVE_JOB_SYNC_INTERVAL_SECONDS`
- `WAVE_JOB_SYNC_EMBEDDED`

还保留 `WAVE_SSH_*` 供特定远程/历史路径使用。是否允许远程执行必须结合 Edition 和产品路由判断，不能仅凭配置字段存在就认为已开放。

## 10. WAVE Agent / LLM

总开关：

- `VELA_ENABLED`
- `VELA_PUBLIC_BASE_URL`
- `VELA_LLM_PROVIDER`

当前支持的 LLM Provider：

### DeepSeek

- `VELA_DEEPSEEK_BASE_URL`
- `VELA_DEEPSEEK_API_KEY`
- `VELA_DEEPSEEK_MODEL`

### 华为盘古 MaaS

- `VELA_PANGU_ENDPOINT`
- `VELA_PANGU_API_KEY`
- `VELA_PANGU_MODEL`
- `VELA_PANGU_AUTH_HEADER`
- `VELA_PANGU_AUTH_SCHEME`

当前实现把盘古作为独立 Provider，不继承 OpenAI/DeepSeek Key。`VELA_PANGU_ENDPOINT` 应填写目标 MaaS 实际调用 endpoint；API Key 只进入服务端环境。

### OpenAI-compatible

- `VELA_OPENAI_COMPATIBLE_BASE_URL`
- `VELA_OPENAI_COMPATIBLE_API_KEY`
- `VELA_OPENAI_COMPATIBLE_MODEL`

兼容的历史 `VELA_LLM_*` 字段仍存在，但新配置应优先使用 Provider 专用字段，避免 Key/Model 串用。

其他：

- `VELA_LLM_TIMEOUT_SECONDS`
- `VELA_MCP_ALLOWED_HOSTS`
- `VELA_MCP_ALLOWED_ORIGINS`

“Provider configured”只表示字段满足配置要求；必须通过 `/llm/test` 或真实会话才证明模型端点可用。

## 11. 历史 Copilot / Executor

仓库仍保留：

- `COPILOT_*`
- `OPENAI_*`
- `AGENT_ENABLED`
- `EXECUTOR_AUTH_TOKEN`

它们不是当前 WAVE Agent 新架构的同义词。特别是 Executor 属于高风险历史 POC，不能因为环境变量存在就对外宣称已开放通用系统命令执行。

## 12. 前端 Vite 变量

前端只应获得**非 Secret**配置，例如开发代理、Edition 或公开展示开关。任何带 API Key、Client Secret、AK/SK、数据库密码的值都不得使用 `VITE_*` 暴露到浏览器 bundle。

## 13. 配置排查顺序

遇到“页面有入口但调用失败”时按顺序检查：

1. `backend/app/config.py` 是否有字段。
2. 当前运行进程是否实际读取到了环境变量。
3. 生产 validator 是否拒绝该组合。
4. Provider readiness/status API 是否只表示“配置完成”，还是已发真实请求。
5. 目标网络/DNS/安全组/TLS 是否可达。
6. 凭据权限/配额是否正确。
7. 再查看前端状态。

不要通过把 Secret 写进源码、TaskSpec 或浏览器来绕过配置问题。

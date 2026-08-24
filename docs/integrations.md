# 外部集成

本文只描述 WAVE 与外部身份、存储、代码仓库和本地训练进程的集成边界。云训练 Provider 单独见 [cloud-compute-integration.md](cloud-compute-integration.md)，环境变量见 [configuration.md](configuration.md)。

## 当前矩阵

| 集成 | 状态 | 当前边界 |
|---|---|---|
| 本地账号 + WAVE JWT | 已实现 | 生产模式拒绝默认 JWT secret；资源继续按 user/workspace/project 校验 |
| GitHub OAuth | 已实现协议 | state/PKCE/grant 流程有测试；上线仍依赖真实 OAuth App 配置 |
| 微信开放平台 | 已实现协议 | Web 与 HarmonyOS 入口不同；secret/token 只留在后端 |
| 华为账号 Account Kit | 已实现协议 | 与华为云 IAM 子用户不是同一身份体系；真实可用性取决于 AGC 配置 |
| 通用 OIDC / 华为 IAM 联邦 | 部分实现 | 代码/config 存在，真实 IdP 需单独验收 |
| Huawei OBS | 已实现 | 配置完整时对象存储；开发可回退本地文件 |
| 用户级 OBS 凭据 | 已实现 | 后端加密保存并按用户前缀隔离，不向浏览器回显 AK/SK |
| CodeArts Repo 产品集成 | 部分实现 | 可保存 Repo 绑定/读取元数据；不是比赛要求的 CodeArts 开发过程证明 |
| Training Agent HTTP/worker | 已实现 | 可 claim Job、运行真实 runner、回传日志/指标/终态；生产队列与多 worker 协调仍需加固 |
| Executor | POC/关闭 | 历史任意命令执行器不属于当前产品 Agent/MCP，不应启用到比赛/生产环境 |

## 身份链

第三方登录最终只签发 WAVE 自己的 JWT：

```text
Browser / WAVE-app
  → request Provider authorization
  → Provider callback to backend
  → backend verifies state / PKCE / identity
  → short-lived one-time WAVE grant
  → client exchanges grant
  → WAVE JWT
```

安全约束：

- Provider client secret、access token、微信 AppSecret 和云 AK/SK 不进入浏览器、Deep Link 或截图。
- OAuth state 必须一次性校验；GitHub 使用 S256 PKCE。
- WAVE-app 使用 verifier/challenge 绑定回调兑换过程。
- 生产环境关闭测试登录和 demo IAM，并要求 HTTPS callback。
- WAVE JWT 不出现在 Provider callback URL、浏览器历史或 `waveapp://` Deep Link。

## OBS 与本地文件

```text
Dataset / Model
  → backend storage policy
  ├─ OBS configured → private OBS → presigned/proxy access
  └─ development fallback → DATA_DIR → scoped media token
```

OBS 和本地模式共享 storage key 语义，但本地回退不适合作为无共享卷的多实例生产存储。用户级对象上传由后端校验 ownership、对象前缀、路径和大小，不能把长期 AK/SK 发给客户端。

华为云训练、artifact integrity、SWR/FunctionGraph 等细节见 [backend-b-cloud.md](backend-b-cloud.md)。

## CodeArts：必须区分两种含义

### WAVE 产品中的 Repo 集成

当前 WAVE 可以保存 CodeArts 仓库绑定和读取/模拟部分元数据，并将 repo URL/branch 写入训练相关配置。以下能力没有形成完整产品闭环：可靠 commit/branch/PR、AI review 审计、数据库/数据版本/checkpoint 原子事务、失败回滚和细粒度 token 生命周期。

没有真实 CodeArts 配置时，模拟元数据必须显式标记为模拟。

### 比赛要求的 CodeArts 开发过程

比赛要求的 CodeArts 代码智能体使用记录属于**作品开发证据**，不是 WAVE 产品 Repo 集成功能。最终证据收集见 [competition/codearts-evidence.md](competition/codearts-evidence.md)。两者不得混写。

## Training Agent

当前 HTTP 协议：

```text
POST /api/v1/jobs/agent/claim
POST /api/v1/jobs/{job_id}/metrics
POST /api/v1/jobs/{job_id}/logs
POST /api/v1/jobs/{job_id}/finish
```

兼容 `/api` 前缀仍保留。Agent 通过 `X-Agent-Token` 鉴权；真实 worker 会认领 local queued Job 并运行 `tools/wave_train.py`。

必须区分：

- `agent_ingest_demo.py`：协议演示，指标可以是模拟的。
- `training_agent_worker.py`：真实本地训练 worker。
- WAVE Agent：自然语言/Skills/MCP 控制面。
- Executor：关闭的历史任意命令 POC。

生产环境不能因为“Training Agent 已真实训练”就忽略可靠队列、取消/恢复、任务隔离和多 worker 协调问题。

## 排障原则

1. 先看 [project-progress.md](project-progress.md) 判断该集成属于已验证、已实现、部分实现还是未闭环。
2. readiness/configured 只表示前置字段满足，不表示真实第三方请求成功。
3. Provider/IdP 返回的 request ID、Job ID 和 HTTP 状态优先于本地 UI 文案。
4. 所有调试记录先脱敏再进入 issue、PPT、视频或比赛文档。

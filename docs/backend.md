# 后端架构

本文维护 FastAPI 应用结构、路由挂载、认证、数据模型和执行边界。精确参数以 OpenAPI、路由源码和测试为准；项目状态见 [project-progress.md](project-progress.md)。

## 关键入口

| 路径 | 用途 |
|---|---|
| `backend/app/main.py` | FastAPI、middleware、路由、lifespan 与 `asgi_app` |
| `backend/app/realtime.py` | Socket.IO 用户房间、训练事件和 Executor 事件 |
| `backend/app/config.py` | Pydantic Settings 与 `.env` 契约 |
| `backend/app/database.py` | Engine、Session 和 `get_db` |
| `backend/app/db_models.py`, `backend/app/models/` | ORM 模型 |
| `backend/app/routers/` | HTTP 路由 |
| `backend/app/services/` | 存储、云 Provider、工作流、部署和领域服务 |
| `backend/app/tasks/` | Job 同步和 Training Agent worker |
| `backend/app/copilot/` | LangGraph Copilot |
| `backend/app/agent/` | 实验性 WAVE Agent |
| `backend/tests/` | pytest |

## 启动与生命周期

```bash
cd backend
uvicorn app.main:asgi_app --reload --host 0.0.0.0 --port 5000
```

- `asgi_app` 同时提供 FastAPI 与 Socket.IO；`app.main:app` 只有 HTTP。
- `GET /health` 无 API 前缀，并检查数据库等依赖。
- lifespan 创建必要目录/schema、启动日志清理并按配置启用 Training Agent；云 Job 同步默认由独立 `job-sync-worker` 进程负责。
- 正式 schema 变更应使用 Alembic；启动期 `create_all`/兼容迁移不是生产迁移替代品。
- Gunicorn 多 worker 会让 lifespan 在每个进程执行，后台任务必须在生产环境拆分或加分布式锁。

## API 前缀

工作区用量接口的 `reset_label` 表示固定计费周期，返回“每月 1 日重置”；下一次实际重置时间由 `reset_at` ISO 时间字段提供。

`main.py` 把同一组业务路由同时挂载到：

```text
/api/*       # 向后兼容
/api/v1/*    # 新客户端推荐
```

文档以下使用 `/api` 简写。不能再表述为“无 API 版本化”。

## 路由分组

| 前缀 | 主要职责 |
|---|---|
| `/api/auth` | 本地登录、注册、OAuth/OIDC |
| `/api/datasets` | 数据集、图片、标注、批处理、analytics 和 COCO 导出 |
| `/api/models` | 模型文件上传、列表和下载 |
| `/api/train`, `/api/jobs` | 仓库绑定、TrainingJob、固定 schema 原生控制、迁移、Agent claim/logs/metrics/finish、checkpoint |
| `/api/task-*`, `/api/pipelines` | TrainStudio 模板、TaskSpec、preview/dry-run 和 Job 创建 |
| `/api/compute` | Provider readiness、会话、Mock 账户/幂等开发账变、AutoDL/ModelArts/PAI submit 与生命周期 |
| `/api/model` | 模型图校验和线性 DSL→PyTorch；不是模型文件 API |
| `/api/media` | 本地文件媒体 token |
| `/api/copilot` | Copilot 会话、流式响应、审批和 LLM 状态 |
| `/api/agent` | 实验性 WAVE Agent 会话、消息、提案和状态 |
| `/api/agent/executor` | Executor register/heartbeat/poll/result/devices/gpu-info/health |
| `/api/workspaces` | 工作区、成员、用量、回收站、API Key 等 |
| `/api/workspaces/{workspace_slug}/projects` | 项目、文件夹和版本 |
| `/api/workspaces/{workspace_slug}/teams`, `/roles` | 团队、项目权限和自定义角色 |
| `/api/workflows` | 保存、软删除、运行、单步调试和验证 |
| `/api/marketplace` | 市场资源、收藏、主题和回复 |
| `/api/deploy` | ONNX 服务、API Key、真实服务级 inference，以及云/STS 辅助契约 |

全量列表和 schema 通过运行中的 `/docs` / OpenAPI 查看。

## 身份与授权

- 登录后使用 Bearer JWT；workspace/project/设备等资源在后端按当前用户校验。
- OAuth/OIDC 是可选入口，具体 Provider 见 [integrations.md](integrations.md)。
- `WAVE_PRODUCTION=true` 时，默认 JWT secret、`*` CORS 和 SQLite 会阻止启动。
- 上传大小、登录失败锁定和速率限制已存在。
- 当前 limiter 是进程内存实现，多 worker/多实例下不是共享限流。
- 普通查询和 POST/PUT/PATCH 写操作分开计数，并按客户端与接口路径隔离限流桶，避免某一页的请求阻断项目创建等其他功能；删除和停止操作仍使用严格限流桶。
- 路径级限流之外还有每客户端全局兜底，避免通过不断变化的 job/session ID 绕过限制；多实例生产环境仍应迁移到 Redis 等共享实现。

设备 Executor 当前仍复用普通用户 JWT，设备专用 token 未形成闭环；详见 [agent-executor-protocol.md](agent-executor-protocol.md)。

## 存储与数据

| 能力 | 当前行为 |
|---|---|
| 数据库 | SQLite / MySQL / PostgreSQL；生产模式拒绝 SQLite |
| 文件 | OBS 配置完整时使用 OBS，否则回退本地文件 |
| 本地媒体 | 使用媒体 token 访问，不直接暴露任意文件路径 |
| 模型服务 | 服务、API Key 和状态持久化；ONNX Runtime 进程内加载 |
| 系统日志 | 写入 DB 并在启动时执行保留期清理 |
| 备份 | 仓库已有备份脚本；定期执行和恢复演练仍属部署责任 |

OBS 临时访问兼容端点返回用户级 authenticated proxy 契约，校验 Job 归属并使用现有 Bearer Token 上传；它不签发也不回显 AK/SK。

## 训练执行

```text
TrainingJob queued
  → Training Agent claim
  → tools/wave_train.py
  → logs / metrics / finish / artifact
```

设置 `JOB_AGENT_SECRET` 且 `WAVE_TRAINING_AGENT_ENABLED=true` 后，lifespan worker 会自动认领本地任务并运行 runner。`agent_ingest_demo.py` 仍只是协议演示，不运行真实训练。

当前参数契约仍有缺口：TrainStudio 的部分字段位于 `config_json.task_spec`，而 worker 主要读取 `config_json` 顶层字段；未映射字段会回退到 `coco8.yaml` 和默认 runner 参数。端到端验收必须核对实际命令与页面配置一致。

生产缺口包括 TaskSpec 映射、可靠队列、多 worker 单例协调、取消/恢复、重试、超时、资源隔离和 artifact 完整性校验。

## 工作流与 DSL

- 工作流保存、验证、完整运行和单步调试 API 已实现。
- COCO 导出、训练、模型导出等部分 handler 已接真实逻辑。
- 其余 `_simulated` handler 返回模拟结果；调用成功不等于真实训练/部署完成。
- DSL→PyTorch 支持常见线性 `nn.Sequential` 子集；未知块降级为 stub，不支持任意 DAG。

## 云 Provider

- AutoDL：真实钱包、创建、训练、状态、artifact、关机/释放已验收。
- ModelArts：真实创建、状态/日志、停止、OBS artifact 和 BSS 钱包已验收。
- PAI：adapter 存在但配置字段映射不一致，尚未真实验收。

具体配置和关闭标准见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 在线推理

ONNX 服务路径具备持久化生命周期、服务级 API Key、CPU ONNX Runtime 和真实图片 inference。通用部署模块中仍存在固定结果占位端点；两者不能合并宣传。详见 [model-serving.md](model-serving.md)。

## 三类 Agent

| 名称 | 当前定位 |
|---|---|
| Copilot | 面向前端的对话、规划、审批和平台工具 |
| Training Agent | 本地训练 worker，不负责自然语言 |
| WAVE Agent / Executor | 实验性会话、提案和通用命令执行 POC |

Agent LLM 读取 `AGENT_LLM_API_KEY`，缺失时回退 `OPENAI_API_KEY`；旧文档中的 `Settings.llm_api_key` 错误已被修复。

## 生产注意事项

生产镜像使用 Gunicorn + 4 个 Uvicorn worker。上线前必须解决共享限流、lifespan 后台任务重复、可靠队列、TLS 实际证书、非 SQLite 数据库、备份恢复、监控告警和 PAI/Executor 风险。完整清单见 [production-readiness.md](production-readiness.md)。

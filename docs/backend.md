# 后端架构

本文描述 WAVE-cloud 后端的当前结构和安全边界。完成度与真实验收统一看 [project-progress.md](project-progress.md)，不要从路由/类是否存在推断功能已经生产可用。

## 关键入口

| 路径 | 职责 |
|---|---|
| `backend/app/main.py` | FastAPI、middleware、lifespan、路由装配、Socket.IO ASGI、`/health` |
| `backend/app/config.py` | Settings、生产安全校验、Provider/Agent 配置 |
| `backend/app/database.py` | SQLAlchemy engine/session、数据库连接参数 |
| `backend/app/models.py` / `backend/app/models/` | ORM 数据模型 |
| `backend/app/routers/` | HTTP API |
| `backend/app/services/` | 领域服务、Provider、存储、部署、Agent tool gateway |
| `backend/app/tasks/` | Training Agent / cloud job sync 等后台任务 |
| `backend/app/vela/` | WAVE Agent LLM、Skills、会话和 MCP runtime |
| `tools/wave_train.py` | 本地 detect / segment / classify 训练 runner |

生产/容器必须运行 `app.main:asgi_app`，这样 REST 与 Socket.IO 才在同一 ASGI 服务中。

## API 前缀

后端同时保留：

```text
/api/*      # 兼容路径
/api/v1/*   # 新客户端推荐路径
```

新代码优先 `/api/v1`。是否需要登录、workspace/project ownership、scope/tier 等权限，以具体 router/service 测试为准。

## 主要领域

```text
Auth / Workspaces / Projects
        ↓
Datasets / Annotation / Versions
        ↓
TrainingJob / ComputeSession / Artifacts
        ↓
Models / DeploymentServices / Workflows
        ↓
Agent / MCP / Audit
```

- 数据与标注：项目、dataset、image、annotation、version/export。
- 训练：TaskSpec/TrainingJob、Training Agent、本地 runner、AutoDL/ModelArts/PAI Provider。
- 模型：artifact 进入项目模型语义；ONNX 可发布到平台单机 Runtime。
- 工作流：编辑、校验、执行；部分 block 有真实 handler，部分仍是显式模拟。
- Agent：内置 `/agent` 与外部 MCP 共用固定 `AgentToolGateway`，不直接暴露数据库或任意 Shell。

## 数据库

开发可使用 SQLite；`WAVE_PRODUCTION=true` 时必须使用外部数据库。

非 SQLite 数据库有两类超时：

```dotenv
DATABASE_CONNECT_TIMEOUT_SECONDS=5
DATABASE_POOL_TIMEOUT_SECONDS=30
```

- connect timeout：driver 建立 TCP/认证连接的上限；MySQL/PyMySQL 和 PostgreSQL/psycopg 均显式设置。
- pool timeout：连接池没有可用连接时的等待上限。

`/health` 会执行 `SELECT 1`，因此数据库故障会使 health 失败。2026-08-24 公开环境数据库路径仍是生产阻塞项；源码 fail-fast 只负责快速失败，不能替代数据库运维修复。

## 存储

统一 storage key 语义：

```text
OBS configured → private OBS / presigned or backend proxy
otherwise      → DATA_DIR local files / scoped media access
```

本地存储适合开发和 WAVE-client；多实例 cloud 生产需要共享对象存储/卷。用户级 OBS 凭据由后端加密保存，AK/SK 不下发给前端。

## 训练

本地 Training Agent：

```text
queued TrainingJob
  → claim
  → materialize dataset
  → tools/wave_train.py
  → logs / metrics
  → best.pt / best.onnx / summaries
  → finish TrainingJob
```

当前 `wave_train.py` 主训练 task：`detect`、`segment`、`classify`。MOT tracking 是 detector + 独立 tracking 组合链，不是第四种统一训练 task。

云训练通过 Provider registry 统一 submit/status/stop。AutoDL 与 ModelArts 有真实最小闭环；PAI 仍只到 Adapter/代码层，详见 [cloud-compute-integration.md](cloud-compute-integration.md)。

## 在线模型服务

当前最完整的真实 serving 是平台内 **CPU ONNX Runtime**：

- DB 持久化 DeploymentService；
- service-level API Key 只显示明文一次，DB 保存摘要；
- 支持图片输入和常见分类/YOLO 输出；
- stop/start/restart/key rotation 有测试。

这不等于高可用多实例 GPU/Ascend Serving。详见 [model-serving.md](model-serving.md)。

## WAVE Agent / MCP

当前产品 Agent：

```text
/agent ─┐
        ├→ Skill Runtime → AgentToolGateway → policy → application services
MCP  ───┘
```

- 6 Skills、16 fixed tools。
- 没有 Shell、任意 Python、Docker、通用 Executor 或 secret read 工具。
- 训练/部署属于 Tier 2，先生成 proposal，再由登录网页人工批准；执行具有幂等保护。
- DeepSeek、盘古、OpenAI-compatible 配置隔离；configured/status 不等于真实连通。

历史 Executor 是关闭的高风险 POC，不属于当前 Agent/MCP 产品面。详见 [agent.md](agent.md)。

## 后台 worker 与生产边界

Web lifespan 中存在的后台任务不能直接视为分布式 worker。生产横向扩展前必须核对：

- 是否会被每个 Gunicorn worker 重复启动；
- job claim/lease 是否持久和幂等；
- cancel/retry/recovery 是否完整；
- rate limit 是否共享；
- artifact 是否原子可验证；
- 失败是否会泄露 Provider secret。

华为云 ECS 当前模板因此固定 1 个 Web worker。完整门禁见 [production-readiness.md](production-readiness.md)。

## 测试

```bash
cd backend
pytest tests/ -n auto --dist worksteal -q --tb=short
```

2026-08-24 release hardening 基线：`663 passed, 3 skipped`。这证明当前自动化回归，不等于所有第三方 Provider/设备都完成真实环境验收。

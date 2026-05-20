# WAVE-cloud 架构文档索引

面向 Agent 与维护者的**代码导航入口**。需求分析与排期文档（`requirements.md`、`plan.md`）尚未入库，架构说明以本目录为准。

## 项目定义

**WAVE-cloud** 是 Web 控制台 monorepo：React 19 + Vite（`frontend/`）+ FastAPI（`backend/`），面向数据集标注、模型文件、训练仓库绑定等能力，并预留华为 IAM/OIDC、OBS、GaussDB、CodeArts 集成位。

> **命名说明**：**WAVE** 为本产品定名，与 NIST ACVP（密码学验证标准）无关。仓库根 `scripts/mimo_cursor_proxy.py` 是 Cursor 开发辅助工具，**不属于**产品 API。

## Agent 推荐阅读顺序

| 顺序 | 文档 | 用时 |
|------|------|------|
| 1 | [architecture-overview.md](architecture-overview.md) | 系统边界、数据流、占位功能清单 |
| 2 | 按任务选读下方「常见任务」对应专题 | — |
| 3 | [configuration.md](configuration.md) | 改环境变量 / Docker 时 |
| 4 | [development-and-ci.md](development-and-ci.md) | 跑测试 / CI 时 |

## 文档地图

| 文档 | 内容 |
|------|------|
| [architecture-overview.md](architecture-overview.md) | 系统上下文、技术栈、已实现 vs stub |
| [backend.md](backend.md) | FastAPI 模块、路由表、响应约定、扩展指南 |
| [frontend.md](frontend.md) | 路由、API 客户端、Mock、页面映射 |
| [integrations.md](integrations.md) | OIDC、OBS、CodeArts、媒体 token |
| [configuration.md](configuration.md) | 环境变量分层、Settings 字段、Compose |
| [development-and-ci.md](development-and-ci.md) | 本地/Docker 启动、pytest、Vitest、CI 脚本 |
| [mimo-proxy.md](mimo-proxy.md) | MiMo Cursor 代理（独立工具） |
| [deploy-network.md](deploy-network.md) | 远程无法访问 `:5000` 的网络排查 |
| [agent-executor-protocol.md](agent-executor-protocol.md) | 本地 Executor 与云端通信协议 |

## 常见任务 → 读哪篇 → 改哪里

| 任务 | 先读 | 主要代码路径 |
|------|------|----------------|
| 改登录 / 华为 IAM | [integrations.md](integrations.md) | `backend/app/routers/auth.py`, `backend/app/services/oidc.py` |
| 改数据集 / 标注 API | [backend.md](backend.md), [integrations.md](integrations.md) | `backend/app/routers/datasets.py` |
| 改图片上传 / 存储 | [integrations.md](integrations.md) | `backend/app/services/obs.py`, `backend/app/storage_local.py` |
| 改前端页面或路由 | [frontend.md](frontend.md) | `frontend/src/App.tsx`, `frontend/src/pages/` |
| 改前端 API 调用 | [frontend.md](frontend.md) | `frontend/src/api/` |
| 无后端只看 UI | [frontend.md](frontend.md) | `VITE_USE_MOCK=true`, `frontend/src/mocks/mockApi.ts` |
| 新增后端路由 | [backend.md](backend.md) | `backend/app/routers/`, `backend/app/main.py` |
| 查环境变量 | [configuration.md](configuration.md) | `.env.example`, `backend/app/config.py` |
| 区分占位 API | [architecture-overview.md](architecture-overview.md) | `jobs.py`, `editor.py`, datasets `format=coco` |
| Cursor + MiMo | [mimo-proxy.md](mimo-proxy.md) | `scripts/mimo_cursor_proxy.py` |
| 服务器 API 不可达 | [deploy-network.md](deploy-network.md) | `docker-compose.yml`, 防火墙 |
| 改 ORM 模型 / 数据库 | [backend.md](backend.md) | `backend/app/db_models.py`, `backend/app/database.py` |
| 改认证 / JWT 逻辑 | [backend.md](backend.md) | `backend/app/auth_utils.py`, `backend/app/dependencies.py` |
| WAVE Agent / LangGraph | [backend.md](backend.md), [agent-executor-protocol.md](agent-executor-protocol.md) | `backend/app/agent/`, `/api/agent/*` |
| 本地 Executor 对接 | [agent-executor-protocol.md](agent-executor-protocol.md) | Socket.IO `executor_*` 事件 |
| 改前端状态管理 | [frontend.md](frontend.md) | `frontend/src/stores/connectionStore.ts` |
| 改 Socket.IO 推送 | [frontend.md](frontend.md) | `frontend/src/socket/socketClient.ts` |
| 跑本地测试 | [development-and-ci.md](development-and-ci.md) | `backend/tests/`, `frontend/tests/` |
| 改 CI 流水线 | [development-and-ci.md](development-and-ci.md) | `.github/workflows/ci.yml`, `scripts/ci-local.*` |
| 切换数据库 | [configuration.md](configuration.md) | `DATABASE_URL`, `backend/app/config.py` |
| 配置 OBS 存储 | [integrations.md](integrations.md) | `HW_AK`, `HW_SK`, `OBS_BUCKET` |

## 仓库关键路径（速查）

| 路径 | 用途 |
|------|------|
| `backend/app/main.py` | FastAPI 入口、路由挂载 |
| `backend/app/config.py` | 后端 Settings |
| `backend/app/db_models.py` | ORM 模型 |
| `frontend/src/App.tsx` | 前端路由表 |
| `frontend/src/api/client.ts` | Axios + JWT 拦截器 |
| `docker-compose.yml` | API + Web 开发编排 |
| `.env.example` | 环境变量模板 |
| `.github/workflows/ci.yml` | GitHub Actions CI |

## 运行入口（极简）

```bash
cp .env.example .env
docker compose up --build
# 前端 http://127.0.0.1:5173  后端 http://127.0.0.1:5000/health
```

详见 [development-and-ci.md](development-and-ci.md) 与仓库根 [README.md](../README.md)。

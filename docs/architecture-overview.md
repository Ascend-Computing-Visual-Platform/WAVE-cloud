# 系统架构总览

## Scope

- **覆盖**：monorepo 组成、请求数据流、技术栈、已实现能力与占位（stub）边界。
- **不覆盖**：各模块实现细节（见 [backend.md](backend.md)、[frontend.md](frontend.md)、[integrations.md](integrations.md)）。

## Key paths

| 路径 | 用途 |
|------|------|
| `backend/app/main.py` | API 应用与 `/api` 路由挂载 |
| `frontend/src/App.tsx` | 前端路由 |
| `frontend/vite.config.ts` | 开发代理 `/api` → 后端 |
| `docker-compose.yml` | 容器编排 |
| `scripts/mimo_cursor_proxy.py` | 独立 MiMo 代理（非产品） |

## When to read

- 首次接触仓库、需要判断「功能是否已接真实后端」时。
- 规划跨前后端改动前，确认组件边界。

---

## 系统上下文

```mermaid
flowchart LR
  subgraph client [Browser]
    UI[React SPA]
  end
  subgraph dev [Dev / Docker]
    Vite[Vite :5173]
    API[FastAPI :5000]
  end
  subgraph agent [WAVE Agent]
    Graph[LangGraph]
    Tools[32 Tools]
    Graph --> Tools
  end
  subgraph data [Persistence]
    DB[(SQLite / GaussDB)]
    OBS[Huawei OBS optional]
    LocalFS[backend/data/files]
  end
  subgraph external [External optional]
    IAM[Huawei IAM OIDC]
    CodeArts[CodeArts API]
  end
<<<<<<< Updated upstream
  UI --> Vite
  Vite -->|proxy /api| API
=======
  subgraph local [Local Executor]
    Exec[Python/Node Executor]
  end
    UI --> Vite
  Vite -->|proxy /api, /socket.io| API
>>>>>>> Stashed changes
  API --> DB
  API --> OBS
  API --> LocalFS
  API --> IAM
  API --> CodeArts
  API --> Graph
  Exec -->|Socket.IO| API
```

## 目录职责

| 目录 | 职责 |
|------|------|
| `frontend/` | React 19 + TypeScript + Vite + Tailwind；控制台 UI |
| `backend/` | FastAPI + SQLAlchemy；REST API、华为集成、**WAVE Agent** |
| `docs/` | 架构与运维文档（本套） |
| `scripts/` | CI 本地脚本、**MiMo Cursor 代理**（与产品解耦） |
| `.github/workflows/` | PR/push CI |

根目录还包含：`requirements.txt`、`pyproject.toml`（pytest）、`docker-compose.yml`、`.env.example`。

## 技术栈

| 层 | 技术 |
|----|------|
| 前端 | React 19, Vite 6, TypeScript, Tailwind 4, React Router, Axios, xyflow（图编辑） |
<<<<<<< Updated upstream
| 后端 | FastAPI, SQLAlchemy 2, Pydantic Settings, python-jose, passlib, httpx |
=======
| 后端 | FastAPI, SQLAlchemy 2, python-socketio, Pydantic Settings, python-jose, passlib, httpx |
| Agent | LangGraph, LangChain Core（工具函数、状态图、审批中断） |
>>>>>>> Stashed changes
| 数据库 | 默认 SQLite；支持 MySQL（pymysql）、PostgreSQL（psycopg） |
| 对象存储 | 华为 OBS（可选）；未配置则用 `backend/data/files` |
| 认证 | 本地账号 + JWT；华为 OIDC（可选）；演示模式 `HUAWEI_IAM_DEMO` |
| 容器 | Docker Compose：`api` + `web` 开发镜像 |

## 请求数据流（开发环境）

```mermaid
flowchart LR
    subgraph Browser
        UI[React SPA]
    end
    subgraph Vite["Vite :5173"]
        Proxy[Proxy /api]
    end
    subgraph FastAPI["FastAPI :5000"]
        Auth[Auth]
        Biz[Business]
        Media[Media]
    end
    subgraph Storage
        DB[(SQLite/GaussDB)]
        OBS[Huawei OBS]
        FS[Local FS]
    end

    UI -->|"/api/*"| Proxy
    Proxy -->|forward| Auth
    Proxy -->|forward| Biz
    Proxy -->|forward| Media
    Auth --> DB
    Biz --> DB
    Biz --> OBS
    Biz --> FS
    Media --> FS
    Media --> OBS
```

1. 浏览器访问 `http://127.0.0.1:5173`。
2. 前端请求 `baseURL` 默认为 `/api`（见 `frontend/src/api/client.ts`）。
3. Vite 将 `/api`、`/socket.io` 代理到 `VITE_DEV_PROXY_TARGET`（默认 `http://127.0.0.1:5000`；Docker 内为 `http://api:5000`）。
4. FastAPI 处理业务；需登录的接口校验 `Authorization: Bearer <JWT>`。
5. 图片/模型文件：优先 OBS 预签名 URL；否则走 `/api/media/*?tk=` 媒体令牌。

### 存储策略

| 场景 | 上传目标 | 访问方式 |
|------|----------|----------|
| OBS 已配置（`HW_AK` + `HW_SK` + `OBS_BUCKET`） | 华为 OBS | HTTPS 预签名 URL（有效期 24h） |
| OBS 未配置 | `backend/data/files/` | `/api/media/*?tk=` 媒体 JWT |

`storage_local.py` 提供防路径穿越的本地存储；`obs.py` 提供 OBS 预签名和直传。

## 已实现 vs 占位（stub）

### 已实现（有真实 DB / 存储逻辑）

| 能力 | API 前缀 |
|------|----------|
| 本地注册/登录 | `/api/auth` |
| 获取当前用户信息 | `GET /api/auth/me` |
| 华为 OIDC 登录（配置后） | `/api/auth/huawei/*` |
| 数据集 CRUD、图片上传、标注任务 | `/api/datasets` |
| 模型文件列表/上传/下载预签名 | `/api/models` |
| CodeArts 仓库绑定与元数据（可 stub 元数据） | `/api/train` |
<<<<<<< Updated upstream
=======
| 训练任务 CRUD、迁移、Agent 上报 | `/api/jobs` |
| Socket.IO 训练监控推送 | `app/realtime.py` + `asgi_app` |
| **WAVE Agent（LangGraph）** | `/api/agent/*` |
| **本地 Executor 注册与命令分发** | Socket.IO `executor_*` |
| **审批提案 CRUD** | `/api/agent/proposals` |
>>>>>>> Stashed changes
| 本地媒体代理 | `/api/media` |
| 健康检查 | `GET /health` |

### 占位或部分实现

| 能力 | 说明 | 代码 |
|------|------|------|
| 训练作业列表/迁移 | 固定示例数据，无调度 | `backend/app/routers/jobs.py` |
| DSL → PyTorch | 返回固定 stub 代码 | `backend/app/routers/editor.py` → `/api/model/dsl/translate` |
| 工作流校验 | 仅校验边是否指向存在节点 | `/api/model/workflow/validate` |
| COCO 导出 | `format=coco` 返回带 `stub: true` 的结构 | `datasets.py` `export_annotations` |
| 真实云训练流水线 | 未接入 | — |
| Socket.IO 实时推送 | 前端有 client，后端未实现对应服务 | `frontend/src/socket/socketClient.ts` |

> **路由易错点**：图编辑器 API 前缀是 **`/api/model`**（单数），模型文件 API 是 **`/api/models`**（复数）。

## 与外部系统关系

| 系统 | 产品后端 | 说明 |
|------|----------|------|
| 华为 IAM / OIDC | 是 | 可选；见 [integrations.md](integrations.md) |
| 华为 OBS | 是（可选） | 未配置则本地文件 |
| CodeArts | 是（可选） | 无 token 时返回 stub 元数据 |
| GaussDB / RDS | 是 | 经 `DATABASE_URL` |
| MiMo（小米 API） | **否** | 仅 `scripts/mimo_cursor_proxy.py` |
| NIST ACVP | **否** | 与 WAVE 产品命名无关 |

## 相关文档

- [backend.md](backend.md) — API 与模块结构
- [frontend.md](frontend.md) — 页面与 API 客户端
- [integrations.md](integrations.md) — 华为云与媒体访问
- [configuration.md](configuration.md) — 环境变量
- [mimo-proxy.md](mimo-proxy.md) — 开发机代理工具

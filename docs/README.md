# WAVE-cloud 架构文档索引

面向 Agent 与维护者的**代码导航入口**。需求分析（`requirements.md`）规划中；架构说明以本目录为准。

## 项目定义

**WAVE-cloud** 是「端云一体化低代码 AI 工作站」的 Web 控制台 monorepo：React 19 + Vite（`frontend/`）+ FastAPI（`backend/`），面向数据集标注、低代码构图、训练监控与任务迁移，并集成华为 IAM/OIDC、OBS、GaussDB、CodeArts 等能力。愿景与进度见 [project-progress.md](project-progress.md)。

**命名约定**：产品展示名（UI、浏览器标题）为 **WAVE**；工程/文档/包名为 **WAVE-cloud**，Git 仓库目录为 `wave-cloud`。

## Agent 推荐阅读顺序

| 顺序 | 文档 | 用时 |
|------|------|------|
| 1 | [project-progress.md](project-progress.md) | **愿景 vs 当前进度**（四层、四流、攻坚点） |
| 2 | [members.md](members.md) | **成员对照、角色分工、贡献统计口径** |
| 3 | [architecture-overview.md](architecture-overview.md) | 系统边界、数据流、占位功能清单 |
| 4 | [copilot.md](copilot.md)（若做 AI 编排 / 审批） | Copilot 与 Training Agent 区分、LangGraph 流 |
| 5 | 按任务选读下方「常见任务」对应专题 | — |
| 6 | [configuration.md](configuration.md) | 改环境变量 / Docker 时 |
| 7 | [development-and-ci.md](development-and-ci.md) | 跑测试 / CI 时 |

## 文档地图

| 文档 | 内容 |
|------|------|
| [project-progress.md](project-progress.md) | 端云一体化愿景与实现进度对照 |
| [members.md](members.md) | 8 人成员对照表、真实姓名、项目角色、核心职责、贡献统计建议 |
| [architecture-overview.md](architecture-overview.md) | 系统上下文、技术栈、已实现 vs stub |
| [backend.md](backend.md) | FastAPI 模块、路由表、响应约定、扩展指南 |
| [frontend.md](frontend.md) | 路由、API 客户端、Mock、页面映射 |
| [ui.md](ui.md) | M3 设计规范、滚动条、CodeMirror 嵌入注意点 |
| [integrations.md](integrations.md) | OIDC、OBS、CodeArts、媒体 token |
| [backend-b-cloud.md](backend-b-cloud.md) | 后端 B 华为云接入交付、OBS 开通、ModelArts/SWR/FunctionGraph 边界 |
| [configuration.md](configuration.md) | 环境变量分层、Settings 字段、Compose |
| [development-and-ci.md](development-and-ci.md) | 本地/Docker 启动、pytest、Vitest、CI、前端无障碍 ESLint |
| [ascend-310-poc.md](ascend-310-poc.md) | Atlas 200I DK A2 / Ascend 310B4 模型兼容性 POC、ATC 转换、OM 推理性能 |
| [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md) | 8 类视觉模型昇腾 310 可行性验证汇总，覆盖检测、分类、跟踪和分割 |
| [train-studio.md](train-studio.md) | 低代码训练配置页面、YOLO 数据集校验、Pipeline Preview、创建训练任务、Provider dry-run、模拟算力市场/余额/开机与 Docker/Conda 本地 runner |
| [deploy-network.md](deploy-network.md) | 远程无法访问 `:5000` 的网络排查 |
| [copilot.md](copilot.md) | LangGraph Copilot 助手、审批流、Tool、联调 |
| [tenant-tiers.md](tenant-tiers.md) | Standard / Business 租户分级、TierGateway、402/403 API |

## 常见任务 → 读哪篇 → 改哪里

| 任务 | 先读 | 主要代码路径 |
|------|------|----------------|
| 查成员真实姓名 / 角色分工 / 贡献统计口径 | [members.md](members.md) | `docs/members.md` |
| 改登录 / 华为 IAM | [integrations.md](integrations.md) | `backend/app/routers/auth.py`, `backend/app/services/oidc.py` |
| 改数据集 / 标注 API | [backend.md](backend.md), [integrations.md](integrations.md) | `backend/app/routers/datasets.py` |
| 改图片上传 / 存储 | [integrations.md](integrations.md) | `backend/app/services/obs.py`, `backend/app/storage_local.py` |
| 改前端页面或路由 | [frontend.md](frontend.md), [ui.md](ui.md) | `frontend/src/App.tsx`, `frontend/src/pages/` |
| 改前端中文文案 / i18n | [frontend.md](frontend.md) § 国际化 | `frontend/src/i18n/`, 各页 `useTranslation` |
| 改工作区/项目/工作流 | [frontend.md](frontend.md), [backend.md](backend.md), [workflows-block-source-index.md](workflows-block-source-index.md) | `api/workspaces.ts`, `api/projects.ts`, `workflowBlockSourcePaths.ts`, `WorkflowEditorPage.tsx`, `routers/workspaces.py` 等 |
| 对照本周任务与里程碑 | [project-progress.md](project-progress.md) | 进度对照表 |
| 改前端 API 调用 | [frontend.md](frontend.md) | `frontend/src/api/` |
| 无后端只看 UI | [frontend.md](frontend.md) | `VITE_USE_MOCK=true`, `frontend/src/mocks/mockApi.ts` |
| 新增后端路由 | [backend.md](backend.md) | `backend/app/routers/`, `backend/app/main.py` |
| 查环境变量 | [configuration.md](configuration.md) | `.env.example`, `backend/app/config.py` |
| 区分占位 API | [architecture-overview.md](architecture-overview.md) | `editor.py`, datasets `format=coco` |
| 训练任务 / 迁移 | [backend.md](backend.md) | `backend/app/routers/jobs.py`, `db_models.TrainingJob` |
| 低代码训练配置 / Pipeline Preview / dry-run / 创建训练任务 / 模拟算力市场 | [train-studio.md](train-studio.md) | `backend/app/routers/task_specs.py`, `backend/app/routers/pipelines.py`, `backend/app/routers/compute.py`, `backend/app/services/compute_market.py`, `backend/app/models/compute.py`, `frontend/src/pages/TrainStudio/`, `tools/wave_train.py`, `scripts/run-local-gpu-train*.ps1` |
| Ascend 310 模型验证 / ATC 转 OM | [ascend-310-poc.md](ascend-310-poc.md) | `tools/atlas_*`, `artifacts/atlas_*/RESULTS.md` |
| Agent 上报 / 监控联调 | [backend.md](backend.md), [development-and-ci.md](development-and-ci.md) | `JOB_AGENT_SECRET`, `scripts/agent_ingest_demo.py` |
| Copilot 一句话训练 / 审批 | [copilot.md](copilot.md) | `backend/app/copilot/`, `frontend/src/pages/Copilot.tsx` |
| 服务器 API 不可达 | [deploy-network.md](deploy-network.md) | `docker-compose.yml`, 防火墙 |
| 改 ORM 模型 / 数据库 | [backend.md](backend.md) | `backend/app/db_models.py`, `backend/alembic/` |
| 工作区 / 团队 / 项目权限 | [backend.md](backend.md), [tenant-tiers.md](tenant-tiers.md) | `permission_resolver.py`, `workspace_tier.py`, `routers/workspaces.py` |
| 改认证 / JWT 逻辑 | [backend.md](backend.md) | `backend/app/auth_utils.py`, `backend/app/dependencies.py` |
| 改前端状态管理 | [frontend.md](frontend.md) | `frontend/src/stores/connectionStore.ts` |
| 改 Socket.IO 推送 | [backend.md](backend.md), [frontend.md](frontend.md) | `app/realtime.py`, `frontend/src/socket/socketClient.ts` |
| 跑本地测试 | [development-and-ci.md](development-and-ci.md) | `backend/tests/`, `frontend/tests/` |
| 前端无障碍 ESLint | [development-and-ci.md](development-and-ci.md) § pre-commit | `frontend/eslint.config.js`, `eslint-plugin-jsx-a11y` |
| 改 CI 流水线 | [development-and-ci.md](development-and-ci.md) | `.github/workflows/ci.yml`, `scripts/ci-local.*` |
| 切换数据库 | [configuration.md](configuration.md) | `DATABASE_URL`, `backend/app/config.py` |
| 配置 OBS 存储 | [integrations.md](integrations.md) | `HW_AK`, `HW_SK`, `OBS_URL` |
| 后端 B 云服务交付 | [backend-b-cloud.md](backend-b-cloud.md) | OBS、ModelArts、SWR、FunctionGraph |

## 仓库关键路径（速查）

| 路径 | 用途 |
|------|------|
| `backend/app/main.py` | FastAPI + `asgi_app`（Socket.IO） |
| `backend/app/realtime.py` | Socket.IO 广播 |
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

# WAVE-cloud 文档索引

本目录记录 WAVE-cloud 的当前实现、功能边界和开发约定。阅读时以代码和测试为最终依据；[project-progress.md](project-progress.md) 是进度摘要，不替代各模块的 API 契约。

状态用语统一为：

- **已实现**：代码路径存在，并有测试、构建或实际产物证据。
- **部分实现**：控制面、预检、模拟或人工脚本可用，执行链路尚未闭环。
- **设计中**：只有协议、方案、占位接口或未接入模块。

## 推荐阅读顺序

| 顺序 | 文档 | 用途 |
|---:|---|---|
| 1 | [project-progress.md](project-progress.md) | 先看项目现状、已验证能力与关键缺口 |
| 2 | [architecture-overview.md](architecture-overview.md) | 理解系统边界、数据流和 stub |
| 3 | [frontend.md](frontend.md) / [backend.md](backend.md) | 查页面、路由、API 与数据模型 |
| 4 | [development-and-ci.md](development-and-ci.md) | 启动、测试、CI 与联调 |
| 5 | 对应功能专题 | 深入具体模块与验收边界 |

## 文档地图

### 项目与架构

| 文档 | 内容 |
|---|---|
| [project-progress.md](project-progress.md) | 愿景、当前进度、验证证据、风险与下一步 |
| [architecture-overview.md](architecture-overview.md) | 系统上下文、请求流、已实现与占位能力 |
| [members.md](members.md) | 8 人成员、角色与贡献统计口径 |

### 前后端与工程

| 文档 | 内容 |
|---|---|
| [frontend.md](frontend.md) | 前端路由、API 客户端、页面与组件结构 |
| [backend.md](backend.md) | FastAPI 路由、端点、数据模型与实时通信 |
| [configuration.md](configuration.md) | 环境变量、Settings、Compose 与前端配置 |
| [development-and-ci.md](development-and-ci.md) | 本地/Docker 启动、测试、CI、pre-commit |
| [deploy-network.md](deploy-network.md) | 远程访问与端口排查 |

### 产品能力

| 文档 | 内容 |
|---|---|
| [train-studio.md](train-studio.md) | 训练任务规格、Pipeline、dry-run、算力市场与本地 runner |
| [cloud-compute-integration.md](cloud-compute-integration.md) | AutoDL、ModelArts、PAI 的真实接入现状和验收标准 |
| [copilot.md](copilot.md) | 已有 Copilot 会话、LangGraph、审批与工具链 |
| [agent-executor-protocol.md](agent-executor-protocol.md) | 实验性 WAVE Agent / Executor 的当前实现与目标协议 |
| [marketplace-community.md](marketplace-community.md) | 资源市场和社区 MVP |
| [tenant-tiers.md](tenant-tiers.md) | Standard / Business 档位与策略网关 |
| [workflows-block-source-index.md](workflows-block-source-index.md) | 工作流块到源码的映射 |

### 云、设备与界面规范

| 文档 | 内容 |
|---|---|
| [integrations.md](integrations.md) | OIDC、OBS、CodeArts、媒体访问与训练上报 |
| [backend-b-cloud.md](backend-b-cloud.md) | 后端 B 的华为云交付与后续边界 |
| [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md) | Ascend 310 八类视觉模型/算法可行性验证 |
| [ui.md](ui.md) | Material Design 3 组件与样式规范 |
| [MOBILE_GUIDE.md](MOBILE_GUIDE.md) | 移动端布局与响应式约定 |

## 常见任务索引

| 任务 | 先读 | 主要代码 |
|---|---|---|
| 核对项目进度 | [project-progress.md](project-progress.md) | Git、测试、实际路由与产物 |
| 改前端页面或路由 | [frontend.md](frontend.md), [ui.md](ui.md) | `frontend/src/App.tsx`, `frontend/src/pages/` |
| 新增后端 API | [backend.md](backend.md) | `backend/app/routers/`, `backend/app/main.py` |
| 配置环境变量 | [configuration.md](configuration.md) | `.env.example`, `backend/app/config.py` |
| 训练配置与本地 GPU | [train-studio.md](train-studio.md) | `frontend/src/pages/TrainStudio/`, `tools/wave_train.py` |
| 接 AutoDL / ModelArts / PAI | [cloud-compute-integration.md](cloud-compute-integration.md) | `backend/app/services/compute_providers/` |
| 训练任务领取、指标与日志 | [backend.md](backend.md), [development-and-ci.md](development-and-ci.md) | `routers/jobs.py`, `agent_ingest_demo.py` |
| Copilot 对话与审批 | [copilot.md](copilot.md) | `backend/app/copilot/`, `frontend/src/pages/Copilot.tsx` |
| 实验性 Agent / Executor | [agent-executor-protocol.md](agent-executor-protocol.md) | `backend/app/agent/`, `app/realtime.py` |
| 资源市场与社区 | [marketplace-community.md](marketplace-community.md) | `routers/marketplace.py`, `pages/Marketplace/` |
| Ascend 310 验证 | [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md) | `tools/atlas_*`, `artifacts/atlas_*/RESULTS.md` |
| 工作流块定位 | [workflows-block-source-index.md](workflows-block-source-index.md) | `frontend/src/pages/Workflows/` |

## 极简运行入口

```powershell
docker compose up --build
```

- 前端：`http://127.0.0.1:5173`
- 后端健康检查：`http://127.0.0.1:5000/health`

完整命令见 [development-and-ci.md](development-and-ci.md)。

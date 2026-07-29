# WAVE-cloud 文档索引

本目录描述 WAVE-cloud 的当前实现、功能边界和开发约定。文档默认以 **`dev` 分支已提交代码**为审阅基线；`main` 在合并前可能滞后。代码、测试和可复现产物优先于文档描述。

## 文档职责

为避免同一结论在多份文档中反复出现并逐渐失真，各文档按以下规则维护：

- [project-progress.md](project-progress.md) 是**唯一的项目进度事实源**，集中维护已实现、部分实现、未闭环能力和近期优先级。
- [architecture-overview.md](architecture-overview.md) 只说明系统组成、边界和主要数据流，不复制完整进度矩阵。
- [frontend.md](frontend.md) 与 [backend.md](backend.md) 只维护当前路由、模块和实现契约。
- 专题文档只维护本专题的配置、操作和验收标准；项目级状态统一链接回 `project-progress.md`。
- 精确 API 以 FastAPI OpenAPI、路由源码和测试为准，文档不再维护容易过期的全量端点抄录。

状态用语统一为：

- **已实现**：代码入口存在，并有测试、构建或实际产物证据。
- **部分实现**：页面、控制面、预检、模拟或人工脚本可用，但自动执行链路尚未闭环。
- **未闭环**：仅有设计、占位实现，或关键入口/鉴权/执行环节不可用。

## 推荐阅读顺序

| 顺序 | 文档 | 用途 |
|---:|---|---|
| 1 | [project-progress.md](project-progress.md) | 当前可用能力、边界和下一步 |
| 2 | [architecture-overview.md](architecture-overview.md) | 系统组成、数据流和三类 Agent 边界 |
| 3 | [frontend.md](frontend.md) / [backend.md](backend.md) | 页面路由、后端模块和接口前缀 |
| 4 | [development-and-ci.md](development-and-ci.md) | 启动、测试、CI 和部署入口 |
| 5 | 对应专题文档 | 训练、云算力、外部集成、UI 等细节 |

## 文档地图

### 项目与架构

| 文档 | 内容 |
|---|---|
| [project-progress.md](project-progress.md) | 项目级能力矩阵、真实边界、风险和优先级 |
| [architecture-overview.md](architecture-overview.md) | 系统上下文、组件职责和关键数据流 |
| [members.md](members.md) | 成员、角色与贡献统计口径 |

### 前后端与工程

| 文档 | 内容 |
|---|---|
| [frontend.md](frontend.md) | 前端技术栈、当前路由、页面模块和已知入口缺口 |
| [backend.md](backend.md) | FastAPI 模块、路由前缀、数据模型和执行边界 |
| [configuration.md](configuration.md) | `.env` 分层、后端 Settings、Vite 和 Provider 配置 |
| [development-and-ci.md](development-and-ci.md) | 本地/Docker 启动、测试、CI 和生产部署 |
| [deploy-network.md](deploy-network.md) | 远程访问与端口排查 |
| [cce-swr-deploy-guide.md](cce-swr-deploy-guide.md) | 华为云 CCE / SWR 低成本部署、从本地开发切换到云端测试、登录恢复、镜像推送、外部访问和省钱释放流程 |

### 产品能力

| 文档 | 内容 |
|---|---|
| [train-studio.md](train-studio.md) | 项目训练页、任务规格、Pipeline、任务创建和本地 runner |
| [cloud-compute-integration.md](cloud-compute-integration.md) | AutoDL、ModelArts、PAI 的真实接入边界与验收标准 |
| [modelarts-live-operations.md](modelarts-live-operations.md) | ModelArts create/status/log/terminate 与 OBS 产物回写操作 |
| [copilot.md](copilot.md) | 已接前端的 Copilot 会话、LangGraph、审批和工具链 |
| [agent-executor-protocol.md](agent-executor-protocol.md) | 实验性 WAVE Agent / Executor 服务端协议与安全缺口 |
| [marketplace-community.md](marketplace-community.md) | 资源市场和社区 MVP |
| [tenant-tiers.md](tenant-tiers.md) | Standard / Business 档位与策略网关 |
| [workflows-block-source-index.md](workflows-block-source-index.md) | 工作流块到源码的映射和 GitHub 跳转配置 |

### 云、设备与界面规范

| 文档 | 内容 |
|---|---|
| [integrations.md](integrations.md) | OAuth、OBS、本地媒体、CodeArts 和训练上报集成 |
| [backend-b-cloud.md](backend-b-cloud.md) | 华为云专项：OBS、checkpoint、STS、ModelArts/SWR 边界 |
| [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md) | Ascend 310 八类视觉模型/算法工程可行性证据 |
| [ui.md](ui.md) | Material Design 3 组件与样式规范 |
| [MOBILE_GUIDE.md](MOBILE_GUIDE.md) | 移动端布局和响应式约定 |

## 常见任务索引

| 任务 | 先读 | 主要代码 |
|---|---|---|
| 核对项目进度 | [project-progress.md](project-progress.md) | `frontend/src/App.tsx`、`backend/app/main.py`、测试和产物 |
| 改前端页面或路由 | [frontend.md](frontend.md), [ui.md](ui.md) | `frontend/src/App.tsx`, `frontend/src/pages/` |
| 新增后端 API | [backend.md](backend.md) | `backend/app/routers/`, `backend/app/main.py` |
| 配置环境变量 | [configuration.md](configuration.md) | `.env.example`, `backend/app/config.py` |
| 训练配置与本地 GPU | [train-studio.md](train-studio.md) | `frontend/src/pages/TrainStudio/`, `tools/wave_train.py` |
| 接 AutoDL / ModelArts / PAI | [cloud-compute-integration.md](cloud-compute-integration.md) | `backend/app/services/compute_providers/` |
| 训练任务领取、指标与日志 | [backend.md](backend.md) | `routers/jobs.py`, `backend/scripts/agent_ingest_demo.py` |
| Copilot 对话与审批 | [copilot.md](copilot.md) | `backend/app/copilot/`, `frontend/src/pages/Copilot/` |
| 实验性 Agent / Executor | [agent-executor-protocol.md](agent-executor-protocol.md) | `backend/app/agent/`, `backend/app/realtime.py` |
| 资源市场与社区 | [marketplace-community.md](marketplace-community.md) | `routers/marketplace.py`, `pages/Marketplace/` |
| Ascend 310 验证 | [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md) | `tools/atlas_*`, `artifacts/atlas_*` |
| 工作流块定位 | [workflows-block-source-index.md](workflows-block-source-index.md) | `frontend/src/pages/Workflows/` |
| 本地开发者配置 CCE/SWR/OBS | [cce-swr-deploy-guide.md](cce-swr-deploy-guide.md) | `k8s/`, `backend/Dockerfile`, `frontend/Dockerfile` |

## 维护检查清单

修改功能时至少同步检查：

1. 用户入口是否已在 `frontend/src/App.tsx` 注册。
2. 后端路由是否已在 `backend/app/main.py` 挂载。
3. 页面存在、API 存在和真实执行闭环应分别描述，不能互相替代。
4. 模拟价格、模拟余额、stub handler 和 POC 产物必须明确标注。
5. 新增、重命名或删除 Markdown 后，更新本索引和相关文档链接。

## 极简运行入口

```powershell
docker compose up --build
```

- 前端：`http://127.0.0.1:5173`
- 后端健康检查：`http://127.0.0.1:5000/health`

完整命令见 [development-and-ci.md](development-and-ci.md)。

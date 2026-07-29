# WAVE-cloud 文档索引

本目录描述 WAVE-cloud 的当前实现、功能边界和工程约定。默认以 **`dev` 分支已提交代码**为基线；代码、测试、真实环境验收和可复核产物优先于文档描述。

## 文档职责

为避免同一结论在多份文档中反复出现并逐渐失真：

- [project-progress.md](project-progress.md) 是**唯一的项目进度事实源**，集中维护已实现、部分实现、未闭环能力和近期优先级。
- [production-readiness.md](production-readiness.md) 只维护生产门槛、风险和上线验收，不重复产品功能矩阵。
- [architecture-overview.md](architecture-overview.md) 只说明系统组成、边界和主要数据流。
- [frontend.md](frontend.md) 与 [backend.md](backend.md) 只维护当前路由、模块和实现契约。
- 专题文档只维护本专题的配置、操作、限制和验收；项目级状态链接回 `project-progress.md`。
- 精确 API 以 FastAPI OpenAPI、路由源码和测试为准，不在 Markdown 中复制易过期的全量端点清单。
- 带日期的交付简报属于历史快照，不得作为当前状态依据。

状态用语统一为：

| 用语 | 判定 |
|---|---|
| 已实现 | 入口和执行实现存在，并有测试、真实请求或实际产物证据 |
| 部分实现 | 控制面、适配器或部分真实路径可用，但仍有模拟、配置、可靠性或验收缺口 |
| 未闭环 | 仅有设计/占位，或关键安全、执行、持久化环节不可用 |

页面存在、API 存在、模拟运行、真实执行和生产可用必须分别判断。

## 推荐阅读顺序

| 顺序 | 文档 | 用途 |
|---:|---|---|
| 1 | [project-progress.md](project-progress.md) | 当前可用能力、边界和下一步 |
| 2 | [architecture-overview.md](architecture-overview.md) | 系统组成、数据流和 Agent 边界 |
| 3 | [frontend.md](frontend.md) / [backend.md](backend.md) | 页面路由、后端模块和接口前缀 |
| 4 | [production-readiness.md](production-readiness.md) | 生产阻塞项和上线验收 |
| 5 | [development-and-ci.md](development-and-ci.md) | 启动、测试、CI 和部署入口 |
| 6 | 对应专题文档 | 训练、云算力、外部集成、UI 等细节 |

## 当前文档地图

### 项目、架构与工程

| 文档 | 内容 |
|---|---|
| [project-progress.md](project-progress.md) | 项目级能力矩阵、真实边界、风险和优先级 |
| [architecture-overview.md](architecture-overview.md) | 系统上下文、组件职责和关键数据流 |
| [production-readiness.md](production-readiness.md) | 生产保护、阻塞项、宣传边界和上线检查清单 |
| [members.md](members.md) | 成员、角色与贡献统计口径 |
| [development-and-ci.md](development-and-ci.md) | 本地/Docker 启动、实际 CI workflow 和生产部署 |
| [configuration.md](configuration.md) | `.env` 分层、后端 Settings、Vite 和 Provider 配置 |
| [vela-architecture.md](vela-architecture.md) | WAVE Agent 内置/外部双路线与共享 Gateway |
| [vela-skills.md](vela-skills.md) | 5 个 repo-owned Skills、选择与边界 |
| [vela-mcp.md](vela-mcp.md) | 本地插件、PAT、MCP 安装和工具清单 |
| [vela-security.md](vela-security.md) | 租户、scope、Tier、proposal 和密钥安全 |
| [deploy-network.md](deploy-network.md) | 远程访问与端口排查 |

### 前后端与产品能力

| 文档 | 内容 |
|---|---|
| [frontend.md](frontend.md) | 前端技术栈、当前路由和已知入口缺口 |
| [backend.md](backend.md) | FastAPI 模块、路由前缀、数据模型和执行边界 |
| [train-studio.md](train-studio.md) | 项目训练页、任务规格、Pipeline、本地 runner 与云训练入口 |
| [model-serving.md](model-serving.md) | ONNX 模型发布、API Key、真实图片推理和服务生命周期 |
| [cloud-compute-integration.md](cloud-compute-integration.md) | AutoDL、ModelArts、PAI 的真实接入边界与验收标准 |
| [modelarts-live-operations.md](modelarts-live-operations.md) | ModelArts create/status/log/terminate 与 OBS 产物回写操作 |
| [copilot.md](copilot.md) | WAVE Agent 迁移前的 Copilot 历史架构说明 |
| [agent-executor-protocol.md](agent-executor-protocol.md) | 统一 WAVE Agent 与历史 Executor 的隔离边界 |
| [marketplace-community.md](marketplace-community.md) | 资源市场和社区 MVP |
| [tenant-tiers.md](tenant-tiers.md) | Standard / Business 档位与策略网关 |
| [workflows-block-source-index.md](workflows-block-source-index.md) | 工作流块到源码的映射和 GitHub 跳转配置 |

### 云、设备与界面规范

| 文档 | 内容 |
|---|---|
| [integrations.md](integrations.md) | OAuth、OBS、本地媒体、CodeArts 和训练上报集成 |
| [backend-b-cloud.md](backend-b-cloud.md) | 华为云专项：OBS、checkpoint、临时访问、ModelArts/SWR 边界 |
| [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md) | Ascend 310 八类视觉模型/算法工程可行性证据 |
| [ui.md](ui.md) | Material Design 3 组件与样式规范 |
| [mobile-guide.md](mobile-guide.md) | 移动端布局和响应式约定 |

## 历史快照与重复文档

以下文件保留交付背景，不参与当前状态判断。需要了解现状时使用上面的当前文档：

| 历史文件 | 当前替代文档 | 说明 |
|---|---|---|
| [backend-b-cloud-adapters-2026-07-13.md](backend-b-cloud-adapters-2026-07-13.md) | [backend-b-cloud.md](backend-b-cloud.md), [cloud-compute-integration.md](cloud-compute-integration.md) | 7 月 13 日适配器交付快照 |
| [user-data-management-2026-07-13.md](user-data-management-2026-07-13.md) | [frontend.md](frontend.md), [backend.md](backend.md) | 7 月 13 日用户数据管理交付快照 |
| [marketplace-community-brief.md](marketplace-community-brief.md) | [marketplace-community.md](marketplace-community.md) | Marketplace MVP 交付简报；内容与当前专题重复 |

`docs/reports/` 保存可复核报告源码/产物，不是产品状态文档。生成 PDF 时不应继续提交 `.aux`、`.log`、`.out` 等临时文件。

## 常见任务索引

| 任务 | 先读 | 主要代码 |
|---|---|---|
| 核对项目进度 | [project-progress.md](project-progress.md) | `frontend/src/App.tsx`、`backend/app/main.py`、测试和产物 |
| 做生产上线评审 | [production-readiness.md](production-readiness.md) | `backend/app/main.py`、`middleware.py`、`deploy/` |
| 改前端页面或路由 | [frontend.md](frontend.md), [ui.md](ui.md) | `frontend/src/App.tsx`, `frontend/src/pages/` |
| 新增后端 API | [backend.md](backend.md) | `backend/app/routers/`, `backend/app/main.py` |
| 配置环境变量 | [configuration.md](configuration.md) | `.env.example`, `backend/app/config.py` |
| 训练配置与本地 GPU | [train-studio.md](train-studio.md) | `frontend/src/pages/TrainStudio/`, `tools/wave_train.py` |
| 接 AutoDL / ModelArts / PAI | [cloud-compute-integration.md](cloud-compute-integration.md) | `backend/app/services/compute_providers/` |
| 训练任务领取、指标与日志 | [backend.md](backend.md) | `routers/jobs.py`, `tasks/training_agent_worker.py` |
| 发布 ONNX 在线服务 | [model-serving.md](model-serving.md) | `routers/deploy.py`, `services/model_deployment.py`, `pages/Models/` |
| WAVE Agent 内置页面/插件/MCP | [vela-architecture.md](vela-architecture.md), [vela-mcp.md](vela-mcp.md) | `backend/app/vela/`, `services/agent_gateway.py`, `plugins/wave-agent/` |
| 历史 Executor 审计 | [agent-executor-protocol.md](agent-executor-protocol.md) | `backend/app/agent/`, `routers/executor_api.py`, `tools/wave_executor.py` |
| Ascend 310 验证 | [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md) | `tools/atlas_*`, `artifacts/atlas_*` |
| 工作流块定位 | [workflows-block-source-index.md](workflows-block-source-index.md) | `frontend/src/pages/Workflows/` |

## 维护检查清单

修改功能时至少同步检查：

1. 用户入口是否已在 `frontend/src/App.tsx` 注册。
2. 后端路由是否已在 `backend/app/main.py` 挂载。
3. 页面、API、adapter、模拟响应、真实执行和生产可用是否被分开描述。
4. 新增真实云能力时是否有 create/status/log/stop/artifact 的验收证据。
5. 新增、重命名或删除 Markdown 后，是否更新本索引和相关文档链接。
6. `project-progress.md` 的基线是否前进，是否意外恢复了旧版本。

## 极简运行入口

```powershell
docker compose up --build
```

- 前端：`http://127.0.0.1:5173`
- 后端健康检查：`http://127.0.0.1:5000/health`

完整命令见 [development-and-ci.md](development-and-ci.md)。

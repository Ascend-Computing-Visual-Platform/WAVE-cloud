# WAVE-cloud 文档

本文档以 `dev` 分支代码为准。代码、测试、真实 Provider/设备验收和可复核产物优先于文字描述。

## 先读这四份

| 文档 | 唯一职责 |
|---|---|
| [project-progress.md](project-progress.md) | 当前已实现、部分实现、未闭环能力，以及生产阻塞项 |
| [architecture-overview.md](architecture-overview.md) | 系统组成、模块职责和关键数据流 |
| [agent.md](agent.md) | WAVE Agent、Skills、MCP、审批、安全和 Executor 边界 |
| [development-and-ci.md](development-and-ci.md) | 本地开发、测试、CI 和部署入口 |

## 专题文档

| 领域 | 文档 |
|---|---|
| 前后端 | [frontend.md](frontend.md)、[backend.md](backend.md)、[ui.md](ui.md)、[mobile-guide.md](mobile-guide.md) |
| 原生客户端 | [Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)（HarmonyOS 工程与验证文档） |
| 训练与发布 | [train-studio.md](train-studio.md)、[model-serving.md](model-serving.md)、[六个跨学科 Demo 详细实施方案](cross-disciplinary-6-demo-plan.md) |
| 云与集成 | [cloud-compute-integration.md](cloud-compute-integration.md)、[modelarts-live-operations.md](modelarts-live-operations.md)、[backend-b-cloud.md](backend-b-cloud.md)、[integrations.md](integrations.md) |
| 配置与网络 | [configuration.md](configuration.md)、[storage-file-structure.md](storage-file-structure.md)、[deploy-network.md](deploy-network.md)、[cloudflare-tunnel-demo.md](cloudflare-tunnel-demo.md)、[production-readiness.md](production-readiness.md) |
| 华为云网站部署 | [huawei-cloud-web-deployment.md](huawei-cloud-web-deployment.md) |
| AppGallery 审核后端 | [release/production-backend-readiness.md](release/production-backend-readiness.md)、[release/account-deletion-operations.md](release/account-deletion-operations.md) |
| CCE / SWR 测试环境接手 | [cce-swr-deploy-guide.md](cce-swr-deploy-guide.md) |
| 其他产品能力 | [marketplace-community.md](marketplace-community.md)、[tenant-tiers.md](tenant-tiers.md) |
| 工程档案 | [project-description.md](project-description.md)（项目完整描述）、[built-from-scratch.md](built-from-scratch.md)（从零构建全记录与重建手册） |
| 重建套件 | [`repo-rebuild-prompts/`](../repo-rebuild-prompts/README.md)（按核心部件拆分的从零重建 Prompt，含验收标准） |
| 工程证据 | [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md)、[workflows-block-source-index.md](workflows-block-source-index.md)、[members.md](members.md) |

## 状态口径

| 状态 | 判定 |
|---|---|
| 已实现 | 用户入口和真实执行链存在，并有测试、真实请求或产物证据 |
| 部分实现 | 控制面或部分路径可用，但仍含模拟、配置、可靠性或验收缺口 |
| 未闭环 | 仅有设计/占位，或关键执行、安全、持久化环节不可用 |

页面存在、API 存在、模拟成功、单次 POC、真实闭环和生产可用必须分别判断。

## 维护规则

1. 项目级状态只写在 `project-progress.md`；专题文档不得使用更乐观口径。
2. 精确 API 以 FastAPI OpenAPI、路由源码和测试为准，不复制全量端点表。
3. 新功能必须同时核对 `frontend/src/App.tsx`、`backend/app/main.py`、执行实现和测试。
4. Adapter、配置预览或 Fake Provider 不能证明真实云能力。
5. 交付简报和带日期快照不保留在当前文档树；Git 历史即归档。
6. LaTeX 只提交有意保留的 `.tex`/`.pdf`，不提交 `.aux`、`.log`、`.out`。

## 启动

```powershell
docker compose up --build
```

- 前端：`http://127.0.0.1:5173`
- 健康检查：`http://127.0.0.1:5000/health`

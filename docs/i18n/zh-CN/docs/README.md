# WAVE-cloud 文档

[English](../../../README.md) · **简体中文** · [繁體中文](../../zh-TW/docs/README.md) · [日本語](../../ja/docs/README.md) · [Français](../../fr/docs/README.md) · [Español](../../es/docs/README.md)

状态口径以 **`main`（生产分支）** 的代码为准。`dev` 上尚未发布的改动不写入状态描述——判断某个能力“现在能不能用”时，先确认它是否已经进入 `main`。分支口径的收敛见 #181。代码、测试、真实 Provider/设备验收和可复核产物优先于文字描述。

> **文档语言说明**：核心入口与基础文档默认以**英文**置于规范路径，并在 `docs/i18n/` 下提供简体中文、繁體中文、日语、法语和西班牙语译本。`docs/` 下的专题技术文档目前为简体中文。

## 先读这四份

| 文档 | 唯一职责 |
|---|---|
| [project-progress.md](project-progress.md) | 当前已实现、部分实现、未闭环能力，以及生产阻塞项 |
| [architecture-overview.md](architecture-overview.md) | 系统组成、模块职责和关键数据流 |
| [agent.md](agent.md) | WAVE Agent、Skills、MCP、审批、安全和 Executor 边界 |
| [development-and-ci.md](development-and-ci.md) | 本地开发、测试、CI 和部署入口 |

外部贡献者请同时阅读 [getting-started.md](getting-started.md)。

## 专题文档

*(以下专题文档当前为简体中文。)*

| 领域 | 文档 |
|---|---|
| 前后端 | [frontend.md](../../../frontend.md)、[backend.md](../../../backend.md)、[ui.md](../../../ui.md)、[mobile-guide.md](../../../mobile-guide.md) |
| 原生客户端 | [Ascend-Computing-Visual-Platform/WAVE-app](https://github.com/Ascend-Computing-Visual-Platform/WAVE-app)（HarmonyOS 工程与验证文档） |
| 训练与发布 | [train-studio.md](../../../train-studio.md)、[model-serving.md](../../../model-serving.md)、[六个跨学科 Demo 详细实施方案](../../../cross-disciplinary-6-demo-plan.md) |
| 云与集成 | [cloud-compute-integration.md](../../../cloud-compute-integration.md)、[modelarts-live-operations.md](../../../modelarts-live-operations.md)、[backend-b-cloud.md](../../../backend-b-cloud.md)、[integrations.md](../../../integrations.md) |
| 配置与网络 | [configuration.md](../../../configuration.md)、[storage-file-structure.md](../../../storage-file-structure.md)、[deploy-network.md](../../../deploy-network.md)、[cloudflare-tunnel-demo.md](../../../cloudflare-tunnel-demo.md)、[production-readiness.md](../../../production-readiness.md) |
| 华为云网站部署 | [huawei-cloud-web-deployment.md](../../../huawei-cloud-web-deployment.md) |
| AppGallery 审核后端 | [release/production-backend-readiness.md](../../../release/production-backend-readiness.md)、[release/account-deletion-operations.md](../../../release/account-deletion-operations.md) |
| CCE / SWR 测试环境接手 | [cce-swr-deploy-guide.md](../../../cce-swr-deploy-guide.md) |
| 其他产品能力 | [marketplace-community.md](../../../marketplace-community.md)、[tenant-tiers.md](../../../tenant-tiers.md) |
| 工程档案 | [project-description.md](../../../project-description.md)（项目完整描述）、[built-from-scratch.md](../../../built-from-scratch.md)（从零构建全记录与重建手册） |
| 工程证据 | [ascend-310-vision-8-models.md](../../../ascend-310-vision-8-models.md)、[workflows-block-source-index.md](../../../workflows-block-source-index.md)、[members.md](../../../members.md) |

## 状态口径

| 状态 | 判定 |
|---|---|
| 已实现 | 用户入口和真实执行链存在，并有测试、真实请求或产物证据 |
| 部分实现 | 控制面或部分路径可用，但仍含模拟、配置、可靠性或验收缺口 |
| 未闭环 | 仅有设计/占位，或关键执行、安全、持久化环节不可用 |

页面存在、API 存在、模拟成功、单次 POC、真实闭环和生产可用必须分别判断。

## 对外文档与内部资料的分层

**先说清楚一件事：本仓库将公开发布，因此“内部资料”指的是“写给团队自己看、没有面向外部读者整理”，不是“保密”。**
凡是不适合公开的内容，必须在发布前**删除**，而不是加一个“内部”标签就算处理过——标签不构成保护。

| 层级 | 判断标准 | 代表文档 |
|---|---|---|
| **对外**（项目门面） | 外部读者按它就能理解系统、跑起来、参与贡献 | [getting-started.md](getting-started.md)、[project-progress.md](project-progress.md)、[architecture-overview.md](architecture-overview.md)、[agent.md](agent.md)、[development-and-ci.md](development-and-ci.md)、[project-description.md](../../../project-description.md)、[built-from-scratch.md](../../../built-from-scratch.md)、[members.md](../../../members.md)（已去除真实姓名） |
| **专题**（技术细节，外部也可读） | 单一主题的深入说明，不含团队内部上下文 | frontend / backend / ui / mobile-guide / train-studio / model-serving / integrations / configuration / deploy-network / storage-file-structure / tenant-tiers / marketplace-community / workflows-block-source-index / ascend-310-vision-8-models |
| **内部资料**（发布前需逐份决定去留） | 面向团队的过程记录、运维现状、带日期的计划或报告；直接对外会暴露内部上下文或已经过时的结论 | `docs/internal/reports/*`（重构阶段报告 PDF/TeX，2026-09-30 从 `docs/reports/` 移入）、[demo1-platform-fixes.md](../../../demo1-platform-fixes.md)、[cross-disciplinary-6-demo-plan.md](../../../cross-disciplinary-6-demo-plan.md)、[cloudflare-tunnel-demo.md](../../../cloudflare-tunnel-demo.md)、[modelarts-live-operations.md](../../../modelarts-live-operations.md)、[cce-swr-deploy-guide.md](../../../cce-swr-deploy-guide.md)、[release/](../../../release/) 下的 AppGallery 审核与账号删除运维、[production-readiness.md](../../../production-readiness.md)（含生产拓扑与未闭环项） |

规则与待办：

1. 新增**内部资料**一律放到 `docs/internal/` 下，且 `docs/internal/` 内的文件不得被对外文档引用。
2. 内部资料的去留逐份决定：能整理成对外文档的整理后移出，不能的删除（Git 历史即归档，见下方维护规则 5）。
3. **2026-09-30 已按决定执行搬移**：`docs/reports/`（2 份 PDF + 2 份 TeX 重构报告）整目录移入 `docs/internal/reports/`，保留而非删除；决定见 issue #176。搬移未破坏任何引用——搬移前已确认全仓库没有任何文档链接到这些文件。
4. 维护规则 5 约束的是**新增**的交付简报与带日期快照：不要把它们加进当前文档树。已存在的历史报告按上一条处理（归入 `docs/internal/`），不再新增。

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

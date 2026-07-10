# 项目实现进度

**端云一体化 · 低代码 AI 工作站（WAVE-cloud）**

| 属性 | 说明 |
|------|------|
| 文档类型 | 愿景对齐 + 当前进度快照 |
| 愿景来源 | 架构设计文档（2025 年 5 月） |
| 代码仓库 | `wave-cloud` / 产品名 **WAVE** |
| 最后对齐 | 2026-06-23（以本仓库当前实现为准） |

> 实现细节与 API 契约见 [architecture-overview.md](architecture-overview.md)、[backend.md](backend.md)、[frontend.md](frontend.md)。**逐日排期**见 [daily-schedule.md](daily-schedule.md)。本文侧重「愿景四层 / 四流 / 三脆弱点」与**当前完成度**的对照。

---

## 一、项目愿景（摘要）

**WAVE** 面向「端云一体化低代码 AI 工作站」：在浏览器完成数据集标注、低代码构图、训练监控与任务迁移；由云端控制面协调本地 Windows Agent 与华为云 GPU，统一 Docker 运行环境，打通 OBS、CodeArts、IAM 等华为云能力。

### 1.1 系统四层（愿景）

| 层级 | 愿景职责 |
|------|----------|
| **表现与交互层** | React 标注、React-Flow 图编辑、AntV 监控看板；REST + WebSocket |
| **控制与路由层** | FastAPI「系统大脑」：鉴权、DSL 翻译、任务调度、云 API 编排 |
| **资产与存储层** | CodeArts Repo（脚本/版本）+ OBS（数据集/权重/配置） |
| **计算执行层** | 本地 Agent（PySide/Electron + Docker/WSL2）与云端 GPU 节点对等 |

### 1.2 四条主线数据流（愿景）

| 编号 | 数据流 | 愿景要点 |
|------|--------|----------|
| **3.1** | 数据集准备与标注 | OBS 存图 → 预签名拉流 → 标注 JSON/Manifest 回写 |
| **3.2** | 模型设计与代码生成 | 画布 DSL → PyTorch → CodeArts AI/Repo + 配置入 OBS |
| **3.3** | 本地调试与监控 | WebSocket 驱动 Agent → Docker 训练 → 日志/指标回网页，checkpoint 入 OBS |
| **3.4** | 云端迁移接力 | 迁移云端 → GPU/ModelArts → 同镜像 resume 训练 |

### 1.3 架构攻坚点（愿景）

| 编号 | 主题 | 愿景要求 |
|------|------|----------|
| **4.1** | IAM 权限隔离 | 后端签发短期 Token，Agent 禁止硬编码 AK/SK |
| **4.2** | 网络状态机 | WebSocket 断线不杀训练进程；心跳 + 重连 + 状态恢复 |
| **4.3** | 版本三位一体 | DB 元数据 + CodeArts Commit + OBS 权重严格对齐、可回滚 |

---

## 二、总体进度一览

```mermaid
pie title 四层能力加权完成度（估算）
    "表现与交互层" : 88
    "控制与路由层" : 72
    "资产与存储层" : 55
    "计算执行层" : 38
```

| 维度 | 状态 | 完成度（估算） | 说明 |
|------|------|----------------|------|
| 表现与交互层 | 🟡 进行中 | **~88%** | Roboflow 壳层 + Workflows Solutions 三栏；zh-CN i18n（7 命名空间）；深浅色主题；`Projects/annotate` 标注看板 + 模板编辑器 + `Projects/dataset` 浏览；TrainStudio 已有任务配置、创建训练任务、模拟算力市场询价/开机 UI；WorkflowCanvas 已拆分为 Inner + hooks |
| 控制与路由层 | 🟡 进行中 | **~72%** | 新增 workspaces/projects/workflows；任务 GET/start/migrate + Socket；TrainStudio 可创建 queued TrainingJob 并保存 spec/preview/dry-run；`/api/compute` 已支持模拟 SKU、余额、询价、开机会话；**DSL 算法接口未改** |
| 资产与存储层 | 🟡 进行中 | **~55%** | OBS/本地双模式可用；CodeArts 绑定有，AI 生成/审查未接 |
| 计算执行层 | 🟡 早期 | **~38%** | 无桌面 Agent；HTTP 上报 + `start` 控制面 + 演示脚本；已有本地 YOLO runner / Docker / Conda 脚本，但未由控制面自动拉起；新增 AutoDL/华为云模拟算力市场与余额冻结，尚未调用真实 Provider API；已完成 Atlas 200I DK A2 / Ascend 310B4 模型兼容性 POC |
| **四条数据流** | 🟡 | **~56%** | 3.1/3.3 联调路径可演示；TrainStudio 可固化训练配置、生成可执行本地命令，并完成模拟云算力询价/开机；3.2 算法占位；3.4 真实云拉起仍未接 |
| **三攻坚点** | 🟡 | **~38%** | 三位一体字段可在任务/监控页展示；事务与 STS 未做 |

图例：🟢 基本可用 · 🟡 部分实现/占位 · 🔴 未开始或仅设计

---

## 三、分层进度对照

### 3.1 表现与交互层 (UI & Interaction Layer)

| 愿景能力 | 状态 | 本仓库实现 |
|----------|------|------------|
| 数据集标注、大图预览 | 🟡 | `/api/datasets` 已通；Universe 列表/详情已对接；[`Projects/annotate`](../frontend/src/pages/Projects/annotate/) 标注看板 + 模板编辑器；[`Projects/dataset`](../frontend/src/pages/Projects/dataset/) Roboflow 风格浏览（内存 store，待持久化 API） |
| 低代码图元编辑器 (React-Flow) | 🟡 | `GraphEditorPage` + xyflow；DSL 提交有，**翻译为 stub** |
| 看板监控 (Loss/日志) | 🟡 | Socket `job_subscribe` 已实现；`MonitorPage` UI 已移除 |
| 任务与迁移 UI | 🟡 | `/api/jobs` 完整；`JobsPage` UI 已移除 |
| 模型文件管理 | 🟢 | `ModelsPage` + `/api/models` |
| 训练仓库绑定 | 🟡 | `/api/train/repos`；`TrainReposPage` UI 已移除 |
| 登录 / IAM 回调 | 🟢 | 本地账号 + 华为 OIDC/demo；GitHub/微信等 OAuth 已预留 |
| 工作区 / 项目 / Workflows UI | 🟢 | `/workspaces`、`/projects`、`/workflows`；设置 Tab（Teams/Roles/Trash/Plan）已对接后端；回收站支持恢复已归档项目；标注看板含批次团队分配面板；遗留 `/api/chat` 路由已删除 |
| Vision Events（视觉事件） | 🟡 | `/vision-events`、`/vision-events/:useCaseId`；用例列表 / 概览 / 搜索 / 创建向导 / 工作流·API·边缘接入指引；**数据为 localStorage 占位**（`jsonStorage` + `useVisionUseCases`），待后端 Vision Events API |
| TrainStudio 训练控制台 | 🟡 | `/projects/:projectSlug/train`；低代码任务配置、YOLO 校验、Pipeline Preview、dry-run、创建 TrainingJob；新增 AutoDL/华为云模拟算力市场，支持显卡选择、价格/库存、余额、询价、模拟开机 |
| REST + WebSocket 闭环 | 🟡 | REST 完整；Socket 已实现，**无桌面 Agent 长连接** |

**前端路由速查**：见 [frontend.md](frontend.md)。**学期排期**：见 [daily-schedule.md](daily-schedule.md)（W1 部分项已提前完成）。

### 3.2 控制与路由层 (Control & Routing Layer)

| 愿景能力 | 状态 | 本仓库实现 |
|----------|------|------------|
| FastAPI REST | 🟢 | `backend/app/routers/*`，统一 `{ ok, data }` 信封 |
| IAM / JWT 鉴权 | 🟢 | `get_current_user`、华为 OIDC、`HUAWEI_IAM_DEMO` |
| DSL → PyTorch | 🔴 | `POST /api/model/dsl/translate` **固定 stub 代码** |
| 工作流校验 | 🟡 | 仅校验边是否指向存在节点 |
| 任务调度 / 分发 | 🟡 | CRUD + `POST .../start`（控制面）+ `migrate`；TrainStudio `POST /api/pipelines/jobs` 可从任务规格创建 queued job；`/api/compute/skus|account|quote|sessions` 可完成模拟算力市场流程；**无 worker/GPU 自动拉起，无真实云实例创建** |
| 实时推送 (Socket.io) | 🟢 | `app/realtime.py` + `asgi_app`；`job:metrics` / `job:log` |
| Agent 上报入口 | 🟢 | `POST /api/jobs/{id}/metrics|logs` + `JOB_AGENT_SECRET` |
| 大模型 / CodeArts AI 编排 | 🟡 | **Copilot**（LangGraph）已入库；见 [copilot.md](copilot.md)；CodeArts AI 生成/审查未接 |
| 工作区 / 项目 API | 🟡 | 工作区 CRUD、嵌套文件夹（`?group=` 列表、删除时 `archive` 归档子树并删子文件夹）、根级列表过滤；`slug_utils` 随机后缀；`services/projects.py` 封装 folder 与模板预览 |
| 工作流保存 / 规则 Chat | 🟡 | `GET/POST /api/workflows/{slug}`、`POST /api/workflows/chat`（关键词改 steps，非 LLM） |

**启动要求**：生产与联调须 `uvicorn app.main:asgi_app`（见 [development-and-ci.md](development-and-ci.md)）。

### 3.3 资产与存储层 (Storage & Asset Layer)

| 愿景能力 | 状态 | 本仓库实现 |
|----------|------|------------|
| OBS 对象存储 | 🟢 | `HW_AK`/`HW_SK`/`OBS_URL` 配置后直传与预签名 |
| 本地存储回退 | 🟢 | `backend/data/files` + `/api/media?tk=` |
| 数据集 / 权重上传 | 🟢 | 数据集图片、模型文件上传路径已通 |
| CodeArts Repo 绑定 | 🟡 | `CodeArtsBinding` + `/api/train/repos` |
| CodeArts API 拉元数据 | 🟡 | 有 token 调 DevCloud；否则 **stub 分支列表** |
| 脚本提交 / AI 审查 | 🔴 | 未实现 |
| Manifest / COCO 导出 | 🟡 | JSON 导出可用；**COCO 为 stub** |
| GaussDB / RDS | 🟢 | `DATABASE_URL` 支持 SQLite / MySQL / PostgreSQL |

### 3.4 计算执行层 (Compute & Execution Layer)

| 愿景能力 | 状态 | 本仓库实现 |
|----------|------|------------|
| 本地 Windows Agent (PySide/Electron) | 🔴 | **不在本 monorepo**；需独立桌面端仓库 |
| Agent ↔ 后端 WebSocket 长连接 | 🔴 | 当前为 **HTTP 上报** + 浏览器 Socket；非三方长连接 |
| 本地 Docker / WSL2 GPU 训练 | 🟡 | `tools/wave_train.py` + Docker/Conda PowerShell 脚本可手动启动 YOLO 冒烟训练；TrainStudio dry-run 可生成命令；**未接入 Agent 自动执行** |
| 云端 GPU / ModelArts 拉起 | 🟡 | `migrate` 仅 DB：`mode=cloud`, `status=queued`；TrainStudio 云 provider 保存 dry-run payload；新增 AutoDL/华为云模拟 SKU、库存、价格、余额冻结与 `ComputeSession`，但不调用真实云 API |
| Docker 镜像统一 (本地/云) | 🟡 | 本地训练镜像 `docker/trainer.Dockerfile` 可用；模拟算力市场会根据模型/数据集需求估算镜像和资源；云端镜像/SWR/ModelArts job 尚未打通 |
| 演示 / 联调探针 | 🟢 | `backend/scripts/agent_ingest_demo.py` |
| Ascend 310 边缘推理 POC | 🟡 | Atlas 200I DK A2 上完成 YOLOv5n、AlexNet、ResNet50、YOLO26n、SiamFC++、ByteTrack、UNET、UNET++ 的可行性验证；见 [ascend-310-vision-8-models.md](ascend-310-vision-8-models.md) |

---

## 四、四条数据流进度

### 4.1 数据集准备与标注流 (3.1)

```mermaid
flowchart LR
  A[上传图片] --> B{OBS 已配置?}
  B -->|是| C[OBS]
  B -->|否| D[本地 files]
  C --> E[预签名 URL]
  D --> F[媒体 JWT URL]
  E --> G[前端标注]
  F --> G
  G --> H[标注 JSON 入库]
```

| 步骤 | 状态 | 备注 |
|------|------|------|
| 上传 → OBS/本地 | 🟢 | `POST .../images` |
| 预签名 / 媒体 URL 预览 | 🟢 | `usePresignedImage` |
| 矩形框标注持久化 | 🟢 | `POST .../annotations`、任务状态机 |
| Manifest 大规模导出 / CDN | 🔴 | 未做分片/CDN；COCO stub |

**完成度：~75%**

### 4.2 模型设计与代码生成流 (3.2)

| 步骤 | 状态 | 备注 |
|------|------|------|
| 画布 → DSL JSON | 🟢 | 前端图编辑导出/导入 DSL |
| DSL → PyTorch | 🔴 | 后端 stub（**算法接口契约保持不动**） |
| CodeArts AI 优化/补全 | 🔴 | 未接 |
| 提交 CodeArts Repo | 🔴 | 仅绑定列表，无 push API 流程 |
| 超参 JSON → OBS | 🔴 | 未与构图闭环串联 |

**完成度：~25%**

### 4.3 本地调试与监控流 (3.3)

| 步骤 | 状态 | 备注 |
|------|------|------|
| 网页「本地运行」→ Agent | 🟡 | `POST /api/jobs/{id}/start` 标记 running + 日志；TrainStudio 可创建 queued job 并展示 dry-run；**无 Agent 拉指令** |
| Agent 拉 CodeArts / 缓存 OBS | 🔴 | 未实现 |
| Docker 训练 + 日志/指标 | 🟡 | 手动脚本可运行本地 YOLO 训练并输出 artifacts/summary；日志/指标还未由 runner 自动上报到 API |
| 指标/日志 → 网页 | 🟢 | HTTP 上报 → Socket；监控页选任务过滤；`agent_ingest_demo.py` 可演示 |
| checkpoint 异步上传 OBS | 🔴 | 迁移时仅生成 checkpoint **URI 字段**，无实际上传 |
| 边缘推理原理验证 | 🟡 | 已在 Ascend 310B4 上验证 8 类视觉模型/算法链路，其中检测、分类、SiamFC++、UNET、UNET++ 覆盖 OM 推理，ByteTrack 覆盖跟踪后处理可视化；尚未接入后端任务 API 或桌面 Agent |

**完成度：~48%**

### 4.4 云端迁移接力流 (3.4)

| 步骤 | 状态 | 备注 |
|------|------|------|
| 网页「迁移云端」 | 🟢 | `POST /api/jobs/{id}/migrate` |
| 选择算力 / 询价 / 模拟开机 | 🟡 | `/api/compute/skus`、`/quote`、`/sessions`；支持 AutoDL/华为云模拟目录、常见 RTX 显卡、余额冻结、无库存替代建议 |
| 拉起 GPU / ModelArts | 🔴 | 暂无真实云 API；仅能生成脱敏 payload 预览和模拟 Provider payload |
| 同镜像 resume | 🔴 | 无 |
| obsfs 内网挂载 | 🔴 | 无 |

**完成度：~28%**

---

## 五、攻坚点对照

### 5.1 IAM 权限隔离 (4.1)

| 要求 | 状态 | 现状 |
|------|------|------|
| 后端统一签发、禁止 Agent 硬编码 AK/SK | 🟡 | 应用 **JWT** + **媒体短期 token**；Agent 使用 **`JOB_AGENT_SECRET`**（非 OBS 临时密钥） |
| 短期 Token ≤1h、可刷新 | 🟡 | JWT 可配置 `jwt_expire_minutes`；**无 OBS 路径级 STS 下发给 Agent** |
| 最小权限 OBS 路径 | 🔴 | 未实现细粒度 STS |

### 5.2 网络状态机 (4.2)

| 要求 | 状态 | 现状 |
|------|------|------|
| 浏览器 Socket 重连 | 🟢 | `socketClient.ts` 指数退避重连 |
| 断线不终止训练进程 | 🟡 | **设计原则**已在 `MonitorPage` 文案体现；**无真实 Agent/进程守护** |
| 在线/离线/恢复中三级状态 | 🟡 | `connectionStore`: online / offline / reconnecting |
| 30s 心跳、历史日志同步 | 🔴 | 无服务端心跳；无 Agent 重连后日志补发 |

### 5.3 版本三位一体 (4.3)

| 要求 | 状态 | 现状 |
|------|------|------|
| DB 元数据 | 🟢 | `TrainingJob.git_commit`, `db_meta_version`, `obs_checkpoint_key` |
| CodeArts Commit | 🟡 | 字段预留；**无自动写 Repo 与对齐事务** |
| OBS 权重 | 🟡 | `obs_checkpoint_key` 在 migrate 时生成 URI；**无实际上传与校验** |
| 写时复制 / 失败回滚 | 🔴 | 未实现 |

---

## 六、技术栈愿景 vs 仓库选型

| 模块 | 愿景选型 | 本仓库现状 | 对齐 |
|------|----------|------------|------|
| 前端 | React + React-Flow + AntV | React 19 + Vite + @xyflow + G2Plot | ✅ |
| 后端 | FastAPI 或 Go | **FastAPI** | ✅ |
| 实时通信 | Socket.io 三方 | Socket.io：**浏览器↔后端**；Agent **HTTP** | 🟡 |
| 代码/智能体 | CodeArts Repo API | 绑定 + stub 元数据 | 🟡 |
| 对象存储 | 华为 OBS | 可选 OBS + 本地回退 | ✅ |
| 本地桌面端 | PySide6 / Electron | **未入库** | ❌ |
| 容器 | Docker + NVIDIA | 本地训练镜像与脚本可手动运行；模拟算力市场可估算运行环境；真实云端/Agent 编排未接 | 🟡 |

---

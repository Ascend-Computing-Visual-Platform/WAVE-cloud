# 项目实现进度

**端云一体化低代码 AI 工作站（WAVE-cloud）**

| 属性 | 当前值 |
|---|---|
| 对齐日期 | 2026-07-10 |
| 审阅基线 | `feature/cpy`，提交 `b6443f5`，并包含当前未提交工作树 |
| 判断依据 | 实际路由、后端实现、测试、构建脚本和可复现产物 |

实现细节见 [architecture-overview.md](architecture-overview.md)、[backend.md](backend.md) 和 [frontend.md](frontend.md)。本文只维护项目级结论，避免复制完整端点表。

## 总体结论

WAVE-cloud 的**控制面已形成较完整的产品骨架，执行面仍未闭环**。

- 数据集、标注、工作区、团队、工作流、模型、训练任务、Copilot、资源市场等控制面已有数据库/API 或前端页面。
- 训练任务已具备 `queued -> claim -> running -> metrics/logs -> finish` 的 HTTP Agent 接口闭环；当前演示脚本仍主要推送模拟指标，尚未直接驱动 `tools/wave_train.py`。
- 本地 YOLO runner 已产生真实训练权重、指标和 summary，但仍需人工运行 Docker/Conda 脚本。
- 算力市场默认是模拟 SKU、余额和计费。当前工作树加入了受双开关保护的 AutoDL 实例创建调用，但只覆盖“提交创建”；状态轮询、真实关机/释放、日志和 checkpoint 回写尚未接通。华为云与阿里云仍是配置预检和脱敏 payload 预览。
- Ascend 310 已有八类模型/算法的工程可行性证据；这些结果属于设备 POC，不代表产品部署或完整精度验收。

## 状态口径

| 状态 | 含义 |
|---|---|
| 🟢 已实现 | 代码路径存在，并有测试、构建或实际产物证据 |
| 🟡 部分实现 | 模拟、预检、人工脚本或控制面可用，自动执行链路未闭环 |
| 🔴 未实现 | 仅设计、占位接口，或关键入口当前不可用 |

不再使用主观完成度百分比；百分比容易随分支变化失真，也无法区分页面、模拟和真实执行。

## 当前能力矩阵

### 表现与交互层

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| 登录、工作区与成员管理 | 🟢 | 本地登录、华为 OIDC/demo、成员邀请/角色/移除、团队与回收站均有 API/UI |
| 数据集上传、浏览与标注 | 🟢 | 项目上传、数据集浏览、矩形框标注和 analytics 路由已挂载；COCO 导出仍是 stub |
| Workflows 编辑器 | 🟡 | 列表、画布、保存、JSON 检查、运行面板可用；DSL 到 PyTorch 仍返回 stub |
| 资源市场与社区 | 🟢 | `/marketplace` 与 `/api/marketplace` 已挂载，覆盖草稿、发布、收藏、主题和回复 MVP |
| TrainStudio | 🔴 入口缺失 | `frontend/src/pages/TrainStudio/`、项目训练包装页和后端 API 均存在，但当前 `frontend/src/App.tsx` 未注册 `/projects/:projectSlug/train`；侧栏链接会落入兜底路由 |
| 项目类别/项目模型页 | 🔴 入口缺失 | `ProjectClassesPage`、`ProjectModelsPage` 文件和侧栏项存在，但 `App.tsx` 未注册对应路由 |
| Vision Events | 🟡 | 页面已挂载，业务数据仍保存在 `localStorage`，没有后端 API |
| Deploy | 🟡 | 页面保留诚实的待接入状态；真实部署服务未闭环 |

### 控制与路由层

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| FastAPI、JWT、统一响应 | 🟢 | 业务路由集中在 `/api`，用户资源按 owner/workspace 校验 |
| 工作区、项目、团队、角色 | 🟢 | CRUD、嵌套文件夹、邀请、团队权限和档位网关均已接入 |
| 训练任务控制 | 🟢 | CRUD、start、migrate、Agent claim/metrics/logs/finish 已有 API 与测试 |
| 算力市场 | 🟡 | SKU、询价、模拟余额/冻结/扣费、Provider readiness 和 payload 预览可用 |
| AutoDL 创建 | 🟡 | 工作树中 `WAVE_COMPUTE_PROVIDER_MODE=live` + `AUTODL_ENABLE_REAL_CREATE=true` 可调用 create；缺少轮询、真实 stop/release、后台 worker 和产物回写 |
| 华为云 / 阿里云训练 | 🔴 | 仅 readiness 与请求预览，没有 ModelArts/PAI 创建调用 |
| Copilot | 🟡 | `/api/copilot` 的会话、LangGraph、审批和前端入口已接；真实训练仍依赖外部执行层 |
| 实验性 `/api/agent` | 🔴 | 工具、策略、提案和 Executor 服务端代码存在，但 `runner.py` 使用了 `Settings` 中不存在的 `llm_api_key`；当前认证后的 chat 路径不能视为可用交付 |

### 资产与存储层

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| OBS / 本地文件双模式 | 🟢 | 配置 OBS 时直传/预签名；未配置时使用本地文件和媒体 token |
| 模型与数据集文件 | 🟢 | 上传、列表和下载路径存在 |
| Marketplace 数据 | 🟢 | 资源、收藏、社区主题与回复已持久化 |
| CodeArts Repo | 🟡 | 绑定和元数据读取存在；脚本提交、AI 审查和版本事务未完成 |
| 版本三位一体 | 🟡 | TrainingJob 有 commit/meta/checkpoint 字段；没有 CodeArts + OBS + DB 原子对齐和回滚 |
| OBS 路径级 STS | 🔴 | 尚未签发给 Agent/Executor |

### 计算执行层

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| 本地 YOLO runner | 🟡 | `tools/wave_train.py` 与 Docker/Conda 脚本可人工运行，仓库中有训练产物；尚未由任务 Agent 自动拉起 |
| Training Agent HTTP 闭环 | 🟡 | claim、指标、日志、finish 已通；没有常驻 runner、真实进程守护和断点续训 |
| 本地 Executor | 🔴 | 服务端注册/心跳/分发代码和协议草案存在；仓库没有可部署客户端，Executor token 也未接入 Socket 鉴权 |
| AutoDL | 🟡 | 可选真实 create 已进入工作树；实例生命周期、训练状态和 artifact 回写未闭环 |
| ModelArts / PAI | 🔴 | 未调用真实训练 API |
| Ascend 310 POC | 🟡 | 八类模型/算法的转换、推理或后处理验证已记录；未接后端任务、Agent 和项目模型管理 |

## 四条主线数据流

| 数据流 | 当前可走到的位置 | 主要缺口 |
|---|---|---|
| 数据集准备与标注 | 上传到 OBS/本地、预览、矩形框标注入库 | COCO 正式导出、分片/CDN、云训练数据准备 |
| 模型设计与代码生成 | 画布生成 DSL、工作流校验与保存 | DSL -> PyTorch、CodeArts 提交与 AI 审查 |
| 本地调试与监控 | 人工 runner；Agent claim/metrics/logs/finish API；Socket 广播 | 常驻 Executor、真实训练自动拉起、进程守护、checkpoint 上传 |
| 云端迁移接力 | migrate 更新任务状态；算力询价；AutoDL 可选 create；三云预检 | 后台调度、实例轮询、真实 stop/release、日志、resume 和 artifact 回写 |

## Agent 名称边界

仓库中有三套容易混淆的机制：

| 名称 | 路径 | 当前定位 |
|---|---|---|
| Copilot | `/api/copilot`, `backend/app/copilot/` | 已接前端的对话与审批控制面 |
| WAVE Agent（实验） | `/api/agent`, `backend/app/agent/` | 新工具/提案/Executor 框架，尚未达到可用交付 |
| Training Agent | `/api/jobs/agent/claim`、metrics/logs/finish | 训练边车 HTTP 协议；当前有 demo，缺常驻真实 runner |

Executor 细节与当前安全边界见 [agent-executor-protocol.md](agent-executor-protocol.md)。

## 本轮验证结果

2026-07-10 的定向验证：

| 验证 | 结果 | 说明 |
|---|---|---|
| 后端 jobs / compute / marketplace / agent | 23 passed，2 failed | 失败来自本地 `.env` 云配置进入测试 Settings，以及 live preflight 用例误触发 AutoDL 请求；测试隔离与 real-create 开关仍需修复 |
| 前端 TrainStudio state + i18n | 8 passed，1 failed | `trainStudio:yoloCheck.pending` 等旧测试键与当前翻译结构不一致 |
| 文档链接 | 审阅前存在多处失效 | 本轮已移除不存在的排期、旧 POC、MiMo 文档和已删除图片/源码链接 |

测试失败说明当前工作树仍在开发中，不能把 AutoDL 或 TrainStudio 写成已完成上线。

## 下一步优先级

1. 恢复并测试项目 `train/classes/models` 路由，确保侧栏入口与 `App.tsx` 一致。
2. 隔离测试环境中的本地 `.env`，保证预检测试不会读取真实配置或发起外部请求。
3. 将 Training Agent claim 接到真实 `wave_train.py` runner，补进程守护、日志和 checkpoint 回写。
4. 完成 AutoDL status/snapshot/stop/release 与后台同步，再进入 ModelArts 主赛道闭环。
5. 选择并收敛 Copilot 与实验性 WAVE Agent 的产品入口，避免双套助手长期重复。
6. 完成 DSL -> PyTorch、COCO 导出、OBS STS 与版本事务。

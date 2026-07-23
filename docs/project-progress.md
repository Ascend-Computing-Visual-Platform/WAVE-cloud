# 项目实现进度

**端云一体化低代码 AI 工作站（WAVE-cloud）**

| 属性 | 当前值 |
|---|---|
| 对齐日期 | 2026-07-23 |
| 审阅基线 | `dev` 分支已提交代码 |
| 判断依据 | 前端路由、后端挂载、实现代码、测试入口和仓库内可复核产物 |

本文是项目级进度的唯一事实源。模块结构见 [architecture-overview.md](architecture-overview.md)，具体路由与配置见 [frontend.md](frontend.md)、[backend.md](backend.md) 和各专题文档。

## 总体结论

WAVE-cloud 已形成较完整的**产品控制面**；平台内 ONNX 在线服务已形成真实推理闭环，但训练、云算力和云端/设备部署的**自动执行面仍未完全闭环**。

- 工作区、团队、项目、数据集、标注、版本、模型、工作流、训练配置、训练任务、Copilot、资源市场等已有数据库/API 或前端入口。
- TrainStudio 项目入口 `/projects/:projectSlug/train` 已在 `App.tsx` 挂载；此前“训练入口缺失”的结论已经失效。
- 工作流具备保存、校验、整流运行和单步调试 API，但内置 step handler 大量返回模拟结果；DSL 到 PyTorch 仍是 stub。
- 训练任务具备 `queued -> claim -> running -> metrics/logs -> finish` 的 HTTP 上报链路；演示脚本仍主要推送模拟指标，尚未自动拉起真实训练进程。
- 本地 YOLO runner 可人工执行并生成训练产物；蒸馏、剪枝、量化和 Ascend OM/TensorRT 导出仍记录为 skipped 或依赖目标环境。
- 算力市场的 SKU、库存、价格、余额和计费默认均为模拟。AutoDL 只在双开关和配置完整时提交真实 create 请求，尚未接通轮询、真实停止/释放、日志和 artifact 回写。
- ModelArts 与 PAI 当前只有 readiness 和脱敏 payload 预览，没有真实训练作业创建。
- `/models` 已支持发布 ONNX 服务、获取服务级 API Key、真实图片推理和完整生命周期，服务记录在后端重启后保留。
- Ascend 310 已有八类模型/算法的工程可行性证据，但这些结果属于设备 POC，不等同于产品部署和完整精度验收。

## 状态口径

| 状态 | 含义 |
|---|---|
| 🟢 已实现 | 用户入口或后端能力存在，并有测试、构建或实际产物证据 |
| 🟡 部分实现 | 页面、控制面、模拟、预检或人工脚本可用，自动执行链路未闭环 |
| 🔴 未闭环 | 仅设计、占位实现，或关键入口、鉴权、执行环节当前不可用 |

不使用主观完成度百分比；页面存在、API 存在、模拟运行和真实执行必须分别判断。

## 当前能力矩阵

### 产品与交互层

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| 登录、工作区、成员、团队与角色 | 🟢 | 本地登录、多 OAuth 配置入口、成员/团队/角色/回收站和档位 API/UI 已接入 |
| 项目、数据集上传、浏览与标注 | 🟢 | 项目路由、文件上传、矩形框标注、批处理和 analytics 后端已挂载；COCO 导出仍是 stub |
| 项目版本与分析 | 🟢 | 版本、数据集 analytics 页面和后端路由存在 |
| 项目训练入口 | 🟢 | `/projects/:projectSlug/train` 已挂载 `ProjectTrainPage`，内部加载 TrainStudio |
| 项目类别/项目模型/NAS 入口 | 🔴 未闭环 | 页面文件或侧栏项部分存在，但 `App.tsx` 未注册 `classes`、项目级 `models`、`nas` 路由 |
| Workflows 编辑器 | 🟡 | 列表、画布、保存、运行面板、完整运行/单步调试/校验 API 可用；step handler 多为模拟，DSL 翻译为 stub |
| 模型库 | 🟢 | 全局 `/models` 页面及模型文件上传/下载 API 存在 |
| ONNX 在线模型服务 | 🟢 | `/models` 可发布模型、一次性获取 API Key、上传图片真实推理，并查看/停止/启动/重启/删除服务；数据库重启持久化已验证 |
| 资源市场与社区 | 🟢 | `/marketplace` 与 `/api/marketplace` 已覆盖草稿、发布、收藏、主题和回复 MVP |
| Copilot | 🟡 | `/copilot`、会话、LangGraph、审批和工具链已接入；真实训练和部署仍依赖外部执行层 |
| 实验性 Agent 页面 | 🔴 未闭环 | `frontend/src/pages/Agent.tsx` 存在但未在 `App.tsx` 挂载；后端 chat 还有配置契约错误 |
| Vision Events | 🟡 | 页面已挂载，业务数据主要保存在 `localStorage`，没有完整后端领域模型 |
| Deploy 云端/设备控制面 | 🟡 | `/deploy` 页面和部分 API 存在；批量、专有、边缘部署与设备回写仍未闭环，不包含已实现的 `/models` 本地 ONNX 服务 |

### 控制与数据层

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| FastAPI、JWT、统一异常与日志 | 🟢 | 业务路由集中在 `/api`，有请求日志、全局异常和 owner/workspace 校验 |
| 工作区、项目、文件夹、团队、版本 | 🟢 | CRUD、嵌套文件夹、回收站、团队权限、版本和档位网关已接入 |
| OBS / 本地文件双模式 | 🟢 | OBS 配置完整时直传/预签名；否则使用本地文件和媒体 token |
| 训练任务控制 | 🟢 | CRUD、start、migrate、Agent claim/metrics/logs/finish、checkpoint 列表已有 API |
| 在线模型服务控制 | 🟢 | `DeploymentService`/`DeploymentApiKey` 持久化、生命周期、Key 轮换和调用统计已有 API 与测试 |
| 算力市场控制面 | 🟡 | 模拟 SKU、询价、余额、冻结/扣费、Provider readiness 和 payload 预览可用 |
| AutoDL 创建 | 🟡 | `live` + `AUTODL_ENABLE_REAL_CREATE=true` 时可调用 create；请求仍在 HTTP 线程内，生命周期未同步 |
| 华为云 / 阿里云训练 | 🔴 未闭环 | 没有 ModelArts/PAI 真实作业创建 adapter |
| CodeArts Repo | 🟡 | 仓库绑定和元数据读取存在；脚本提交、AI 审查和版本事务未闭环 |
| 版本三位一体 | 🟡 | TrainingJob 有 commit/meta/checkpoint 字段；没有 CodeArts + OBS + DB 原子对齐和回滚 |
| OBS 路径级 STS | 🔴 未闭环 | 契约端点存在并明确返回 501，尚未签发真实临时凭据 |

### 计算与执行层

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| 本地 YOLO runner | 🟡 | `tools/wave_train.py` 与 Docker/Conda 脚本可人工运行；尚未由 Training Agent 自动拉起 |
| Training Agent HTTP 闭环 | 🟡 | claim、指标、日志、finish 已通；缺常驻 runner、进程守护、取消/重试和断点续训 |
| 工作流执行引擎 | 🟡 | `/api/workflows/{slug}/run`、`run/step`、`validate` 已挂载；当前 handler 以模拟输出为主 |
| ONNX 在线推理 | 🟢 | ONNX Runtime CPU 执行真实分类/常见 YOLO 图片推理；服务停止、Key 吊销和后端重启场景已验收 |
| 本地 Executor | 🔴 未闭环 | 服务端注册、心跳、分发和结果事件存在；没有可部署客户端，设备 token 未接入 Socket 鉴权 |
| AutoDL 生命周期 | 🔴 未闭环 | client 已封装 status/snapshot/power_off/release，但路由只调用 create |
| ModelArts / PAI | 🔴 未闭环 | 未调用真实训练 API |
| Ascend 310 POC | 🟡 | 转换、推理或后处理验证已记录；未接后端任务、Agent 和项目模型生命周期 |

## 关键数据流

| 数据流 | 当前可走到的位置 | 主要缺口 |
|---|---|---|
| 数据集准备与标注 | 上传到 OBS/本地、浏览、矩形框标注、版本与分析 | COCO 正式导出、云训练数据准备、分片/CDN |
| 工作流设计与运行 | 画布保存、结构校验、模拟 handler 运行、单步调试 | 真实模型/数据处理 handler、持久化 run history、DSL -> PyTorch |
| TrainStudio 配置 | 任务规格、YOLO 校验、Pipeline Preview、dry-run、创建 queued Job | 自动执行器、真实压缩训练、产物回写 |
| 本地训练监控 | 人工 runner；Training Agent 上报；Socket 广播 | 常驻进程、自动拉起、checkpoint 上传、恢复/取消 |
| 云算力迁移 | 模拟报价/计费、AutoDL 可选 create、三云预检 | 后台调度、状态轮询、停止/释放、日志、费用和 artifact 同步 |
| 模型在线调用 | `/models` 发布 ONNX、服务级 API Key、真实图片推理与生命周期 | 云端弹性伸缩、多副本运行时、设备注册、安全下发、版本回滚和监控 |

## 三类 Agent 边界

| 名称 | 路径 | 当前定位 |
|---|---|---|
| Copilot | `/api/copilot`, `backend/app/copilot/` | 已接前端的对话、规划和审批控制面 |
| WAVE Agent（实验） | `/api/agent`, `backend/app/agent/` | 平台工具、提案与 Executor 服务端框架；尚未达到可交付状态 |
| Training Agent | `/api/jobs/agent/claim`、metrics/logs/finish | 训练边车 HTTP 协议；已有 demo，缺真实常驻 runner |

详细安全边界见 [agent-executor-protocol.md](agent-executor-protocol.md)。

## 已确认的文档/实现差异

本轮审阅已修正以下旧结论：

- TrainStudio 项目路由已经恢复，不再标记为“入口缺失”。
- 工作流已存在运行、单步调试和验证 API，但其 handler 仍主要是模拟实现。
- 架构文档中曾引用的 `scripts/mimo_cursor_proxy.py` 当前不存在；MiMo 只作为 Copilot 的 OpenAI 兼容 Provider 预设。
- 实验性 WAVE Agent 的 `runner.py` 仍读取未定义的 `Settings.llm_api_key`，不能写成已可配置的 LLM 入口。
- AutoDL create 已提交到 `dev`，不再描述为“未提交工作树”能力。

本次为代码与文档静态核验，没有重新执行全量前后端测试；测试命令与 CI 口径见 [development-and-ci.md](development-and-ci.md)。

## 下一步优先级

1. 接通 Training Agent 与 `tools/wave_train.py`，补进程守护、取消/重试、日志和 checkpoint 回写。
2. 完成 AutoDL status/snapshot/stop/release 与后台同步，再推进 ModelArts/PAI 真实作业。
3. 为工作流 handler 接入真实数据、模型和部署执行，并持久化运行历史。
4. 修复实验性 WAVE Agent 的 LLM 配置契约和 Executor 设备鉴权；明确其与 Copilot 的产品取舍。
5. 补项目 `classes`、项目级 `models` 和 `nas` 路由，或删除无法使用的侧栏入口。
6. 完成 DSL -> PyTorch、COCO 导出、OBS STS 和版本事务。
7. 把 Ascend 310 POC 接入模型发布、任务调度和设备部署生命周期。

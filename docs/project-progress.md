# 项目实现进度

**端云一体化低代码 AI 工作站（WAVE-cloud）**

| 属性 | 当前值 |
|---|---|
| 对齐日期 | 2026-07-29 |
| 审阅基线 | `dev` @ `04f5a288895dd90e31619a88ad6725f81c642f0c` + `codex/vela-skills-mcp-agent` 工作树 |
| 判断依据 | 前端路由、后端挂载、执行实现、配置契约、测试与可复核的真实环境验收记录 |

本文是项目级进度的唯一事实源。模块结构见 [architecture-overview.md](architecture-overview.md)，生产风险见 [production-readiness.md](production-readiness.md)。专题文档不得用更乐观的口径覆盖本文。

## 总体结论

WAVE-cloud 已形成较完整的产品控制面，并完成了若干真实执行闭环，但还不能表述为“生产就绪”或“全云打通”。

已经形成证据的真实链路包括：

- AutoDL 真实余额、创建、训练、状态、关机/释放和 artifact 回收；已有 4090 + YOLO11n 一轮训练验收记录。
- 华为 ModelArts 作业创建、状态/日志同步、停止和 OBS artifact 回写；华为 BSS 余额查询已接入。
- 本地 Training Agent 可认领 queued Job、拉起 `tools/wave_train.py`、上报日志/指标并结束任务；该能力需要显式启用。
- ONNX Runtime CPU 在线服务具备持久化生命周期、API Key 和真实推理；它与仍为占位实现的通用部署推理端点是两条不同链路。
- COCO 导出已经实现；DSL 到 PyTorch 已支持线性 `nn.Sequential` 子集，未知块仍会降级为 stub。
- 工作流已有一部分真实 handler；其余 handler 仍明确标记为模拟，不能把“可运行”写成“全量真实执行”。

仍需明确限制：TrainStudio 把部分参数保存在嵌套 `task_spec`，而本地 Training Agent 目前主要读取 `config_json` 顶层字段，字段未对齐时可能回退到 `coco8.yaml` 和默认参数；阿里云 PAI adapter 混用了 ModelArts/华为配置字段，尚无真实验收证据；Executor 是高风险 POC；支付、分布式限流、可靠任务队列、监控告警和多 Worker 后台任务协调尚未闭环。

## 状态口径

| 状态 | 含义 |
|---|---|
| 🟢 已实现 | 入口和执行实现都存在，并有测试、真实请求或实际产物证据 |
| 🟡 部分实现 | 控制面、适配器或部分真实路径可用，但仍有模拟、配置、可靠性或验收缺口 |
| 🔴 未闭环 | 仅设计/占位，或关键安全、执行、持久化环节不可用 |

页面存在、API 存在、模拟运行、真实执行和生产可用是五个不同层级；不使用主观完成度百分比。

## 当前能力矩阵

### 产品与交互层

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| 登录、工作区、成员、团队与角色 | 🟢 | 工作区、成员、团队、角色、回收站和档位 API/UI 已接入 |
| 项目、数据集、标注、版本与分析 | 🟢 | 上传、浏览、矩形框标注、批处理、版本和 analytics 已挂载；COCO 导出已是真实实现 |
| 项目训练入口 | 🟢 | `/projects/:projectSlug/train` 挂载 `ProjectTrainPage` / TrainStudio |
| 项目类别、项目模型与 NAS | 🔴 | `App.tsx` 未注册这些项目级路由；不要仅凭残留文件或侧栏项判定为已交付 |
| Workflows 编辑器 | 🟡 | 保存、校验、运行和单步调试可用；部分 handler 真实，其余仍为 `_simulated`；DSL 仅覆盖线性子集 |
| 模型库与 Marketplace | 🟢 | `/models`、`/marketplace` 及对应后端 MVP 已接入 |
| WAVE Agent | 🟡 | `/agent`、会话历史、Skill、Tier 2 原子审批、三类 LLM 配置、PAT、本地插件和 MCP 已接入；`/llm/status` 仅表示配置，当前没有真实 DeepSeek/盘古凭据验收 |
| Vision Events | 🔴 | PR #83 已删除相关路由与页面；旧文档不得继续列为现有模块 |
| Deploy / 在线服务 | 🟡 | ONNX CPU 服务真实可用；通用 `/api/deploy/inference` 仍是固定结果占位，端侧/云端统一发布未闭环 |
| 工作区设置 | 🟡 | account、members、teams、roles、trash、plan、usage、audit-logs、api、datasources 路由已挂载；各页成熟度需分别验收 |

### 控制与数据层

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| FastAPI、JWT、错误处理与日志 | 🟢 | 业务路由同时挂载在 `/api` 和 `/api/v1`；有请求日志、异常处理和 workspace/owner 校验 |
| 工作区、项目、文件夹、版本 | 🟢 | CRUD、嵌套文件夹、回收站、团队权限、版本和档位网关已接入 |
| OBS / 本地文件双模式 | 🟢 | OBS 配置完整时走直传/预签名，否则使用本地文件和媒体 token |
| 训练任务控制 | 🟢 | CRUD、start/migrate、claim、metrics/logs/finish、checkpoint 和后台同步接口存在 |
| 算力市场 | 🟡 | Provider 与真实钱包能力已增加，但 SKU/价格/库存仍含参考或模拟数据；不能视为真实结算系统 |
| OBS 临时访问 | 🟡 | 有 IAM 调用与代理回退契约，但当前响应不提供客户端可直接使用的路径级临时 AK/SK；不能写成完整 STS |
| 支付与订阅 | 🔴 | schema 和 stub provider 存在，无真实支付渠道与对账闭环 |
| CodeArts / 版本事务 | 🟡 | 仓库绑定和版本元数据存在；代码、数据、checkpoint 的原子提交与回滚未闭环 |

### 计算与执行层

| 能力 | 状态 | 证据与边界 |
|---|---|---|
| 本地 YOLO / Training Agent | 🟡 | 可自动认领并运行 `tools/wave_train.py`，但 TrainStudio 嵌套 `task_spec` 尚未完整映射到 runner 参数；必须核对实际命令未回退默认值 |
| AutoDL | 🟢 | 真实 create、训练、轮询、artifact、关机/释放和钱包路径已验收；生产级重试/幂等仍需加固 |
| 华为 ModelArts | 🟢 | 真实 create/status/log/stop、OBS artifact 与 BSS 钱包已验收；生产队列和精确账单仍待加强 |
| 阿里云 PAI | 🔴 | adapter 存在但配置字段映射不一致，且无真实环境验收；修复前不要开启 live |
| 工作流执行 | 🟡 | COCO、训练、模型导出等真实 handler 已增加，仍有多数 block 使用模拟结果 |
| DSL 到 PyTorch | 🟡 | 支持常见卷积、池化、BN、激活、Dropout、Linear 等线性顺序块；不是任意 DAG 编译器 |
| 本地 Executor | 🔴 | REST 注册/心跳/结果与客户端脚本存在，但 poll 不下发命令，token 契约不完整，且可执行任意命令；仅限隔离开发环境 |
| ONNX 在线推理 | 🟢 | 持久化服务生命周期、API Key、CPU Runtime 和真实 inference 已实现；目前是单机能力 |
| Ascend 310 | 🟡 | 八类模型/算法已有设备 POC；尚未接入统一任务、发布、回滚和监控生命周期 |

## 关键数据流

| 数据流 | 当前可走到的位置 | 主要缺口 |
|---|---|---|
| 数据集准备 | 上传、标注、版本、分析和 COCO 导出 | 大规模分片、数据血缘、云训练前的一致性校验 |
| 工作流 | 画布、校验、真实/模拟混合 handler、单步调试 | 其余 block 真实化、可靠运行历史、任意图编译 |
| 本地训练 | queued Job → Training Agent → runner → 日志/指标/结束 | `task_spec`→runner 参数映射、取消/恢复、隔离执行、可靠队列 |
| AutoDL | 真实钱包 → 创建 → 训练 → artifact → 关机/释放 | 幂等、失败补偿、成本对账和生产队列 |
| ModelArts | 创建 → 状态/日志 → OBS artifact → 停止 | 多 Worker 协调、失败恢复、账单对账 |
| PAI | provider adapter / payload | 配置修复、真实创建与验收、OSS artifact 闭环 |
| 在线服务 | ONNX CPU 服务创建 → Key → inference | 多实例、GPU/Ascend、滚动更新、监控与配额 |
| 端侧执行 | Executor POC 与 Ascend POC | 设备身份、命令签名/白名单、可靠下发、回滚与审计 |

## 生产就绪度

已经增加的保护：

- `WAVE_PRODUCTION=true` 时拒绝默认 JWT secret、通配 CORS 和 SQLite。
- 上传大小限制、登录锁定和 API 速率限制已存在。
- 生产 Dockerfile 使用 Gunicorn + 4 个 Uvicorn worker。
- Nginx 提供 HTTP→HTTPS 与 TLS 模板；数据库备份脚本和启动日志清理已增加。

仍然阻塞生产发布的事项：

1. 速率限制保存在进程内；4 个 worker 各自计数，必须改为 Redis 等共享存储。
2. lifespan 中的同步 worker / Training Agent 会在每个 Gunicorn worker 启动，存在重复轮询或重复执行风险。
3. `WAVE_PRODUCTION` 需要部署侧显式开启；Nginx 证书路径和域名仍是模板，不是开箱即用的 TLS。
4. 缺少可靠任务队列、分布式锁、全链路幂等、统一重试和失败补偿。
5. 缺少 Prometheus/Sentry/可用性告警、容量与故障演练、迁移回滚和恢复验收。
6. PAI、Executor、支付、端侧部署仍不能按生产能力宣传。

完整清单见 [production-readiness.md](production-readiness.md)。

## WAVE Agent、Training Agent 与 Executor 的边界

| 名称 | 路径 | 当前定位 |
|---|---|---|
| WAVE Agent | `/api/v1/agent`, `/agent`, `/api/v1/mcp` | 统一产品 Agent；内置与外部路线共用 Skills、Gateway、权限和审批 |
| Training Agent | `/api/jobs/agent/*`, `backend/app/tasks/training_agent_worker.py` | 可选启用的本地训练执行 worker，不等同于 Executor |
| Executor | 产品 router 未挂载 | 历史任意命令 POC，保持关闭且不向 Skill/MCP 暴露 |

`/api/copilot` 和 `/copilot` 是迁移兼容路径。详细协议与安全边界见
[vela-architecture.md](vela-architecture.md) 和
[agent-executor-protocol.md](agent-executor-protocol.md)。

## 下一步优先级

### P0：生产安全与可靠性

1. 将 rate limiter 和后台任务锁迁移到共享存储；确保多 Worker 只启动一个后台调度实例。
2. 把云训练/本地训练迁移到可靠队列，补取消、重试、恢复、超时、artifact 校验和失败补偿。
3. 修复 PAI 的 `ALIYUN_*` 配置映射并完成真实 create/status/log/stop/artifact 验收。
4. 收紧 Executor：设备身份、短期凭据、命令白名单/签名、容器隔离、审计；在此之前保持关闭。
5. 完成 TLS、非 SQLite 数据库、备份恢复和可观测性的部署验收。

### P1：产品闭环

1. 逐个替换工作流 `_simulated` handler，并为真实/模拟结果提供显式 UI 标识。
2. 统一 ONNX 服务、云训练 artifact、Ascend 设备和项目模型的版本/发布生命周期。
3. 接入真实支付与对账，区分参考价格、Provider 实际账单和平台计费。
4. 在真实 DeepSeek/盘古和计费 Provider 环境完成 WAVE Agent 人工验收，
   并继续验证设置页、资源链接和空状态。

## 审阅说明

本轮静态核验覆盖 `dev` 基线及 WAVE Agent 功能分支工作树。Agent 的
Fake Provider、MCP smoke 和自动化测试只作为控制面证据；没有真实凭据
与人工验收的 LLM/云 Provider 不升级为“已完成生产验收”。测试和 CI
口径见 [development-and-ci.md](development-and-ci.md)。

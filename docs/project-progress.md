# WAVE-cloud 当前进度

> 状态日期：2026-08-24
> 代码主线：`dev`。本页只记录当前可证明状态，不记录开发愿望。

## 1. 一句话结论

WAVE-cloud 已经具备较完整的计算机视觉平台控制面，并已真实跑通**数据导入/标注 → 平台训练 → 模型产物**的多类任务；AutoDL、华为 ModelArts、本地 Training Agent、CPU ONNX Serving 和 WAVE Agent 也有真实或自动化证据。当前仍不能称为“生产级多云 MLOps 平台”：可靠任务队列、分布式限流/后台任务、阿里云 PAI 实机验收、统一部署生命周期、成本对账和线上数据库稳定性仍未闭环。

## 2. 2026-08-24 Release 验证

本轮在干净 `dev` worktree 上重新执行：

| 检查 | 结果 |
|---|---|
| 后端全量 pytest | **663 passed, 3 skipped** |
| 前端 ESLint（CI 范围） | **通过** |
| 前端 Vitest | **52 files / 249 tests passed** |
| 前端 production build | **通过** |
| npm `package-lock.json` clean install | **通过** |
| pnpm strict install/build | **通过**；已补齐 CodeMirror 直接依赖并修正 esbuild build allowlist |
| 数据库 fail-fast | 新增 MySQL/PostgreSQL driver-level `DATABASE_CONNECT_TIMEOUT_SECONDS`，默认 5 秒，并有单测 |

这些结果证明当前源码可以通过现有自动化门禁；不等价于云资源、数据库、网络和真机均处于健康状态。

## 3. 能力矩阵

| 领域 | 当前状态 | 可证明事实 | 不能据此宣称 |
|---|---|---|---|
| 登录、工作区、成员、团队、角色 | **已实现** | 前后端入口、权限和持久化存在并覆盖测试 | 企业级 IAM/SSO 已完全生产化 |
| 项目与数据集 | **已实现** | 项目、数据集、文件夹路径保留、版本与数据关联可用 | 分布式数据湖/完整血缘系统 |
| 标注与导入 | **已实现** | 矩形框、YOLO/COCO 导入；多边形/分割链已经用于 Demo；压缩 COCO RLE 已修复 | 所有外部标注格式均支持 |
| Train Studio | **已验证多任务** | Detect / Segment / Classify 可进入真实 runner；五个跨学科案例已有平台训练记录 | 任意模型/任意任务都可无适配训练 |
| 本地 Training Agent | **已验证最小闭环** | claim → runner → 日志/指标 → 终态/产物回写 | 生产级可靠队列、多 Worker 协调、自动恢复已经完成 |
| 工作流 | **部分实现** | 编辑、保存、校验、单步/运行框架和部分真实 handler 存在 | 所有 block 都是真实执行；任意 DAG 都能编译 |
| 模型库 | **已实现 MVP** | 训练产物可回写模型库；模型浏览/下载/测试入口存在 | 完整 Model Registry 治理、审批、血缘、HA |
| CPU ONNX 在线服务 | **已验证单机闭环** | 持久化服务、API Key、ONNX Runtime、真实图片推理可用 | GPU/Ascend Serving、多副本、高可用、自动扩缩容 |
| WAVE Agent | **已实现控制面** | `/agent`、6 Skills、16 固定工具、PAT、MCP、proposal/审批、DeepSeek/盘古/OpenAI-compatible 选择均有测试 | 任意自然语言可直接执行 shell；所有外部 LLM 当前线上均已配置 |
| AutoDL | **已验证真实训练闭环** | 余额/实例、训练、状态、artifact、关机/释放有实测记录 | 生产级重试、补偿、账单对账完成 |
| 华为 ModelArts | **已验证真实训练闭环** | create/status/log/stop、OBS artifact、BSS 余额有实测记录 | 跨区域容灾、统一成本结算完成 |
| 阿里云 PAI | **未闭环** | Adapter、配置和控制面代码存在 | 已通过真实账号端到端训练验收 |
| Ascend 310 | **POC 已验证** | 检测、分类、分割、跟踪等八类设备验证记录存在 | 已进入统一模型发布/回滚/监控生命周期 |
| Marketplace/社区 | **MVP** | 浏览、发布/社区相关控制面存在 | 完整商业交易市场 |
| 计费/支付 | **未闭环** | 有 tier、配额、部分 Provider 钱包/费用信息 | 真实支付、退款、发票、平台账单对账完成 |
| 历史 Executor | **关闭/非产品能力** | 仓库存在通用执行器 POC | WAVE Agent 可任意执行 shell/python/docker |

## 4. 五个已完成平台训练案例

当前保留的训练记录表明，以下五类任务均经过 WAVE 平台任务链执行，并回写训练产物。详细证据见 [demo1-platform-fixes.md](demo1-platform-fixes.md)。

| 场景 | 任务/模型 | 主要结果 | 当前证据级别 |
|---|---|---:|---|
| 通信：2.4 GHz RF 频谱 | Detect / YOLO11n | mAP50 **0.934** | 完整平台训练 + ONNX |
| 医学：Kvasir-SEG | Segment / YOLO11n-seg | mask mAP50 **0.995** | 完整平台训练 + ONNX |
| 交通：MOT17 | Detect + 跟踪 runner | detector mAP50 **0.561** | 检测器平台训练；跟踪是后续运行链 |
| 化工：管道腐蚀 | Segment / YOLO11n-seg | mask mAP50 **0.747** | 完整平台训练 + ONNX |
| 集成电路：WM811K | Classify / ResNet50 | val accuracy **0.754** | 完整平台训练 |

第六个“反无人机/Ascend”方向有独立数据和设备 POC 材料，但**当前仓库没有与上述五案同等级的统一平台训练证据汇总**，因此不把它写成“6/6 已完成”。

## 5. 真实链路与边界

### 5.1 训练

当前真实链路可以概括为：

`项目/数据集 → TaskSpec → TrainingJob → 本地 Training Agent 或云 Provider → 日志/指标 → artifact → 模型库`

已知边界：

- runner 当前平台自有主链聚焦 Detect / Segment / Classify；跟踪由独立 runner 组合。
- 页面输入、TaskSpec、runner 参数和 artifact metadata 仍需持续做端到端一致性回归。
- lifespan 中嵌入 Training Agent/同步 worker 适合开发和受控部署，不应直接等同于独立可靠任务系统。

### 5.2 Agent

- 内置 `/agent` 和外部 MCP 共用固定工具网关，不暴露通用 shell。
- 训练、部署等高风险动作通过 proposal + 网页人工批准。
- DeepSeek、盘古 MaaS、OpenAI-compatible 配置相互隔离；“配置字段齐全”不等于目标模型真实可用。
- 线上 `/api/v1/agent/status` 在 2026-08-24 可返回 200，显示 6 Skills / 16 Tools；当时线上 LLM 状态仍为未配置。

### 5.3 云 Provider

- AutoDL、ModelArts：可以表述为“完成最小真实训练闭环”。
- PAI：只能表述为“已有 Adapter，等待真实账号验收”。
- SKU/价格目录和 Provider 最终账单必须区分；平台展示价格不是最终结算证明。

### 5.4 模型部署

- 当前最可信的在线推理链是单机 CPU ONNX Runtime。
- Ascend 310 已有设备 POC，但尚未并入统一部署/版本/回滚/监控生命周期。
- 不应把通用部署页面的所有选项都描述为“生产可用”。

## 6. 当前线上观察快照

这是 **2026-08-24 的一次运维快照**，不是永久状态：

| 检查 | 当时结果 |
|---|---|
| `https://wave-acvp-cloud.site/` | 可访问 |
| `/api/v1/agent/status` | 200 |
| `/api/v1/auth/providers` | 200 |
| `/api/v1/auth/me`（匿名） | 正确返回 401 |
| `/health` | 超时 |
| `POST /api/v1/auth/login` | 超时 |

从“无需数据库的接口可用、需要数据库 Session 的登录/health 阻塞”这一组合现象看，当前最优先排查对象是**生产数据库连接/连接池/网络路径**，而不是前端静态站点或 Agent 路由本身。

为避免数据库目标不可达时请求长时间挂起，源码已加入 MySQL/PostgreSQL driver-level 连接超时；这只是 fail-fast 保护，**不能替代修复生产数据库本身**。

## 7. 生产/比赛前剩余事项

### P0：必须处理

1. **恢复并验证线上数据库链路**：登录、`/health`、真实账号基本 CRUD 都要通过。
2. **保留可复核 CodeArts 证据**：需求、代码、单测、部署/流水线等必须来自真实 CodeArts 操作，不生成替代截图。
3. **冻结比赛 release commit**：测试通过后再打 tag，避免把中间状态标成最终版。
4. **提交材料 secret scan**：只打包当前 tracked source，不携带 `.git` 历史、`.env`、云凭据、签名材料和本地数据。

### P1：比赛展示后仍值得继续完善

- 将 Web worker 中的后台任务拆成独立 worker/队列。
- 将进程内限流迁移到 Redis 等共享状态。
- 完成 PAI 真实验收。
- 完成统一任务重试/取消/超时/恢复/补偿。
- 将 ONNX/Ascend 发布纳入统一模型生命周期。
- 补齐监控、告警、备份恢复与故障演练。
- 完成真实平台计费/退款/对账，而不是只展示 Provider 信息。

## 8. 不再使用的误导性表述

以下说法不应出现在 README、答辩或宣传材料中：

- “WAVE 已经完整支持三大云并生产可用。”
- “六个行业案例全部完成同等级端到端部署。”
- “所有 Workflow block 都是真实执行。”
- “WAVE Agent 能直接执行任意系统命令。”
- “Ascend 310 已经作为平台统一生产 Serving 后端。”
- “当前线上系统完全健康。”

建议使用更精确的表述：**WAVE 已完成多任务平台训练、两类真实云训练 Provider、单机 ONNX Serving、Agent/MCP 控制面和 Ascend 设备 POC；生产可靠性与部分 Provider/部署闭环仍在收口。**

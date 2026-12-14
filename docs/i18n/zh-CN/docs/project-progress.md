# WAVE-cloud 当前进度

[English](../../../project-progress.md) · **简体中文** · [繁體中文](../../zh-TW/docs/project-progress.md) · [日本語](../../ja/docs/project-progress.md) · [Français](../../fr/docs/project-progress.md) · [Español](../../es/docs/project-progress.md)

| 属性 | 当前值 |
|---|---|
| 对齐日期 | 2026-07-31 |
| 代码基线 | 公开发布基线：`main` @ `08362e2`；发布准备改动累积在 `dev`（分支口径见 #181）。下面的能力矩阵**最后一次逐条核对**是 2026-07-31 的 `dev` @ `e5248b3`，其后 main 与 dev 都已前进且未重新逐条复核——矩阵刷新跟踪在 #186 |
| 总体结论 | 已形成完整度较高的控制面和若干真实执行闭环；**尚未生产就绪，也不能表述为三云、端云、计费和全量工作流均已打通** |

本文是项目级状态和生产风险的唯一事实源。架构见 [architecture-overview.md](architecture-overview.md)，Agent 见 [agent.md](agent.md)。

## 能力矩阵

| 领域 | 状态 | 当前事实与边界 |
|---|---|---|
| 登录、工作区、成员、团队、角色、回收站 | 已实现 | 前后端入口、权限和持久化已接入 |
| 项目、数据集、矩形框标注、版本、分析、COCO 导出 | 已实现 | 主要数据闭环可用；大规模数据血缘和分布式存储不在当前闭环内 |
| 项目训练页与训练架构画布 | 已实现控制面 | 可创建任务和配置架构；不同执行器仍需保证 TaskSpec 参数完整映射 |
| Workflows 编辑、校验、单步与运行 | 部分实现 | COCO、训练、模型导出等有真实 handler；其余仍含明确模拟 handler；DSL 只支持线性 `nn.Sequential` 子集 |
| 场景化工作流助手 | 已实现草稿生成 | 可询问影响 DAG 的关键变量并生成经校验的可编辑草稿；不等于工作流内所有块均可真实执行 |
| 模型库、Marketplace | 已实现 MVP | 基础浏览、上传和社区流程存在；不等于完整商业市场 |
| WAVE Agent | 部分实现 | `/agent`、6 个 Skills、16 个固定工具、PAT、MCP、Tier 2 proposal、人工审批与幂等执行已接入；真实 DeepSeek/盘古可用性仍须以 `/llm/test` 和目标环境验收为准 |
| 本地 Training Agent | 部分实现 | 可认领 queued Job、运行 `tools/wave_train.py`、回传日志/指标/终态；可靠队列、取消恢复、隔离和多 Worker 协调未闭环 |
| AutoDL | 已实现真实闭环 | 已验证余额、创建、训练、状态、artifact、关机/释放；生产级重试、补偿和账单对账仍待加固 |
| 华为 ModelArts | 已实现真实闭环 | 已验证 create、status/log、stop、OBS artifact 和 BSS 余额；跨地域、容灾和精确计费未闭环 |
| 阿里云 PAI | 未闭环 | Adapter 与独立 `ALIYUN_*` 配置存在，但尚无真实账号端到端验收；不能标为可用 |
| 算力市场与价格 | 部分实现 | Provider 生命周期和部分真实钱包可用；SKU、库存和参考价格仍含本地目录，最终费用以 Provider 账单为准 |
| ONNX 在线服务 | 已实现单机闭环 | 持久化服务、一次性 API Key、CPU ONNX Runtime 和真实图片推理可用；不是高可用、多实例、GPU 或 Ascend Serving |
| 通用部署推理 | 未闭环 | 仍有占位/固定结果路径，不能与真实 ONNX Serving 混写 |
| Ascend 310 | 部分实现 | 八类模型/算法已有设备 POC；未进入统一任务、发布、回滚和监控生命周期 |
| Executor | 未闭环 | 历史客户端可执行 shell/python/docker，但产品 router 未挂载，设备凭据、命令队列、白名单和 sandbox 不完整；仅限隔离审计 |
| 支付、订阅与平台对账 | 未闭环 | Schema/Stub 存在，无真实支付、退款和对账闭环 |
| Vision Events、项目 NAS/类别等残留页面 | 未闭环或已移除 | 以 `App.tsx` 实际路由为准，不根据残留文件宣称已交付 |

## 已有真实证据

- AutoDL：4090 + YOLO11n 一轮训练，覆盖实例创建、日志/状态、产物和释放。
- ModelArts：真实训练作业、状态/日志、停止、OBS 产物和 BSS 余额查询。
- 本地训练：Training Agent 可拉起真实 YOLO runner 并回写任务状态。
- 模型发布：单机 CPU ONNX Runtime 可加载模型并执行真实推理。
- Ascend 310：检测、分类、分割、跟踪等八类工程 POC。

一次验收证明对应最小链路可运行，不证明生产调度、容灾、所有地域/规格或成本结算已完成。

## 关键边界

### Agent 与执行器

- WAVE Agent 只调用固定 schema 工具；训练和部署先生成 proposal，再由登录网页的人批准。
- MCP 没有批准、Shell、Python、Docker 或 Executor 工具。
- Training Agent 只执行已创建训练任务，不接收自然语言。
- Executor 是未挂载的高风险历史 POC，不属于当前产品 Agent。

### 云与费用

- AutoDL、ModelArts 可表述为“完成最小真实训练闭环”，不可表述为“生产级多云调度平台”。
- PAI 只能表述为“Adapter 待真实验收”。
- 参考 SKU/价格、模拟余额和 payload 预览必须显式标识来源。
- 浏览器、TaskSpec、聊天、数据库 payload 和日志不得保存云密钥。

### 训练与工作流

- 页面参数、TaskSpec、runner 命令和 artifact metadata 必须一致；不得静默回退 `coco8.yaml` 或默认参数。
- 工作流返回值必须标记真实、模拟、POC 或占位来源。
- 场景助手生成的是可编辑草稿，不代表对应模型、数据源、ROI 或处理器已经配置。

## 生产阻塞项

| 优先级 | 阻塞项 | 关闭标准 |
|---|---|---|
| P0 | 速率限制为进程内状态 | 迁移到 Redis 等共享存储，并通过跨 worker 并发测试 |
| P0 | lifespan 后台 worker 会随 Gunicorn worker 重复启动 | 拆为独立服务或使用分布式锁，证明同一任务只执行一次 |
| P0 | 云训练/本地训练缺少统一可靠队列 | 完成持久队列、幂等、取消、超时、重试、恢复、失败补偿和 artifact 校验 |
| P0 | TaskSpec 到 runner 参数存在多层映射 | 端到端断言页面输入、执行命令和产物 metadata 一致 |
| P0 | Executor 任意命令风险 | 保持关闭，直至设备短期身份、签名/白名单、sandbox、配额和审计完成 |
| P0 | PAI 无真实验收 | 完成 create/status/log/stop/OSS artifact/释放和失败场景验收 |
| P0 | 生产配置仍依赖人工正确设置 | 强制 `WAVE_PRODUCTION=true`、真实 TLS、非 SQLite、Secret 注入和迁移/回滚验收 |
| P1 | 可观测性与恢复不足 | 完成指标、追踪、告警、值班、备份加密、恢复和故障演练 |
| P1 | 支付与成本闭环缺失 | 完成支付、退款、配额、预算告警、Provider 账单和平台对账 |
| P1 | 模拟/真实边界易混淆 | API/UI 显式标识来源，生产环境禁止无意使用模拟路径 |

已实现但不充分的保护包括：生产模式拒绝默认 JWT、通配 CORS 和 SQLite；上传限制、登录锁定、请求限流、Gunicorn 镜像、Nginx TLS 模板和备份脚本均已存在。

## 下一步

1. 先完成共享限流、独立任务 worker、可靠队列和 TaskSpec 单一映射。
2. 修复并真实验收 PAI；补 AutoDL/ModelArts 的幂等、补偿、成本和故障场景。
3. 逐个替换工作流模拟 handler，并统一模型、artifact、ONNX 与 Ascend 发布生命周期。
4. 完成生产 TLS、数据库、监控、备份恢复和容量/故障演练。
5. 在真实 DeepSeek/盘古和计费 Provider 环境完成 Agent 与费用人工验收。

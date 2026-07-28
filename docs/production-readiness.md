# 生产部署就绪度

| 属性 | 当前值 |
|---|---|
| 审阅日期 | 2026-07-26 |
| 代码基线 | `dev` @ `cd55986119bfb2dabf556fc0986f21e6099c2fae` |
| 结论 | **尚未生产就绪；可用于受控开发/验收环境** |

本文只记录生产门槛、已实现保护和未关闭风险。功能完成度以 [project-progress.md](project-progress.md) 为准，部署方式以 [deploy-network.md](deploy-network.md) 为准。

## 已实现的生产保护

- `WAVE_PRODUCTION=true` 时，默认 JWT secret、通配 CORS 和 SQLite 会阻止服务启动。
- 已有上传大小限制、登录失败锁定、请求速率限制和数据库连接池配置。
- `deploy/Dockerfile` 使用 Gunicorn + 4 个 Uvicorn worker。
- Nginx 提供 HTTP→HTTPS 与 TLS 配置模板。
- 已有数据库备份脚本、启动日志清理和前端覆盖率阈值。
- `/api` 与 `/api/v1` 当前并行提供，便于迁移到版本化 API。

这些控制降低了误配置风险，但不等于完成了生产部署验收。

## 发布阻塞项

| 优先级 | 风险 | 当前事实 | 关闭标准 |
|---|---|---|---|
| P0 | 多进程限流失真 | limiter 使用进程内内存；4 个 worker 分别计数 | 使用 Redis 等共享存储，并有跨 worker 并发测试 |
| P0 | 后台任务重复执行 | lifespan 会在每个 Gunicorn worker 启动同步 worker / Training Agent | 独立 worker 或分布式锁；证明同一 Job 只被执行一次 |
| P0 | 任务可靠性 | 云训练和本地训练缺少统一持久队列、幂等、重试和失败补偿 | 队列、超时、取消、重试、恢复和 artifact 校验全部可审计 |
| P0 | 训练参数完整性 | TrainStudio 的部分字段嵌套在 `task_spec`，本地 worker 读取顶层字段，可能回退到 `coco8.yaml`/默认参数 | 单一 TaskSpec 映射；端到端断言页面参数、runner 命令和产物 metadata 一致 |
| P0 | Executor 远程命令风险 | 客户端可运行 shell/python/docker；poll/token 契约尚未闭环 | 默认关闭；设备身份、短期凭据、签名/白名单、隔离和完整审计 |
| P0 | PAI 配置不一致 | adapter 混用了 ModelArts/华为字段，尚无真实验收 | 只使用 `ALIYUN_*` 契约并完成 create/status/log/stop/artifact 实测 |
| P0 | 部署配置并非自动安全 | 必须显式设置 `WAVE_PRODUCTION=true`；TLS 域名/证书仍是模板 | 部署清单强制 production 模式、真实证书、非 SQLite 数据库和 secret 注入 |
| P1 | 可观测性不足 | 无完整 Prometheus/Sentry/可用性告警闭环 | 指标、日志、追踪、告警、值班与故障演练均有验收记录 |
| P1 | 数据恢复未验收 | 有备份脚本，但未见定期备份、加密、恢复演练和迁移回滚证据 | 定时备份、保留策略、恢复 RTO/RPO 和回滚演练通过 |
| P1 | 计费与支付 | Provider 钱包部分真实，平台支付/对账仍为 stub | 支付、退款、对账、幂等和异常账单流程完成 |
| P1 | 模拟/真实边界 | 工作流、SKU/价格和部分部署端点仍含模拟结果 | API/UI 显式标识来源；生产环境禁止无意使用模拟路径 |

## 云与执行能力的宣传边界

| 能力 | 可以表述 | 不可以表述 |
|---|---|---|
| AutoDL | 已完成真实创建、训练、状态、artifact、关机/释放和钱包验收 | 已具备生产级调度与计费平台 |
| 华为 ModelArts | 已完成真实作业、状态/日志、停止、OBS artifact 和 BSS 钱包验收 | 已完成全场景、全地域和生产级容灾 |
| 阿里云 PAI | adapter 已存在，待修复配置并实测 | 已打通真实 PAI 训练闭环 |
| ONNX Serving | 单机 CPU Runtime 可真实推理，服务和 Key 可持久化 | 已完成多实例/GPU/Ascend 的生产 serving |
| Ascend 310 | 已有八类设备 POC 证据 | 已接入统一发布、回滚、监控和精度验收平台 |
| Executor | 隔离开发环境中的实验性 POC | 安全的通用远程执行代理 |

## 上线前最小验收

### 配置与密钥

- [ ] 强制 `WAVE_PRODUCTION=true`，服务能拒绝默认 secret、`*` CORS 和 SQLite。
- [ ] JWT、数据库、OBS、云 Provider 和第三方密钥全部由 secret manager 注入并完成轮换演练。
- [ ] Nginx 使用真实域名和证书；HTTP 只能重定向，HSTS/安全响应头按环境验收。

### 数据与任务

- [ ] 数据库 migration、rollback、备份与恢复在副本环境通过。
- [ ] 同一个 Job 在多 Web worker 和重启条件下不会重复运行。
- [ ] 取消、超时、失败重试、断点恢复、artifact checksum 和资源释放都有自动化测试。

### 安全与流量

- [ ] 共享限流在多 worker/多实例下有效；登录、上传、推理和高成本操作分别限额。
- [ ] Executor 默认关闭；若启用，完成威胁建模、最小权限、网络隔离和命令审计。
- [ ] 上传内容类型、解压、模型加载和推理输入完成恶意样本测试。

### 运行与响应

- [ ] 指标、日志、追踪、错误采集、告警和值班手册齐全。
- [ ] 完成容量、压力、故障注入和云 Provider 降级演练。
- [ ] 明确 SLO、RTO、RPO、数据保留和事故响应负责人。

## 文档维护规则

1. 本文只维护当前门槛，不保留阶段日报式完成记录。
2. 修复代码后，只有验收证据满足“关闭标准”才删除阻塞项。
3. 历史评估应放在索引的“历史快照”区，并在标题下标注基线与非当前状态。
4. 不把配置模板、adapter 存在、模拟响应或单次 POC 写成生产可用。

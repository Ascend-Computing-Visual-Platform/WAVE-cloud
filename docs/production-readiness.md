# 生产就绪状态

> 状态日期：2026-08-24。本文是“生产/公开演示是否可放行”的门禁，不是功能列表。

## 当前结论

**源码质量门禁通过，生产运行门禁未全部通过。**

当前最明确的阻塞是：公开域名的静态站点和部分无数据库 API 可达，但 `/health` 与登录请求在 2026-08-24 观察中超时，必须先恢复生产数据库链路再称为“线上健康”。

## 已有保护

- `WAVE_PRODUCTION=true` 时拒绝默认/过短 JWT secret。
- 生产模式拒绝 SQLite。
- 生产 CORS 必须为 HTTPS 且禁止 `*`。
- 测试登录、Huawei IAM demo 等生产危险开关会被拒绝。
- 登录失败锁定、上传大小限制、请求限流已实现。
- MySQL/PostgreSQL 连接支持 driver-level `DATABASE_CONNECT_TIMEOUT_SECONDS`，默认 5 秒，避免目标不可达时请求长时间挂起。
- 云凭据、LLM Key、签名材料应通过环境/Secret 注入；`.env` 与常见密钥文件类型已被 Git 忽略。
- WAVE Agent 通过固定工具、scope/tenant/tier、proposal/审批控制写操作，不向 MCP 暴露通用 shell。

## 当前硬阻塞

| 优先级 | 项目 | 放行标准 |
|---|---|---|
| P0 | **生产数据库链路异常** | `/health` 快速返回 200；真实登录、workspace/project 最小 CRUD 正常；无连接池耗尽/网络超时 |
| P0 | Web worker 内嵌后台任务 | 独立 worker/可靠队列，或至少保证目标生产部署中不会重复消费同一任务 |
| P0 | 进程内限流 | 多 worker 环境使用共享状态（如 Redis）并通过并发验证 |
| P0 | 云/本地训练可靠性 | 幂等、取消、超时、重试、恢复、失败补偿、artifact 校验形成统一约束 |
| P0 | 阿里云 PAI 未实机验收 | 真实账号完成 create/status/log/stop/OSS artifact/资源释放 |
| P1 | 统一模型部署生命周期 | ONNX/Ascend 等纳入版本、回滚、监控、健康检查 |
| P1 | 可观测性与恢复 | 指标、追踪、告警、备份、恢复演练、值班流程 |
| P1 | 成本/支付 | Provider 账单、平台计费、预算告警、退款/对账闭环 |

## 2026-08-24 线上观察

| URL/行为 | 当时结果 | 解释 |
|---|---|---|
| `https://wave-acvp-cloud.site/` | 可访问 | Nginx/静态前端链路可用 |
| `/api/v1/agent/status` | 200 | FastAPI 路由和 Agent 状态链可用 |
| `/api/v1/auth/providers` | 200 | 无 DB 的认证配置接口可用 |
| `/api/v1/auth/me`（匿名） | 401 | 鉴权保护工作正常 |
| `/health` | 超时 | 数据库硬依赖检查被阻塞 |
| `POST /api/v1/auth/login` | 超时 | DB Session 路径被阻塞 |

该组合证据优先指向数据库连接/连接池/数据库网络，而不是整个站点宕机。源码的连接超时修复只负责 fail-fast，不能修复远端数据库本身。

## Release 前操作清单

1. 服务器/CloudShell 中验证数据库地址 DNS、端口、安全组、数据库实例状态和账号权限。
2. 容器内直接执行数据库 `SELECT 1`。
3. 执行 Alembic 当前 revision / upgrade 检查。
4. 验证 `/health`、登录、workspace/project CRUD、数据上传、一次推理/训练读取链。
5. 检查 Nginx/API 日志和 DB 连接池错误。
6. 完成 secret scan。
7. 使用当前 release commit 生成干净源码包。
8. 保存真实部署/CodeArts/云控制台证据，不生成替代截图。

## 不能用源码测试替代的验收

以下必须在目标环境完成：

- ECS/容器到数据库的真实网络连通。
- 生产域名/TLS/Nginx。
- 真实 AutoDL/ModelArts/PAI 账号状态。
- WAVE Agent 所选 DeepSeek/盘古模型的真实 API 调用。
- Ascend 真设备。
- WAVE-app HarmonyOS 真机。
- CodeArts 开发过程记录与截图。

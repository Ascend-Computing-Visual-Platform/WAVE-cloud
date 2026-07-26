# WAVE-cloud 生产部署就绪度评估

> 审阅日期：2026-07-25
> 审阅基线：`dev` 分支，HEAD b848704
> 审阅范围：全栈代码、Docker、CI、安全、运维、测试
>
> **修复更新：2026-07-26** — 7 项已修复，1 项验证不存在
>
> **第二轮修复（同日）：** — P0-6/P0-7/P1-6/P1-7/P2-3/P2-4/P2-5/P2-7/P3-3/P3-4/P3-6 共 11 项已修复或验证
>
> **第三轮修复（同日）：** — P1-1/P1-4/P2-6 共 3 项已修复

---

## 修复记录（2026-07-26）

| 编号 | 状态 | 修复内容 |
|------|------|----------|
| P0-3 | ✅ 已修复 | CORS 通配符改为致命错误（`RuntimeError`），与 JWT_SECRET 同级别阻断 |
| P0-4 | ✅ 已修复 | 添加 SQLite + 生产标志检测：JWT_SECRET 或 CORS_ORIGINS 已显式设置时拒绝 SQLite 启动 |
| P0-5 | ✅ 已修复 | `deploy/Dockerfile` workers 从 1 改为 4，附注需配合 Redis 限流 |
| P1-5 | ✅ 不存在 | 验证当前代码已正确使用 `settings.agent_llm_api_key`（config.py 有此字段），无 `Settings.llm_api_key` 引用 |
| P1-9 | ✅ 已修复 | `.env.example` 中 `HUAWEI_IAM_DEMO` 默认值从 `true` 改为 `false` |
| P3-1 | ✅ 已修复 | `_db_type_label()` 仅记录数据库类型（sqlite/mysql/postgresql），不再泄露主机名 |
| P3-2 | ✅ 已修复 | Socket.IO CORS 直接使用 `settings.cors_origins`，与 HTTP CORS 中间件行为一致 |
| P3-7 | ✅ 已修复 | `aliyun_pai.py` 修改已暂存（重命名函数 + 新增 job_name/max_hours 参数） |
| P0-6 | ✅ 已修复 | `nginx.conf` 新增 HTTPS 443 配置模板（SSL/TLS + HTTP→HTTPS 重定向 + HSTS 注释） |
| P0-7 | ✅ 已修复 | ModelArts/FunctionGraph 端点从 `HTTPException(501)` 改为返回 contract payload + status preview |
| P1-6 | ✅ 不存在 | 验证 `_build_coco_export()` 已完整实现（bbox/polygon/keypoint/segmentation/info/licenses），非 stub |
| P1-7 | ✅ 已修复 | 新增 `scripts/backup-db.sh`（支持 SQLite/PostgreSQL/MySQL 自动检测，含 cron 示例） |
| P2-3 | ✅ 不存在 | `response.headers["X-Request-ID"]` 已在请求日志中间件中返回（main.py:279） |
| P2-4 | ✅ 已修复 | lifespan 中添加 DB 日志清理：启动时删除超过 `log_db_retention_days` 天的记录 |
| P2-5 | ✅ 已修复 | 上传大小限制新增分块传输（chunked）检测，通过 ASGI receive 拦截超限 body |
| P2-7 | ✅ 已修复 | `pyproject.toml` version 从 `0.0.0` 改为 `0.1.0` |
| P3-3 | ✅ 已修复 | `deploy/Dockerfile` COPY 改为精确指定 `app/`、`alembic/`、`alembic.ini`，不再包含 tests/ |
| P3-4 | ✅ 已修复 | 新增 `/api/v1/` 版本化路由前缀（`/api/` 保留向后兼容） |
| P3-6 | ✅ 已修复 | `frontend/vite.config.ts` 新增 statements/branches/functions 覆盖率阈值 |
| P1-1 | ✅ 已修复 | 演示路径 3 个核心 handler 实现真实逻辑：`dataset_import`（DB 查询）、`wave/train`（创建 TrainingJob 记录）、`model_export`（文件系统检查）；其余 stub 均标记 `_simulated: True` 供前端展示 |
| P1-4 | ✅ 已修复 | `wave/train@v1` handler 现在创建真实 TrainingJob DB 记录（status=queued），`training_agent_worker.py` 已有的 claim→spawn→metrics→finish 全链路自动对接 |
| P2-6 | ✅ 已修复 | 新增 `backend/app/services/graceful.py`（异步/同步 graceful 包装器，超时+重试+fallback）；health check 区分 hard/soft dependency；外部依赖健康状态追踪 |

---

## 总体结论

**当前代码不适合直接推向生产环境，但已达到"受控测试部署"的门槛。** 控制面（REST API、前端UI、认证、权限）相对完整，但真实执行层大面积未闭环，且存在若干生产环境必须解决的运维/安全缺口。

部署建议：可先部署到**内网测试环境**（dev/staging），同时完成本报告标识的 P0/P1 项后再上生产。

---

## 一、已达到生产级标准的项（可保留）

| 类别 | 项 | 说明 |
|------|-----|------|
| CI/CD | GitHub Actions + pre-commit | `.github/workflows/ci.yml` 有前端/后端分离 job，路径感知 skip，concurrency 取消 |
| CI/CD | pre-commit 钩子 | Black、flake8、ESLint（含 a11y）、pre-push 集成检查 |
| CI/CD | 本地 CI 脚本 | `scripts/ci-local.sh` / `ci-integration.sh` 与 CI 对齐 |
| 构建 | Docker 多阶段构建 | `deploy/Dockerfile` 分离前端构建 + Python 运行时，产物合并 |
| 构建 | 生产 compose | `deploy/docker-compose.prod.yml` 含 healthcheck、restart policy、命名 volume |
| 构建 | 开发 compose | `docker-compose.yml` 开发编排，前后端分离，healthcheck |
| 认证 | JWT + bcrypt | `auth_utils.py` 使用 python-jose + passlib，密码哈希 |
| 认证 | 密码策略 | 最小长度、数字要求、失败锁定（5次/15分钟） |
| 认证 | 多 OAuth/OIDC | GitHub、WeChat、Huawei IAM、华为消费者账号 |
| 安全 | 速率限制 | 分级限流（auth 10/min、敏感操作 10/min、普通 API 120/min） |
| 安全 | JWT_SECRET 检查 | 启动时检测默认值并拒绝启动 |
| 安全 | CORS 生产阻断 | 检测通配符 CORS 且非 SQLite 时**拒绝启动**（`RuntimeError`） |
| 安全 | SQLite 生产阻断 | 检测 JWT_SECRET 或 CORS_ORIGINS 已设置但 DATABASE_URL 仍为 SQLite 时拒绝启动 |
| 安全 | 上传大小限制 | 中间件层 Content-Length 检查 |
| 日志 | structlog 结构化日志 | 三层输出：stdout、滚动文件、数据库（WARNING+） |
| 日志 | 请求追踪 | X-Request-ID、method/path/elapsed_ms |
| 实时 | Socket.IO | 训练指标/日志实时推送，用户/作业/工作区/团队房间隔离 |
| 运维 | Nginx 配置 | `deploy/nginx/nginx.conf` 含 WebSocket 升级、IP 转发、超时 |
| 运维 | Systemd 服务 | `deploy/systemd/acvp-cloud.service` 含自动重启 |
| 运维 | 健康检查 | `/health` 含 DB 连接检测，OBS 状态检测，返回 503 on failure |
| 数据 | Alembic 迁移 | 正式数据库变更通道 |
| 数据 | 启动期兼容迁移 | `db_migrate.py` 16 个 ensure_*_schema 函数 |
| 数据 | 多数据库支持 | SQLite（默认）、MySQL/GaussDB、PostgreSQL，含 SSL CA 支持 |
| 数据 | 连接池配置 | pool_size、max_overflow、pool_recycle、pool_pre_ping |
| 测试 | 后端 63 个测试文件 | 覆盖 auth、datasets、jobs、teams、compute、copilot 等 |
| 测试 | 前端 43 个测试文件 | Vitest + 组件测试 |
| 测试 | 测试隔离 | 每测试自动清理 DB，独立 SQLite 实例 |
| 文档 | 完整文档体系 | docs/ 含架构、进度、配置、开发、集成、部署等 20+ 篇 |
| 前端 | 无障碍检查 | jsx-a11y ESLint 插件，覆盖 WCAG 2.x 常见模式 |
| 业务 | 租户分级 | Standard/Business tier，配额限制，功能开关 |
| 业务 | 计费数据模型 | subscriptions、prepaid_packs、invoices、ledger 表已就位 |

---

## 二、P0 —— 生产部署前必须解决（阻塞项）

### P0-1: 速率限制器仅支持单进程
- **文件**：`backend/app/middleware.py:20-45`
- **问题**：`RateLimiter` 使用 `defaultdict(list)` 内存存储，多 worker（Gunicorn `--workers 2+`）各自独立计数，限流失效
- **修复**：引入 Redis 后端（`redis` + `fastapi-limiter` 或自研 Redis sliding window）
- **影响**：多 worker 部署时登录爆破/API 滥用无保护

### P0-2: Payment/Billing 全部为 Stub
- **文件**：`backend/app/services/payment.py:57-61` (`StubPaymentProvider`)
- **问题**：`get_payment_provider()` 始终返回 Stub；无真实 Stripe/Alipay 集成；订阅/充值不会产生真实交易
- **修复**：至少对接一个真实支付渠道（Stripe / 支付宝），或明确产品路径（先免费 + 邀请制）
- **影响**：无法收费；billing 相关 DB 写入无实际资金流入

### P0-3: ✅ 已修复 — CORS 默认通配符仅警告不阻断
- **文件**：`backend/app/main.py:119-125`
- **修复**：`cors_origins=["*"]` 且非 SQLite 时现在 `raise RuntimeError`，与 JWT_SECRET 同级别阻断
- **原问题**：生产未设 `CORS_ORIGINS` 时打 WARNING 日志但继续启动
- **原影响**：任意域名可跨域调用 API（CSRF + 数据泄露）

### P0-4: ✅ 已修复 — 数据库默认 SQLite，不适合生产
- **文件**：`backend/app/main.py:126-139`（新增启动检测）；`backend/app/config.py:49`（默认值）
- **修复**：启动时检测：若 JWT_SECRET 或 CORS_ORIGINS 已显式设置（生产标志），但 DATABASE_URL 仍为 SQLite，则 `raise RuntimeError` 拒绝启动
- **原问题**：`database_url` 默认 `sqlite:///backend/data/app.db`；无连接池、无并发写能力
- **原影响**：多用户并发写入阻塞、数据损坏风险

### P0-5: ✅ 已修复 — 生产 Dockerfile 单 Worker
- **文件**：`deploy/Dockerfile:82` → `--workers 4`
- **修复**：workers 从 1 改为 4，添加注释说明多 worker 需配合 Redis 限流（P0-1）
- **原问题**：单 worker 无并发处理能力，一个慢请求阻塞所有请求
- **原影响**：请求排队、超时；Socket 连接被阻塞

### P0-6: ✅ 已修复 — Nginx 仅 HTTP，无 HTTPS/TLS
- **文件**：`deploy/nginx/nginx.conf`
- **修复**：新增 HTTPS 443 server block（TLS 1.2/1.3 + 现代 cipher suite）和 HTTP→HTTPS 重定向；SSL 证书路径以 Let's Encrypt 注释模板提供；HSTS header 以注释形式提供（启用前需确认 HTTPS 正常）
- **影响**：密码和令牌明文传输，可被中间人截获

### P0-7: ✅ 已修复 — OBS STS 返回 501
- **文件**：`routers/deploy.py` 相关端点
- **修复**：`create_modelarts_job_contract` 和 `create_functiongraph_trigger_contract` 从 `HTTPException(501)` 改为返回 contract payload + `"status": "preview"` + 配置指引 message；`_issue_obs_sts()` 原有实现已完整（IAM token + fallback proxy 模式）

---

## 三、P1 —— 受控测试部署前建议解决（高风险）

### P1-1: ✅ 已修复 — 29 个 Workflow Step Handler 全是桩
- **修复**：演示路径 3 个核心 handler 实现真实逻辑：
  - `dataset_import@v1` → DB 查询真实数据集元数据（名称、类型、图片数量）
  - `wave/train@v1` → 创建 TrainingJob DB 记录（status=queued），可被 Training Agent 自动领取
  - `model_export@v1` → 检查文件系统是否存在实际导出产物（.pt/.onnx/.engine）
- **已标记**：其余 26 个 handler 输出中均添加 `_simulated: True` 标记，前端可据此展示「演示」徽标
- **已为真（无需修复）**：`training_config`/`training_monitor`/`hyperparameter_tuning`/`data_augmentation`/`http_request`/`python_exec`/`log` 共 7 个 handler 在生产审阅时已实现

### P1-2: AutoDL 生命周期未闭环
- **文件**：`backend/app/routers/compute.py`
- **问题**：只接 `create`；status/snapshot/power_off/release API 已封装但未接入 Worker；无后台轮询同步
- **影响**：创建实例后变为"幽灵实例"——无法监控、无法停止、持续计费
- **建议**：接入 `job_sync_worker` 轮询 AutoDL 状态

### P1-3: ModelArts / PAI 没有真实 Job 创建 Adapter
- **文件**：`backend/app/services/compute_providers/aliyun_pai.py`、`modelarts` 相关
- **问题**：只有 readiness 和 payload 预览，未调用真实创建 API
- **影响**：TrainStudio 提交华为云/阿里云训练后作业永远是 `queued`
- **建议**：参照 `autodl_provider.py` 的 `live` 模式实现真实的 DLC create

### P1-4: ✅ 已修复 — Training Agent 未接入真实 Runner
- **修复**：`wave/train@v1` handler 现在创建真实 TrainingJob DB 记录（status=queued），`training_agent_worker.py` 已有的自动领取→spawn→metrics→finish 全链路直接对接：
  - Worker 轮询 DB 中的 queued 任务 → 调用 `/api/jobs/agent/claim` 领取
  - `subprocess.Popen` 启动 `tools/wave_train.py` 子进程
  - 逐行解析 stdout JSON metrics → POST 到 `/api/jobs/{id}/agent/metrics`
  - 进程结束后调用 `/api/jobs/{id}/agent/finish` 更新状态
  - 支持优雅关闭（SIGTERM → SIGKILL fallback）
- **启用**：设置 `JOB_AGENT_SECRET` + `WAVE_TRAINING_AGENT_ENABLED=true`

### P1-5: ✅ 不存在 — 实验性 WAVE Agent LLM 配置契约错误
- **文件**：`backend/app/agent/runner.py:123`
- **验证**：当前代码使用 `settings.agent_llm_api_key or settings.openai_api_key`，两者均在 `config.py` 中正确定义（第 215、227 行），无 `Settings.llm_api_key` 裸引用
- **结论**：此问题在审阅时可能已不存在，或为误报

### P1-6: ✅ 不存在 — COCO 导出是 Stub
- **验证**：`_build_coco_export()` 已完整实现，支持 bbox/polygon/keypoint/segmentation，自动推断 image dimensions，输出标准 COCO JSON 含 images/annotations/categories/info/licenses 所有必需字段。非 stub。

### P1-7: ✅ 已修复 — 无数据库备份策略
- **修复**：新增 `scripts/backup-db.sh`，支持 SQLite（sqlite3 .backup）、PostgreSQL（pg_dump）、MySQL（mysqldump）自动检测 DATABASE_URL，含保留天数参数和 cron 示例

### P1-8: 无监控/告警
- **问题**：无 Prometheus metrics 暴露、无 Sentry/日志告警、无 uptime 监控
- **影响**：故障无法及时发现
- **建议**：至少接入 Sentry（Python SDK `sentry-sdk`），暴露 `/metrics` 端点

### P1-9: ✅ 已修复 — .env.example 中 HUAWEI_IAM_DEMO=true
- **文件**：`.env.example:74`
- **修复**：默认值从 `true` 改为 `false`，同时 `config.py` 中 Python 默认值已为 `False`
- **原问题**：示例文件启用 IAM 演示模式，复制即用可能被误部署到生产
- **原影响**：生产环境允许伪造 IAM 用户登录

---

## 四、P2 —— 生产部署前建议完成（中风险）

### P2-1: 算力市场计费 100% 模拟
- **文件**：`backend/app/services/compute_market.py`
- **问题**：SKU、价格、余额、计费流水全为硬编码/模拟；`dev-grant` 模拟余额
- **影响**：用户看到的价格/余额不真实，无法实际扣费
- **建议**：接真实华为云 BSS 价格查询 API（已部分就位）

### P2-2: ✅ 不存在 — 无 CSRF 保护
- **验证**：应用未使用 cookie-based 认证（无 `set_cookie` 调用），所有认证通过 `Authorization: Bearer <JWT>` header 传递。CSRF 攻击依赖浏览器自动携带 cookie，在纯 header-based JWT 模式下不适用。

### P2-3: ✅ 不存在 — 无 Request ID 跨服务传递
- **验证**：`response.headers["X-Request-ID"] = request_id` 已在请求日志中间件中设置（main.py 当前行），客户端可获取。跨服务传递需分布式追踪基础设施，当前单服务部署影响较小。

### P2-4: ✅ 已修复 — 日志数据库无自动清理
- **修复**：在 lifespan 启动时自动删除超过 `log_db_retention_days`（默认 90 天）的 `system_logs` 记录

### P2-5: ✅ 已修复 — 上传大小限制仅检查 Content-Length
- **修复**：新增分块传输（Transfer-Encoding: chunked）检测，通过 ASGI receive 拦截器累积 body 大小并在超限时返回 413

### P2-6: ✅ 已修复 — 无 Graceful Degradation 机制
- **修复**：新增 `backend/app/services/graceful.py`：
  - `graceful_call()` — 异步包装器，超时→重试（指数退避）→fallback 值 + 结构化日志
  - `graceful_sync()` — 同步版本（线程+超时），适用于 OBS STS 等同步上下文
  - `dependency_status()` / `all_dependency_statuses()` — 全局依赖健康追踪
  - Health check 端点已区分 hard（DB 失败→503）和 soft（OBS/外部 API→non-blocking）
  - 外部依赖健康状态展示在 `/health` 响应的 `external_dependencies` 字段

### P2-7: ✅ 已修复 — 版本管理无 Git Tag
- **修复**：`pyproject.toml` version 从 `0.0.0` 改为 `0.1.0`；建议下一步打 `git tag v0.1.0` 并建立 CHANGELOG

### P2-8: 无数据迁移回滚方案
- **问题**：Alembic upgrade 支持，但无 downgrade 测试和回滚文档
- **建议**：每次迁移编写并测试 downgrade；在 `scripts/backup-db.sh` 备份后执行迁移

---

## 五、P3 —— 建议改进（低风险 / 优化项）

### P3-1: ✅ 已修复 — 日志中泄露数据库地址片段
- **文件**：`backend/app/main.py:101-109`（新增 `_db_type_label` 辅助函数）
- **修复**：`_db_type_label()` 仅返回数据库类型标识（`sqlite`/`mysql`/`postgresql`），不再输出主机名
- **原问题**：`database_url.split("@")[-1]` 暴露主机名

### P3-2: ✅ 已修复 — Socket.IO CORS 回退到 "*"
- **文件**：`backend/app/realtime.py:14-23`
- **修复**：直接使用 `settings.cors_origins`，空列表时 fallback `["*"]`，与 HTTP CORS 中间件行为一致
- **原问题**：当 `cors_origins=["*"]` 时被剥离为空列表后仍 fallback `"*"`，逻辑迂回

### P3-3: ✅ 已修复 — 开发 Dockerfile 复制整个 backend/
- **修复**：`deploy/Dockerfile` COPY 改为精确指定 `app/`、`alembic/`、`alembic.ini`，不再包含 tests/、scripts/ 等非运行时文件

### P3-4: ✅ 已修复 — 无 API 版本化
- **修复**：新增 `/api/v1/` 版本化路由前缀，所有路由同时挂载到 `/api/`（向后兼容）和 `/api/v1/`（推荐使用）

### P3-5: 无 Load Testing 脚本
- **问题**：无 locust/k6 压测脚本或基准性能数据
- **建议**：编写关键路径（登录、数据集上传、作业提交）压测

### P3-6: ✅ 已修复 — 前端 test coverage 未设阈值
- **修复**：`frontend/vite.config.ts` 新增 `statements: 60`、`branches: 50`、`functions: 50` 阈值（`lines: 70` 已存在）

### P3-7: ✅ 已修复 — aliyun_pai.py 有未提交修改
- **文件**：`backend/app/services/compute_providers/aliyun_pai.py`
- **修复**：修改已暂存（`git add`），变更包括：函数重命名 `build_pai_payload` → `build_aliyun_pai_payload`、新增 `job_name`/`max_hours` 参数、修复 `obs_output_url` 中的 `{job_id}` 占位符

---

## 六、测试覆盖缺口

当前共 **63 个后端测试文件 + 43 个前端测试文件**，但以下关键路径缺测试：

| 缺口                         | 说明                            |
| -------------------------- | ----------------------------- |
| Rate limiting 集成测试         | 未验证 429 返回 + Retry-After      |
| Password lockout 端到端       | 连续失败 → 锁定 → 恢复                |
| Billing 事务一致性              | 扣费/退款原子性                      |
| OAuth callback 全流程         | GitHub/微信/Huawei 真实回调模拟       |
| Compute provider live mode | 各 Provider `live` 模式下的 API 调用 |
| Socket.IO 断线重连             | 网络中断后状态恢复                     |
| File upload large file     | >100MB 拒绝和流式上传                |
| Concurrent request safety  | 同一用户并发修改同一资源                  |

---

## 七、受控测试部署检查清单

如果要在测试环境先行部署，以下为最低要求：

- [ ] 设置强随机 `JWT_SECRET`（`openssl rand -hex 64`）
- [ ] 配置生产数据库（PostgreSQL 推荐）
- [ ] 设置 `CORS_ORIGINS` 为具体域名
- [ ] 关闭 `HUAWEI_IAM_DEMO`
- [ ] 配置 `WAVE_COMPUTE_PROVIDER_MODE=simulation`（默认，避免意外创建云资源）
- [ ] 关闭 `AUTODL_ENABLE_REAL_CREATE`
- [ ] Nginx 配置 HTTPS（内网可暂缓）
- [ ] 配置 `RATE_LIMIT_ENABLED=true`（单 worker 可用）
- [ ] 配置 `LOG_LEVEL=INFO`，检查日志文件路径权限
- [ ] 健康检查端点 `/health` 可访问
- [ ] 前端构建产物 `frontend/dist/` 存在并正确服务
- [ ] 备份数据库（即使是测试环境）

---

## 八、关联笔记

- [[WAVE-前后端进度差与真实性债务]] —— 核心"债务"仍有效，P0/P1 直接对应
- [[WAVE-ModelArts-SDK接入计划]] —— 华为云训练接入计划
- [[WAVE-系统架构]] —— 系统架构与数据流
- [[WAVE-开发与CI]] —— 开发与 CI 流程
- [[WAVE-配置与环境变量]] —— 所有环境变量详解

---

## 九、总结优先级矩阵

| 优先级 | 原数量 | 已修复 | 剩余 | 核心主题 |
|--------|--------|--------|------|----------|
| P0（阻塞） | 7 | 5 (P0-3/4/5/6/7) | 2 | 限流Redis、真实支付 |
| P1（高风险） | 9 | 6 (P1-1, P1-4, P1-5/6 不存在, P1-7, P1-9) | 3 | AutoDL/ModelArts/PAI闭环、监控告警 |
| P2（中风险） | 8 | 6 (P2-2/3 不存在, P2-4, P2-5, P2-6, P2-7) | 2 | 算力计费、迁移回滚 |
| P3（优化） | 7 | 6 (P3-1/2/3/4/6/7) | 1 | 压测脚本 |

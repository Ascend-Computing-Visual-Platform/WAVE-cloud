# WAVE-cloud AppGallery 外部审核后端准备

原审计基线：`origin/dev`@`c1db36a`，2026-08-03。2026-08-14 在本地 `feature/cpy-20260810-103749` 分支补做正式域名、依赖安全、前端构建与关键后端回归验收。当前结果仍是生产准备证据，不等同于公网 HTTPS 已验收。

## 当前结论

WAVE-cloud 已有 `/health`、JWT 用户鉴权、owner/workspace/project/dataset 权限检查、上传限制、生产配置保护、ONNX Runtime owner-scoped 单图推理、默认关闭 Mock grant、OAuth PKCE/一次性 grant 和 Huawei Cloud 部署模板。此次新增认证、二次确认、请求编号、状态和时间字段的数据删除申请，危险的即时删除默认关闭。

当前仍为 `BLOCKED_BY_BACKEND`，但备案接入同步已经完成：`wave-acvp-cloud.site` 的 HTTP 首页与 `GET /health` 已实际进入生产 Nginx，健康检查确认数据库与 OBS 正常。只读公网探测显示 ECS 的 22/80/443 TCP 均可连接，但 443 TLS 握手持续超时，因此当前 P0 已收敛为服务器侧 HTTPS listener/证书/Nginx 配置。v4 隐私政策、用户协议和数据删除页已经进入前端 production build，但生产服务器尚未重新部署，线上三个法律路径仍回退到旧 SPA 首页。审核账号、持续服务时段、生产日志/备份删除验收和外网 Phone 测试也仍待完成。

2026-08-14 重新执行 production 依赖审计。将 `react-router-dom` 更新到 `7.18.2`，并通过 pnpm overrides 将 `socket.io-parser` 固定到 `4.2.7`、`brace-expansion@1` 固定到 `1.1.18`、`fmin>rollup` 固定到 `2.80.0`。`@antv/g2plot` 仍保留且实际用于图表组件；`fmin` 的 Rollup 只用于其包构建脚本，运行时使用已发布的 `build/fmin.js`。修复后 `pnpm audit --prod` 为 `No known vulnerabilities found`，前端 53 个测试文件、245 个测试全部通过，production build 通过。

## 外部审核门禁

首次部署此分支前，必须在备份和回滚方案就绪后运行 `python -m alembic upgrade head`，确认 head 为 `0a1b2c3d4e5f`，再启动接收删除申请的 API。数据库迁移成功不等于删除人工流程已闭环。

| 项目 | 代码现状 | 发布前证据 |
|---|---|---|
| 公网 HTTPS/正式域名 | HTTP 已实际可达；22/80/443 TCP 开放；Nginx/CORS/OAuth 模板已对齐；当前 443 TLS 握手超时 | 在 ECS 上启用真实 443 TLS listener、部署证书链并重载 Nginx，随后验收 HTTPS、HTTP→HTTPS 重定向、证书到期监控 |
| 健康检查 | `/health`；容器使用 Python urllib | 网关和公网连续监控，不含秘密 |
| 数据库 | production guard 禁止 SQLite | RDS/GaussDB 备份、恢复、最小权限、迁移和容量验收 |
| CORS | production guard 禁止 wildcard/非 HTTPS origin | 仅正式站点；Phone 原生客户端不依赖放宽 CORS |
| 上传 | 路由有 MIME/大小/owner 检查 | 网关与应用限制一致，恶意文件/超时/磁盘配额测试 |
| 审核账号 | 无凭据入库模板 | 最小权限、非管理员、可撤销，只在 AGC 私密字段提供 |
| 演示项目/任务 | 可由真实用户创建 | 真实、无隐私、无虚假训练成功；明确 queued/失败/空状态 |
| 推理模型 | owner-scoped ONNX Runtime 路径存在 | 审核账号可读的真实 ONNX 检测模型、真实图片与错误路径实测 |
| Mock | `COMPUTE_MOCK_GRANT_ENABLED=false` 默认 | 生产环境确认 false；不得暴露 dev/mock grant 写操作 |
| Provider | 默认 simulation，可配置 live | 不将 readiness/preflight/preview/simulation 称为真实执行；无必要可保持相关创建能力不可用 |
| 数据删除 | 新申请 API；即时删除默认关闭 | 人工受理角色、SLA、资源权属、对象存储、备份、法定保留与通知流程 |
| 日志 | 客户端不发送敏感日志；后端路径多 | 生产集中日志扫描 Token/密码/帧/完整响应，访问控制与保留期确认 |
| 可用性 | 单 worker 模板 | 审核期间值守、告警、维护窗口、超时和上传并发验收 |
| 依赖安全 | 2026-08-14 `pnpm audit --prod` 为 0 known vulnerabilities；245/245 测试和 production build 通过 | 发版提交后在 CI/干净安装环境再次复跑审计、测试与 production build |

## 真实性边界

- `/deploy/inference` 的当前 owner-scoped ONNX Runtime 单图路径可执行真实服务器推理；必须使用审核账号实际模型验收，错误不得替换为固定预测。
- Pipeline 创建持久化 queued TrainingJob；真实训练取决于认证 Training Agent/Provider 执行层。
- pause/resume/retry/cancel 是控制面迁移；Provider stop 以后续远端状态同步为准。
- Provider readiness、payload preview、preflight、simulation、SKU、mock price、quote、Mock balance 和测试任务占位均不是真实执行或支付证据。
- 当前完整移动渲染以检测为主，不得宣传分类、分割和跟踪全部完成。

## 生产建议基线

目标拓扑：DNS/HTTPS → Huawei ELB/CCM → ECS API:5000 → RDS/GaussDB 与 OBS。使用强随机 JWT、外部数据库、明确 HTTPS CORS、生产 OAuth 回调、最小权限 OBS/Provider 身份，保持 `ACCOUNT_IMMEDIATE_DELETE_ENABLED=false` 和 `COMPUTE_MOCK_GRANT_ENABLED=false`。

当前后台 worker、锁和限流包含进程内状态，在迁移到可靠队列、分布式锁和共享 rate limit 之前保持一个 Gunicorn worker；这不是高可用闭环。

## 安全审核账号

由组织在正式环境通过正常注册/管理员审批流程创建非管理员账号，赋予单一审核工作区的最低读/推理权限。准备少量无隐私图片、真实 ONNX 模型及可解释 queued/空/失败状态，不伪造训练成功或指标。密码只填 AGC 私密字段，审核结束后轮换或撤销。初始化和清理责任人、开放时间：[需要发布主体确认]。

## 验证命令

```powershell
$env:WAVE_PRODUCTION_BASE_URL='https://wave-acvp-cloud.site'
./scripts/release/check-production-backend.ps1
```

脚本只执行只读健康/TLS/API 检查，不部署、不修改生产密钥、不创建生产数据。

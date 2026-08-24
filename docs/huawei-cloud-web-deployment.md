# 华为云 Web 部署

状态日期：2026-08-24。本文描述**当前比赛/公开环境的可观察事实和仓库内正式部署模板**。不把尚未核实的 ELB、RDS/GaussDB、CCE 等云资源写成“已经上线”。项目生产风险统一见 [production-readiness.md](production-readiness.md)。

## 当前公开入口

正式域名：

```text
https://wave-acvp-cloud.site
```

2026-08-24 外网验证：

- 首页 HTTPS：可达，Nginx 返回 WAVE SPA。
- `/api/v1/agent/status`：可达，可返回 WAVE Agent 公共安全状态。
- `/api/v1/auth/me`：匿名请求按预期返回 401。
- `/health`：当前出现数据库依赖等待/超时。
- 登录数据库路径：当前同样出现等待/超时。

因此当前结论是：**公网入口、Nginx 和不依赖数据库的 FastAPI 路径可达，但数据库依赖尚未恢复，不能把线上环境标为健康。**

## 仓库内 ECS 单实例模板

`deploy/huawei-cloud/docker-compose.yml` 是当前明确可复现的华为云 ECS 单实例模板：

```text
HTTPS ingress / Nginx or ELB
          ↓
ECS :5000
  WAVE container
  gunicorn 1 worker
          ↓
External SQL database + OBS / provider APIs
```

为什么模板固定 1 个 Web worker：Training Agent、部分后台同步和进程级状态仍需要在生产横向扩展前进一步拆分/协调。`deploy/Dockerfile` 的通用镜像默认 4 workers，不代表当前 ECS 模板应直接改成 4 workers。

启动模板：

```bash
cp deploy/huawei-cloud/.env.runtime.example deploy/huawei-cloud/.env.runtime
# 只在服务器本地/Secret Manager 中填写真实值，不提交该文件
docker compose -f deploy/huawei-cloud/docker-compose.yml config
docker compose -f deploy/huawei-cloud/docker-compose.yml up -d --build
```

`.env.runtime` 已被 Git 忽略。

## Nginx

`deploy/nginx/nginx.conf` 提供同机反向代理模板，默认 upstream 是：

```text
127.0.0.1:5000
```

生产域名、证书路径和安全 header 必须以部署机实际配置为准。公网探测只能证明当前域名由 Nginx 提供服务，不能据此推断内部一定使用 ELB/CCE。

## 数据库 fail-fast

Web 登录、workspace/project 和 `/health` 都依赖 SQL 数据库。为了避免数据库网络不可达时请求长时间悬挂，应用对非 SQLite 数据库设置 driver-level 连接超时：

```dotenv
DATABASE_CONNECT_TIMEOUT_SECONDS=5
DATABASE_POOL_TIMEOUT_SECONDS=30
```

- MySQL/PyMySQL 使用 `connect_timeout`。
- PostgreSQL/psycopg 使用 `connect_timeout`。
- SQLite 忽略该设置。

该保护只缩短失败反馈时间，**不能修复数据库本身**。线上恢复仍需检查数据库实例状态、安全组/VPC、DNS、账号密码、SSL、连接上限和迁移状态。

## 推荐生产拓扑

在比赛后继续生产化时，推荐目标仍是：

```text
DNS / HTTPS
   ↓
ELB / WAF
   ↓
WAVE Web/API service
   ├─ RDS/GaussDB
   ├─ OBS
   ├─ independent job/training workers
   └─ shared rate limit / queue / observability
```

这是**目标拓扑**，不是当前公开环境完成度声明。

## 上线验收

每次 release 至少验证：

1. 外网首页、备案链接和三个公开法律页面。
2. `/health` 在数秒内返回 200；失败时也必须有界返回，而不是长时间挂起。
3. 正确登录与错误登录都快速返回。
4. workspace/project/dataset/model 等 DB 主路径可访问。
5. 固定演示账号和固定 RF 项目存在且权限正确。
6. ONNX Service 对固定图片返回真实推理结果。
7. 如展示 WAVE Agent，单独验证 `/agent/status`、所选 LLM 和会话路径。
8. 生产模式关闭测试登录/demo IAM，拒绝 SQLite、弱 JWT secret 和通配 CORS。
9. 日志、错误页和演示录屏不暴露数据库 URL、AK/SK、API Key 或签名 URL。

## 运维排障顺序

数据库路径超时时优先检查：

```text
数据库实例状态
→ ECS 到数据库主机/端口网络
→ 安全组 / ACL / VPC 路由
→ DNS
→ SSL/CA
→ DATABASE_URL 凭据
→ 连接数/锁/数据库负载
→ Alembic schema
→ WAVE application logs
```

不要通过增大 Web timeout 掩盖数据库不可达问题。

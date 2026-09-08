# 华为云网站部署预留

本模板面向 WAVE 网站正式迁移到华为云，当前提供可执行的部署契约，不代表已经创建云资源或完成生产验收。

## 推荐拓扑

```text
用户 -> DNS/HTTPS 域名 -> ELB（CCM 证书） -> ECS:5000（WAVE 单容器）
                                                |-> RDS/GaussDB
                                                |-> OBS
```

`deploy/Dockerfile` 会构建 React 静态文件并由 FastAPI 同源提供，页面、API 和 OAuth 回调可以共用一个域名。ELB 健康检查使用 `/health`。ECS 安全组只允许 ELB 安全组访问 5000，RDS/GaussDB 与 OBS 优先走 VPC 内网。

## ECS 运行模板

```bash
cp deploy/huawei-cloud/.env.runtime.example deploy/huawei-cloud/.env.runtime
# 编辑 .env.runtime，替换数据库、域名和密钥
docker compose -f deploy/huawei-cloud/docker-compose.yml config
docker compose -f deploy/huawei-cloud/docker-compose.yml up -d --build
```

模板暂时固定为一个 Gunicorn worker，因为应用 lifespan 内仍包含训练 Agent、云作业同步和进程内限流。拆出可靠队列、分布式锁和共享限流之前，不得通过增加 worker 或 ECS 副本宣称已经完成横向扩展。

## GitHub 生产登录

正式域名为 `https://wave-acvp-cloud.site`：

- OAuth App Homepage URL：`https://wave-acvp-cloud.site`
- Authorization callback URL：`https://wave-acvp-cloud.site/api/v1/auth/oauth/github/callback`
- `OAUTH_WEB_CALLBACK_URI=https://wave-acvp-cloud.site/auth/callback`
- `CORS_ORIGINS=["https://wave-acvp-cloud.site","https://www.wave-acvp-cloud.site"]`

生产 OAuth App 建议归属 `Ascend-Computing-Visual-Platform` 组织。Client Secret 只写入 `.env.runtime` 或华为云秘密管理服务，不进入 Git、镜像、日志或前端变量。

## 上线前验收

1. 从外部网络访问 HTTPS 首页与 `/health`。
2. 使用至少两个不同 GitHub 账号登录，确认第二次登录复用同一 WAVE 用户。
3. 验证 OAuth `state`、PKCE、一次性 grant 和 grant 重放拒绝。
4. 确认测试账号与 IAM demo 关闭，SQLite、通配符 CORS 和弱 JWT 密钥会导致启动失败。
5. 验证 RDS/GaussDB 备份恢复、OBS 私有桶、ELB 健康检查、日志脱敏与告警。
6. 验证鸿蒙 App 的 `waveapp://oauth/callback` 深链回跳。

生产阻塞项与状态口径见 [production-readiness.md](production-readiness.md)。

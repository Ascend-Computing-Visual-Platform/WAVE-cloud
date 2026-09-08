# 生产就绪清单

本文区分“已有部署模板”和“已完成生产验收”。模板、页面、接口、模拟或单次 POC 都不能单独证明生产可用。

## 已有保护

- `WAVE_PRODUCTION=true` 时拒绝弱 JWT 密钥、SQLite、通配符或 HTTP CORS、HTTP OAuth 回调、测试账号和 IAM demo。
- GitHub、微信和华为 Account Kit 的 Client ID、Client Secret、回调地址必须同时配置或同时留空。
- OAuth Provider Token 不持久化，WAVE JWT 不进入回调 URL；最终登录使用短时一次性 grant。
- 生产镜像将 React 静态资源和 FastAPI 合并为同源服务，前端深层路由回退到 `index.html`，并提供 `/health`。

## 尚未闭环

- 可靠任务队列、训练 worker 与 Web API 生命周期尚未完全拆分。
- 多 worker/多 ECS 需要共享限流、分布式锁和后台任务单实例调度。
- Alembic 历史仍需整理成可从空库顺序升级的生产迁移链。
- 正式域名 `wave-acvp-cloud.site` 已完成备案接入同步并实际进入生产 Nginx：HTTP 首页和 `GET /health` 均可达，健康检查确认数据库与 OBS 正常。当前 22/80/443 TCP 均可连，但 443 TLS 握手超时，说明服务器侧 HTTPS listener/证书/Nginx 配置尚未闭环。v4 隐私政策、用户协议和数据删除页已进入前端 production build，但生产服务器尚未重新部署，当前法律路径仍回退到旧 SPA 首页。可信证书链、法律页部署、备份恢复和监控告警仍需最终公网验收。
- GitHub 生产 OAuth App、微信开放平台审核、华为 Account Kit 配置和鸿蒙 App 签名/深链仍需外部账号与设备验收。

华为云目标拓扑和运行模板见 [huawei-cloud-web-deployment.md](huawei-cloud-web-deployment.md)。

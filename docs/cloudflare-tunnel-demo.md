# Cloudflare Tunnel 竞赛演示接入说明

> **历史参考（非当前生产拓扑）**：本文件记录早期竞赛演示 Tunnel 方案。2026-08-24 当前公开入口为 `https://wave-acvp-cloud.site`；生产/比赛部署事实以 [huawei-cloud-web-deployment.md](huawei-cloud-web-deployment.md) 和 [production-readiness.md](production-readiness.md) 为准。不要根据本文件中的旧 IP、Tunnel 或临时域名判断当前线上结构。

本文档用于 WAVE 在数月竞赛演示期内，将华为云上的 API 临时发布为稳定的 HTTPS 域名。它不是长期生产部署方案，也不应被表述为 ICP 备案替代或规避方案。

## 1. 发给团队成员的说明

WAVE 当前后端运行在华为云服务器上，公网 IP 为 `203.0.113.10`。为了让前端、移动端和评委访问时不再直接使用 IP，我们计划通过 Cloudflare Tunnel 提供临时 HTTPS API 域名：

```text
https://api.wave.example.com
```

访问链路为：

```text
浏览器 / WAVE 前端
        ↓ HTTPS
Cloudflare 边缘网络
        ↓ 加密出站隧道
华为云服务器 cloudflared
        ↓ 本机 HTTP
WAVE API：127.0.0.1:5000
```

这样做的主要目的有三点：

1. 给竞赛演示提供固定、易记且自动支持 HTTPS 的 API 地址。
2. 不再把 WAVE 后端的 `5000` 端口直接暴露给公网。
3. 在不改动后端业务代码的情况下，把域名流量转发到现有 FastAPI 服务。

该方案只服务于有限时间的竞赛演示。Cloudflare Tunnel 解决的是连接、证书和源站暴露问题，不改变华为云中国大陆服务器本身的备案合规属性。若项目之后转为长期公开运营，应重新评估备案、境外部署、正式网关和生产安全方案。

## 2. 本项目采用的约定

| 项目 | 建议值 |
|---|---|
| Tunnel 名称 | `wave-demo-huawei` |
| API 域名 | `api.wave.example.com` |
| 前端域名 | `wave.example.com` |
| 华为云公网 IP | `203.0.113.10`，仅用于服务器管理和故障排查，不写入前端 |
| Tunnel 源站 | `http://127.0.0.1:5000` |
| 健康检查 | `GET /health` |
| 使用期限 | 竞赛演示期，结束后删除 Tunnel 和 DNS 记录 |

WAVE 当前开发编排将后端映射到宿主机 `5000` 端口；前端 API 客户端支持通过 `VITE_API_BASE` 使用完整 HTTPS 地址，也支持使用 `/api` 相对路径。

## 3. 上线前检查

在华为云服务器执行：

```bash
curl -i http://127.0.0.1:5000/health
ss -lntp | grep 5000
```

预期：

- `/health` 返回 HTTP `200`；
- 后端确实监听 `127.0.0.1:5000` 或 `0.0.0.0:5000`；
- 服务器能主动访问互联网；
- 华为云安全组或主机防火墙允许出站 TCP/UDP `7844`，供 `cloudflared` 使用。

如果 API 运行在 Docker 容器中，应确认 `cloudflared` 所在环境能够访问 `127.0.0.1:5000`。当 `cloudflared` 也运行在容器中时，不能盲目使用容器内的 `127.0.0.1`，应改为同一 Docker 网络中的服务名，例如 `http://api:5000`。

## 4. Cloudflare 控制台配置

竞赛演示推荐使用 Cloudflare 控制台管理的 Tunnel，避免手工保存 Tunnel 凭据文件。

1. 确认 `example.com` 已作为 Active Zone 接入 Cloudflare。
2. 进入 Cloudflare Dashboard 的 `Networking → Tunnels`。
3. 创建 Tunnel，名称使用 `wave-demo-huawei`。
4. 选择服务器操作系统和架构，复制控制台生成的安装命令到华为云服务器执行。
5. 为 Tunnel 添加 Public Hostname：

```text
Hostname: api.wave.example.com
Service:  HTTP
URL:      http://127.0.0.1:5000
```

6. 保存后等待 Tunnel 状态变为 `HEALTHY`。

Cloudflare 会自动创建指向 Tunnel 的 DNS 记录。不要另外创建指向 `203.0.113.10` 的橙云 A 记录，否则会形成两套入口，增加排查难度。

官方参考：

- [Set up Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/setup/)
- [Cloudflare Tunnel configuration](https://developers.cloudflare.com/tunnel/configuration/)
- [Tunnel firewall requirements](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-with-firewall/)

## 5. WAVE 环境变量

### 5.1 前后端分离域名

当前推荐结构：

```text
前端：https://wave.example.com
API： https://api.wave.example.com
```

前端构建环境：

```env
VITE_API_BASE=https://api.wave.example.com/api
VITE_USE_MOCK=false
```

后端 `.env` 至少应配置：

```env
JWT_SECRET=<使用密码生成器生成的长随机值>
CORS_ORIGINS=["https://wave.example.com"]
AUTH_TEST_LOGIN_ENABLED=false
VELA_PUBLIC_BASE_URL=https://api.wave.example.com
```

不要把真实 `JWT_SECRET`、云账号 AK/SK、OAuth Secret、Tunnel Token 或凭据 JSON 提交到 Git。

注意：是否在 `VITE_API_BASE` 末尾保留 `/api`，以实际后端路由为准。部署后先使用浏览器开发者工具确认最终请求路径没有出现重复的 `/api/api/...`。

### 5.2 前后端同域名

如果前端和 API 最终都由服务器上的 Nginx 统一提供：

```text
https://wave.example.com/
https://wave.example.com/api/...
```

则前端可继续使用：

```env
VITE_API_BASE=/api
```

此时 Tunnel 应指向 Nginx 对应的本机端口，而不是直接指向 FastAPI `5000`。

## 6. 安全组和访问控制

Tunnel 验证成功后：

- 从华为云安全组删除公网入站 TCP `5000`；
- SSH `22` 仅允许团队固定出口 IP 或临时管理来源；
- 如果服务器不再直接提供公网 Web 服务，可同时关闭不需要的入站 `80/443`；
- 保留 Tunnel 所需的出站 TCP/UDP `7844`；
- 不把 Cloudflare Access 登录页直接加在公开 API 前，否则浏览器和移动端 API 请求会收到 HTML 登录页。管理后台如需额外保护，应使用独立子域名。

WAVE 后端已有 JWT、速率限制和 CORS 配置。Cloudflare 不能代替应用层鉴权。

## 7. 验收步骤

### 7.1 基础健康检查

```bash
curl -i https://api.wave.example.com/health
```

### 7.2 API 路由检查

```bash
curl -i https://api.wave.example.com/api/v1/health
```

若项目没有 `/api/v1/health`，以实际 OpenAPI 路由为准；至少保证 `/health` 可达。

### 7.3 CORS 检查

```bash
curl -i \
  -H 'Origin: https://wave.example.com' \
  https://api.wave.example.com/health
```

随后在真实前端中完成登录、数据集列表、模型列表、训练任务状态和文件上传的冒烟测试。实时状态功能还应确认 Socket.IO / WebSocket 没有断连。

### 7.4 源站隐藏检查

确认前端配置、移动端配置和仓库文档中不再使用：

```text
https://203.0.113.10
http://203.0.113.10:5000
```

## 8. 故障排查

| 现象 | 优先检查 |
|---|---|
| Tunnel 显示 Down | `cloudflared` 服务状态、出站 7844、防火墙、服务器网络 |
| 域名返回 502 | `127.0.0.1:5000` 不可达、服务端口错误、容器网络错误 |
| `/health` 正常但前端接口 404 | `VITE_API_BASE` 是否缺少或重复 `/api` |
| 浏览器报 CORS | `CORS_ORIGINS` 是否精确包含前端 HTTPS Origin |
| 登录后跳转错误 | OAuth / OIDC 回调地址仍指向 localhost 或 IP |
| REST 正常但实时状态离线 | 检查 Socket.IO 路径、ASGI 启动方式和代理链 |
| 上传大文件失败 | Cloudflare 上传限制、应用上传限制、请求超时 |

服务器侧常用命令：

```bash
systemctl status cloudflared
journalctl -u cloudflared --since '30 minutes ago'
curl -i http://127.0.0.1:5000/health
```

## 9. 本地管理 Tunnel 的备用模板

`deploy/cloudflared/config.yml.example` 仅用于 locally-managed Tunnel。采用 Cloudflare 控制台生成 Token 的 remotely-managed Tunnel 时，不需要复制该模板。

验证本地配置：

```bash
cloudflared tunnel ingress validate
cloudflared tunnel ingress rule https://api.wave.example.com/health
```

## 10. 竞赛结束后的清理

1. 删除 Cloudflare Public Hostname。
2. 删除 `wave-demo-huawei` Tunnel。
3. 在华为云服务器卸载或停用 `cloudflared` 服务。
4. 确认 API 域名不再解析。
5. 轮换演示期使用过的 JWT Secret、测试账号密码和其他凭据。
6. 若继续公开运营，改用正式备案或境外部署方案，并按 `production-readiness.md` 完成生产验收。

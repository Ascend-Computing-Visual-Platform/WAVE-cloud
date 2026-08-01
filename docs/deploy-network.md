# 部署网络可达性排查（FastAPI）

当服务已启动，但客户端无法访问 `http://<server-ip>:5000` 时，按下面顺序排查。生产环境应通过配置了真实证书的 ELB 或 Nginx 暴露 443，而不是直接把 5000 端口长期开放到公网。华为云目标拓扑见 [huawei-cloud-web-deployment.md](huawei-cloud-web-deployment.md)。

## 1. 确认监听地址

开发裸机：

```bash
cd backend
uvicorn app.main:asgi_app --host 0.0.0.0 --port 5000
```

`deploy/Dockerfile` 的生产镜像使用 Gunicorn + 4 个 Uvicorn worker，不再是单进程 Uvicorn 默认命令；两种方式都应在容器内监听 `0.0.0.0:5000`。

```bash
# Linux
ss -lntp | grep 5000
```

```powershell
# Windows PowerShell
netstat -ano | findstr :5000
```

预期出现 `0.0.0.0:5000`，不是只监听 `127.0.0.1:5000`。

## 2. 确认容器端口

根目录开发 Compose 配置了 `5000:5000`：

```bash
docker compose ps
docker ps --format "table {{.Names}}\t{{.Ports}}"
```

生产 Compose/Nginx 可能只在内部网络暴露 API；以实际 `deploy/docker-compose.prod.yml` 和 Nginx upstream 为准。

## 3. 检查安全组与 ACL

- 直接调试 5000 时，云安全组需临时允许来源网段访问 TCP 5000。
- 生产只应对外开放 80/443；80 重定向到 443，5000 只允许反向代理或内部网络访问。
- 同时检查云网络 ACL、VPC 路由和负载均衡健康检查。

## 4. 检查主机防火墙和反向代理

- Linux `ufw` / `firewalld` 或 Windows Defender 防火墙需允许实际对外端口。
- Nginx upstream 应指向 `127.0.0.1:5000` 或容器服务名。
- `deploy/nginx/nginx.conf` 是模板；使用前必须配置真实 `server_name`、证书和 key 路径。
- 代理 Socket.IO 时必须保留 Upgrade/Connection 头，否则 REST 正常但实时训练状态离线。

## 5. 分层验证

```bash
# API 进程本机
curl -i http://127.0.0.1:5000/health

# 反向代理（示例）
curl -i https://wave.example.com/health

# 仅调试直连
curl -i http://<server-ip>:5000/health
```

判断顺序：

| 现象 | 优先检查 |
|---|---|
| 本机 5000 不通 | 进程、监听地址、容器日志、端口冲突 |
| 本机通、服务器 IP 不通 | 端口映射、主机防火墙、安全组/ACL |
| 5000 通、HTTPS 不通 | Nginx、证书、server_name、upstream |
| REST 通、Socket 离线 | `/socket.io` 代理和 `asgi_app` 启动方式 |
| `/health` 返回 503 | 响应中的数据库等硬依赖检查 |

生产配置和未关闭风险见 [production-readiness.md](production-readiness.md)。

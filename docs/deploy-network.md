# 部署网络可达性排查（FastAPI）

当服务已经启动，但本地电脑无法访问 `http://<server-ip>:5000` 时，按下面顺序排查。

## 1) 确认应用监听在 `0.0.0.0:5000`

- 裸机启动建议：
  - `uvicorn app.main:asgi_app --host 0.0.0.0 --port 5000`
- Docker 镜像默认命令：
  - `uvicorn app.main:asgi_app --host 0.0.0.0 --port 5000`

在服务器上检查监听地址：

```bash
# Linux
ss -lntp | grep 5000
```

```powershell
# Windows PowerShell
netstat -ano | findstr :5000
```

预期应出现 `0.0.0.0:5000`（而不是 `127.0.0.1:5000`）。

## 2) 确认容器端口映射（Docker 场景）

使用 Compose 时，根目录 `docker-compose.yml` 已配置 `5000:5000`。请确认容器实际映射：

```bash
docker compose ps
```

或：

```bash
docker ps --format "table {{.Names}}\t{{.Ports}}"
```

## 3) 放通云安全组/网络 ACL

- 云服务器安全组需要放行入站 `TCP 5000`。
- 若仅内网访问，来源可限制为办公网段；若公网访问，需放行对应公网来源。

## 4) 放通服务器本机防火墙

- Linux（`ufw` / `firewalld`）或 Windows Defender 防火墙都需要允许 `5000/TCP` 入站。
- 若反向代理（Nginx/Caddy）对外暴露 `80/443`，也要确认代理到 `127.0.0.1:5000` 或容器服务名的转发规则正确。

## 5) 最小可执行验证

先在服务器本机验证 API：

```bash
curl -i http://127.0.0.1:5000/health
```

再在你的本地电脑验证远程连通：

```bash
curl -i http://<server-ip>:5000/health
```

若服务器本机可通、远程不通，通常是安全组或防火墙问题；若本机也不通，通常是监听地址、进程未启动或端口映射问题。

# MiMo Cursor 代理（独立工具）

## Scope

- **覆盖**：`scripts/mimo_cursor_proxy.py` 的用途、数据流、环境变量与 Cursor 配置要点。
- **不覆盖**：acvp-cloud 产品 API（见 [architecture-overview.md](architecture-overview.md)）。

## Key paths

| 路径 | 用途 |
|------|------|
| `scripts/mimo_cursor_proxy.py` | 代理主程序 |
| `scripts/start-mimo-proxy.ps1` | Windows 启动包装 |
| `requirements.txt` | 含 `httpx`（代理依赖） |

## When to read

- 在 Cursor 中使用小米 MiMo thinking 模型且遇到 `reasoning_content` 相关 400 错误时。
- **不要**在实现产品功能时修改此代理；它与 FastAPI 后端无耦合。

---

## 为何存在

Cursor Agent 在带 `tool_calls` 的 assistant 消息上会**省略** `reasoning_content`。MiMo thinking 模式缺少该字段会返回 **400**。代理在请求前从 SQLite 缓存**注入**缺失字段，在响应后**写回**缓存。

## 与 acvp-cloud 的关系

| 项 | 说明 |
|----|------|
| 部署 | **不在** `docker-compose.yml` 中 |
| 配置 | `MIMO_*` 变量**不**进入 `backend/app/config.py` |
| 端口 | 默认 `127.0.0.1:8787`，与 API `:5000` 无关 |
| 用途 | 开发机 Cursor IDE 辅助，非控制台功能 |

## 架构

```mermaid
sequenceDiagram
  participant Cursor
  participant Proxy as mimo_cursor_proxy:8787
  participant Cache as SQLite cache
  participant MiMo as xiaomimimo API

  Cursor->>Proxy: POST /v1/chat/completions
  Proxy->>Cache: patch reasoning_content
  Proxy->>MiMo: forward request
  MiMo-->>Proxy: response / SSE
  Proxy->>Cache: store reasoning from response
  Proxy-->>Cursor: response
```

对外需 **HTTPS** 公网 URL（ngrok / cloudflared），Cursor 的 OpenAI Base URL 设为 `https://<public-host>/v1`。

### Cloudflared 隧道示例

```powershell
# 启动代理（后台）
$env:MIMO_API_KEY = "sk-..."
.\scripts\start-mimo-proxy.ps1

# 新终端：启动 cloudflared 隧道
& "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\Cloudflare.cloudflared_Microsoft.Winget.Source_8wekyb3d8bbwe\cloudflared.exe" tunnel --url http://127.0.0.1:8787
```

输出中的 `https://xxx.trycloudflare.com` 即为公网 URL，在 Cursor 设置中填入 `https://xxx.trycloudflare.com/v1`。

## 启动

```powershell
# Windows 示例
$env:MIMO_API_KEY = "sk-..."   # 或 tp-...
$env:MIMO_PROXY_VERBOSE = "1"  # 可选调试日志
.\scripts\start-mimo-proxy.ps1
```

```bash
# 或直接
pip install httpx
python scripts/mimo_cursor_proxy.py --verbose
```

## 环境变量

| 变量 | 默认 | 说明 |
|------|------|------|
| `MIMO_API_KEY` | — | 无 Authorization 时作为 Bearer |
| `MIMO_UPSTREAM_BASE` | `auto` | 固定 URL 或 `auto` 按 key 前缀路由 |
| `MIMO_TOKEN_PLAN_REGION` | `cn` | `tp-*` 密钥区域：`cn` / `sgp` / `ams` |
| `MIMO_PROXY_PORT` | `8787` | 监听端口 |
| `MIMO_PROXY_CACHE` | `~/.mimo-cursor-proxy/reasoning.sqlite3` | SQLite 路径 |
| `MIMO_PROXY_VERBOSE` | `0` | `1` 输出补丁日志 |

### 上游路由（`MIMO_UPSTREAM_BASE=auto`）

| Key 前缀 | 上游 |
|----------|------|
| `sk-*` | `https://api.xiaomimimo.com/v1` |
| `tp-*` | `token-plan-{region}.xiaomimimo.com/v1` |

## 实现的 HTTP 端点

| 方法 | 路径 | 行为 |
|------|------|------|
| GET | `/v1/models` | 透传上游 |
| POST | `/v1/chat/completions` | 修补 messages 后转发；支持流式 |

## CLI 参数

`--port`, `--host`, `--upstream`, `--cache`, `--verbose`, `--clear-cache`

## 相关文档

- [README.md](README.md) — 文档索引
- [architecture-overview.md](architecture-overview.md) — 产品边界说明

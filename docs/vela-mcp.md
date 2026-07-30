# WAVE MCP 与本地插件

仓库内 `plugins/wave-agent/` 同时提供 Codex、Claude Code 和通用 MCP
客户端所需清单。第一版是本地 Marketplace，不代表已经发布到公共插件
目录。

## 本地安装

启动 WAVE 后端后，在 Agent 首页点击 **配置 MCP**（进入对话后也可点击
**MCP 接入**），或进入 **工作区设置 → Agent 与 MCP**，按三步引导创建
PAT、安装客户端并配置连接。明文 Token 只出现一次，应立刻放入 Agent
主机的安全环境变量或 secret store：

```text
WAVE_AGENT_TOKEN=<创建时显示一次的 wave_pat_...>
```

从仓库 checkout 添加本地 Marketplace：

```text
codex plugin marketplace add <WAVE-cloud 仓库绝对路径>
codex /plugins
```

选择 **WAVE Agent**。Codex 的 `.mcp.json` 使用官方直接 server map、
`url` 和 `bearer_token_env_var`，默认连接本机 5000 端口。远程部署需在
Codex MCP 设置中覆盖安装后的 `wave` URL。Claude Code 使用独立的
`.claude-plugin/mcp.json`。不要把实际 PAT 写入 JSON、Git、
终端截图或 PR。

## 协议与鉴权

- 传输：Streamable HTTP；
- 路径：`/api/v1/mcp`；
- 请求头：`Authorization: Bearer ${WAVE_AGENT_TOKEN}`；
- Token：工作区绑定、可过期、可吊销、可轮换的 PAT；
- 数据库：只保存 SHA-256 摘要和可识别前缀。

MVP 使用 PAT，未长期复用用户 JWT。未来可以在保持 Tool Gateway scope
语义的前提下迁移 OAuth 动态客户端注册和用户授权。

可用 scope：

```text
agent:read
agent:write
training:read
training:create
deployment:read
deployment:create
```

任何 `*:create` 都要求同时具有 `agent:write`。Token 用户只能读取
Token 所绑定工作区中自己有权访问的资源；跨工作区/跨用户目标返回
不披露资源存在性的 404。

## 工具

第一版固定提供 15 个工具：

| 类别 | 工具 |
|---|---|
| 项目 | `projects_list`, `projects_get`, `project_overview` |
| 数据 | `datasets_list`, `datasets_get`, `dataset_audit`, `versions_list` |
| 训练 | `training_prepare`, `training_status`, `training_logs` |
| 模型/部署 | `models_list`, `models_get`, `deployment_prepare`, `deployment_status` |
| 审批查询 | `proposals_get` |

MCP 没有 `proposal_approve`、Shell、Python、Docker 或 Executor 工具。
`training_prepare` 和 `deployment_prepare` 只返回 proposal ID、精确摘要
和 WAVE 批准入口。批准必须由登录 WAVE 网页的人完成。

## 有界输出

- 列表最多返回固定数量并标记 `count` / `truncated`；
- 日志只返回 tail、总字符数和截断状态；
- 图片、模型或数据集不会编码为大型 base64；
- 资源使用 ID、状态和可点击路径；
- 工具异常映射为稳定错误，不返回内部栈或密钥。

## 本地 Smoke Test

自动化 smoke 会用临时数据库和测试 PAT 完成初始化、`tools/list` 和实际
数据库只读 `projects_get`，并确认产生 `source=mcp` 的共享 Gateway
Trace：

```powershell
Set-Location backend
python -m pytest tests/test_wave_mcp.py -q
```

真实部署需要把 `VELA_PUBLIC_BASE_URL`、允许的 Host/Origin 和客户端
MCP URL 改为同一个 HTTPS 公网地址。生产域名仍需部署方选择；
不要直接开放默认本地允许列表。

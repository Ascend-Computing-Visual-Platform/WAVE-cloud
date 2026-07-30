# WAVE Agent 双路线架构

WAVE 面向用户只保留一个产品名称：**WAVE Agent**。代码中的 `vela`
是该统一运行时的内部包名。用户可以直接使用 WAVE 网页，也可以在
Codex、Claude Code、Cursor 等外部 Agent 中安装仓库内插件；两条路线
共用同一套 Skill、工具策略和业务服务。

## 两条入口，一条执行链

```mermaid
flowchart LR
  Builtin["WAVE 内置 Agent /agent"]
  External["Codex / Claude Code / Cursor"]
  Skills["plugins/wave-agent/skills"]
  MCP["Streamable HTTP MCP /api/v1/mcp"]
  Runtime["Skill Registry / Runtime"]
  Gateway["AgentToolGateway"]
  Policy["服务端 Tier / Scope Policy"]
  Services["Application Services"]
  Data["SQL / 文件 / OBS / Provider"]

  Builtin --> Runtime
  External --> Skills
  External --> MCP
  Runtime --> Skills
  Runtime --> Gateway
  MCP --> Gateway
  Gateway --> Policy
  Policy --> Services
  Services --> Data
```

- Skill 单一事实源是 `plugins/wave-agent/skills/*/SKILL.md`。
- `backend/app/vela/skills.py` 启动时只索引 `name` 和 `description`；
  Skill 被选中后才读取正文和 `references/`。
- 内置路线由 `backend/app/vela/runtime.py` 编排；MCP 只做协议与 PAT
  适配。
- 两条路线最终都调用 `backend/app/services/agent_gateway.py`。MCP
  不直接访问数据库函数。
- 数据集审计和 ONNX 发布的实际业务逻辑位于独立 Application Service，
  现有 REST 路由与 Gateway 复用这些服务。

## API 与兼容策略

推荐 API 是 `/api/v1/agent/*`：

| 路径 | 用途 |
|---|---|
| `/api/v1/agent/status` | 安全公共状态，不返回密钥 |
| `/api/v1/agent/llm/status` | 当前用户可见的 Provider/模型配置状态 |
| `/api/v1/agent/llm/test` | 对所选 Provider/模型执行一次真实连通测试 |
| `/api/v1/agent/sessions*` | 会话、消息、SSE、历史和审批 |
| `/api/v1/agent/tokens*` | 工作区绑定的 Agent PAT 生命周期 |
| `/api/v1/mcp` | Streamable HTTP MCP |

`/api/agent/*` 是无版本兼容路径；`/api/v1/copilot/*` 和
`/api/copilot/*` 只兼容会话、消息、审批和 LLM 路由，不提供 PAT。
旧 `POST .../chat` 在四个前缀下均返回 410。前端 `/copilot` 保留查询
参数并跳转 `/agent`。旧实验性
`backend/app/agent/` 和 Executor router 不再挂载为产品 Agent。数据库中
旧表暂时保留用于回滚，迁移会把可识别的会话、消息和 proposal 复制到
统一模型。

## 会话、审批与审计

内置 Agent 的每次会话绑定当前用户、工作区、可选项目、Provider 和模型。
工具调用再绑定 session、selected Skill 和 proposal。主要持久化对象：

- `CopilotSession` / `CopilotMessage`：统一会话与消息；
- `CopilotPendingAction`：Tier 2 proposal、决定和幂等执行结果；
- `AgentTurnTrace`：经脱敏的 Skill、工具、参数摘要、结果、错误和时间；
- `AgentAuditEvent`：PAT 和写操作安全审计；
- `AgentToken`：PAT 前缀、不可逆摘要、scope、过期和吊销状态。

训练和部署采用两阶段流程：

```text
prepare → 精确 proposal → WAVE 网页中的人类批准 → 幂等执行
```

外部 MCP 没有批准工具。首次批准可创建一次训练 Job/算力会话或一次
部署服务；重复批准返回已保存结果，不重复创建资源。部署明文 API Key
只在首次批准响应中出现。

## LLM 与确定性降级

系统 LLM Key 只存在后端环境，并按 DeepSeek、盘古、
OpenAI-compatible 三组变量严格隔离。盘古使用部署方配置的完整 MaaS
Endpoint 与真实模型/部署 ID。`/llm/status` 只证明配置完整；
`/llm/test` 才发出真实请求。LLM 不可用时，显式 Skill
和有限的中英文确定性路由仍可处理受控流程，页面会明确显示降级原因。
降级不绕过工具权限、参数校验或审批。

## 与 Training Agent、Executor 的区别

| 组件 | 定位 |
|---|---|
| WAVE Agent | 自然语言、Skill、受控工具、proposal 和结果展示 |
| Training Agent | 认领已创建的 TrainingJob，运行 runner 并回传状态 |
| Executor | 历史高风险通用命令 POC；未挂载、未暴露给 Skill 或 MCP |

WAVE Agent 通过 Fake Provider 的自动化测试只证明控制面和幂等协议；
本次也没有真实 DeepSeek/盘古凭据，因此不构成线上 LLM 或云环境验收。

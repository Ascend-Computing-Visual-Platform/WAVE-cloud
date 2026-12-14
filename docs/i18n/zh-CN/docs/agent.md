# WAVE Agent

[English](../../../agent.md) · **简体中文** · [繁體中文](../../zh-TW/docs/agent.md) · [日本語](../../ja/docs/agent.md) · [Français](../../fr/docs/agent.md) · [Español](../../es/docs/agent.md)

WAVE 面向用户只有一个产品 Agent。代码包名 `vela` 是内部实现名；`/copilot` 和旧 API 仅保留迁移兼容。

## 两种入口，一套执行边界

```mermaid
flowchart LR
  Builtin[WAVE /agent] --> Router[Conversation Router]
  Router --> Chat[Contextual LLM Chat]
  Router --> Runtime[Skill Runtime]
  External[Codex / Claude / MCP] --> MCP[/api/v1/mcp]
  Runtime --> Gateway[AgentToolGateway]
  MCP --> Gateway
  Gateway --> Policy["用户/工作区/项目/scope/tier"]
  Policy --> Services[Application Services]
```

- Skills 发布源：`plugins/wave-agent/skills/*/SKILL.md`；后端镜像位于
  `backend/app/plugins/wave-agent/skills`，插件校验要求两边逐文件一致。
- 内置路线：`backend/app/vela/runtime.py`。
- 外部路线：Streamable HTTP MCP + 工作区绑定 PAT。
- 两条路线最终只调用 `backend/app/services/agent_gateway.py`，不直接访问数据库或通用执行器。

## 当前 Skills

| Skill | 结果与边界 |
|---|---|
| `wave-build-workflow` | 询问影响 DAG 的关键变量，生成经校验、可编辑、标记为 draft 的工作流；不执行任意生成代码 |
| `wave-project-overview` | 汇总项目、数据、版本、训练、模型和部署，并保留 real/simulation/poc/placeholder 来源 |
| `wave-dataset-audit` | 计算现有数据可证明的标注、类别、划分、空标注和异常框；无法证明的指标列为 not measured |
| `wave-train-yolo` | 校验不可变版本、划分、有效框、Provider/SKU/余额与参数，生成 Tier 2 proposal；批准前不创建资源 |
| `wave-monitor-training` | 分别读取 WAVE 与 Provider 状态，按需返回有界日志 tail |
| `wave-publish-onnx` | 只接受当前项目可访问且能由生产 CPU ONNX Runtime 实际加载的模型，生成 Tier 2 proposal |

显式 `$skill-name` 优先；其次由已配置 LLM 仅在高置信度下选择 Skill。
问候、通用计算机视觉问题、能力咨询和目标不明确的请求进入带最近会话上下文的
自然对话；目标不明确时先提出一个有用的澄清问题，不要求用户记忆 Skill 名称。
自然对话不会调用工具，也不会声称已经读取或修改项目。LLM 不可用时返回友好的
确定性说明；明确的平台请求仍可使用有限的中英文规则降级路由。

## 固定工具面

当前共 **16 个**固定 schema 工具：

- 项目：`projects_list`、`projects_get`、`project_overview`、`workflow_create`
- 数据：`datasets_list`、`datasets_get`、`dataset_audit`、`versions_list`
- 训练：`training_prepare`、`training_status`、`training_logs`
- 模型/部署：`models_list`、`models_get`、`deployment_prepare`、`deployment_status`
- 审批查询：`proposals_get`

没有 proposal 批准、Shell、任意 Python、Docker、通用 Executor 或密钥读取工具。列表、日志和审计输出均有限长并递归脱敏。
只读工具通过 MCP 标准 annotations 标记为只读、幂等、非破坏；创建草稿或
proposal 的工具明确标记为写操作，客户端仍可据此要求确认。

## API、PAT 与 LLM

| 路径 | 用途 |
|---|---|
| `/api/v1/agent/status` | 公共安全状态 |
| `/api/v1/agent/llm/status` | 配置完整性；不证明真实连通 |
| `/api/v1/agent/llm/test` | 对所选 Provider/模型发出真实测试请求 |
| `/api/v1/agent/sessions*` | 会话、消息、SSE、历史和审批 |
| `/api/v1/agent/tokens*` | PAT 创建、轮换、吊销和过期 |
| `/api/v1/mcp` | Streamable HTTP MCP |

PAT 明文只显示一次，数据库只保存摘要、前缀、scope、过期和吊销状态。可用 scope：`agent:read`、`agent:write`、`training:read`、`training:create`、`deployment:read`、`deployment:create`；任何 create 同时要求 `agent:write`。

DeepSeek、盘古和 OpenAI-compatible 使用彼此隔离的后端配置。`status` 只表示字段齐全，`test` 或真实会话才是连通证据；确定性降级不绕过权限、参数校验或审批。

## 风险与审批

| Tier | 例子 | 行为 |
|---|---|---|
| 0 | 查询项目、数据、任务、模型 | 权限通过后直接读取并记录 Trace |
| 1 | 创建可编辑工作流草稿等非付费写入 | 要求明确请求、写 scope 和审计 |
| 2 | 创建训练、算力或部署服务 | 只生成精确 proposal；网页人工批准后幂等执行 |
| 3 | 释放算力、删除服务、轮换 Key | 当前不向 Agent/MCP 暴露 |

proposal 对规范化参数和作用域计算摘要，数据库原子认领执行状态。重复批准返回已保存结果，不重复创建资源；部署明文 Key 仅在首次执行结果中出现。Fake Provider 测试只证明控制面和幂等协议，不证明真实付费云训练。

## 三种“Agent”不要混用

| 组件 | 当前定位 |
|---|---|
| WAVE Agent | 自然语言、Skills、固定工具、proposal 和结果展示 |
| Training Agent | 认领既有 TrainingJob，运行 runner 并回传状态 |
| Executor | 未挂载的历史任意命令 POC；设备身份、队列、白名单和 sandbox 未闭环 |

Executor 在完成短期设备凭据、持久命令租约、重放保护、命令签名/白名单、容器隔离、资源配额和完整审计前必须保持关闭，也不得接入 Skills 或 MCP。

## 验证

```powershell
Set-Location backend
python -m pytest tests/test_vela_skills.py tests/test_agent_gateway.py tests/test_wave_agent_e2e.py tests/test_wave_mcp.py -q
Pop-Location
python plugins/wave-agent/scripts/validate_plugin.py
```

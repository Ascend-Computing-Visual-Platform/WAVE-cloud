# WAVE Agent 安全边界

本文描述 WAVE Agent 的服务端控制。Skill 文本不是授权机制；所有工具
仍须经过身份、工作区、项目权限、scope 和风险策略检查。

## 身份与租户

内置路线使用当前登录用户 JWT，并把会话绑定到工作区和项目。外部路线
使用 Agent PAT，PAT 固定绑定用户和工作区。Gateway 在返回资源前重新
检查成员关系和项目权限；跨租户请求统一返回“不存在”，不泄露目标是否
真实存在。系统 LLM、MCP 或 Agent 都不使用超级管理员身份代用户执行。

## 风险等级

| 等级 | 例子 | 服务端行为 |
|---|---|---|
| Tier 0 | 查询项目、数据、任务、模型 | 权限通过后直接读取并记录 Trace |
| Tier 1 | 非付费配置写入 | 要求用户明确请求、写 scope 和审计 |
| Tier 2 | 创建训练、算力、发布服务 | 只允许 prepare；WAVE 人类批准后执行 |
| Tier 3 | 释放算力、删除服务、轮换部署 Key | 精确目标、风险说明和二次确认；当前不向 Agent/MCP 暴露 |

Gateway 对 Tier 2/3 非 prepare 直接调用返回 `approval_required`。MCP
没有批准工具；Agent 不能把自己的文本当作人类确认。

## Proposal 与幂等

proposal 对完整规范化参数计算 SHA-256，摘要包含用户、工作区、操作和
项目作用域。批准前训练 Job、ComputeSession、部署服务和部署 Key
均不存在。批准使用数据库条件更新原子认领 `executing` 状态；并发请求
只有一个进入执行器，其余返回执行中或既有终态。首次执行保存结果；重复
批准返回同一结果，不创建第二份资源。

自动化训练使用 Fake Provider，返回 `creates_real_cost=false`。没有真实
Provider 凭据和人工验收时不得把该结果描述为云训练成功。

## 密钥处理

- 系统 LLM Key 仅来自对应 Provider 的后端变量；DeepSeek 和盘古绝不
  读取 OpenAI/通用兼容 Key。旧兼容变量只供 `openai_compatible` 使用。
  安全状态接口不返回 Key、Header、长度或后缀。
- Agent PAT 明文仅创建/轮换响应显示一次；数据库保存摘要、前缀、scope、
  到期和吊销时间。
- ONNX 服务 Key 只在首次批准响应显示一次；proposal、消息、审计和
  后续读取只保存脱敏结果或不可逆摘要。
- `AgentTurnTrace` 和 `AgentAuditEvent` 在序列化前执行递归脱敏。
- 禁止使用 `VITE_*` 保存任何系统或用户密钥。

## 禁止能力

WAVE Agent 和 MCP 不注册任意 Shell、`shell=True`、任意 Python、
任意 Docker、未签名远程命令或 Executor poll/command。历史
`tools/wave_executor.py` 仍是高风险 POC，但 router 未挂载，不能通过
Skill 或 MCP 访问。

## 部署注意

1. 设置 `WAVE_PRODUCTION=true`、强 JWT secret、非 SQLite 数据库和精确
   CORS。
2. `VELA_PUBLIC_BASE_URL` 使用 HTTPS，并为 MCP 配置精确 Host/Origin。
3. LLM、Provider 和 PAT 密钥放入服务端 secret store，定期轮换。
4. 为 Agent/PAT/MCP 端点增加共享限流、告警、备份和审计留存。
5. 在真实计费 Provider 验收前保持 Fake/simulation 模式，人工核对
   proposal、账单、资源释放和 artifact。
6. 生产域名、真实云费用和不可逆数据迁移需要单独审批。

相关测试：

```powershell
Set-Location backend
python -m pytest `
  tests/test_agent_tokens.py `
  tests/test_agent_gateway.py `
  tests/test_wave_agent_e2e.py `
  tests/test_wave_mcp.py -q
```

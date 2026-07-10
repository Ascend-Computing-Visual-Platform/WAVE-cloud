# Copilot（LangGraph 控制面助手）

## 定位

Copilot 是已接入前端的对话、规划和审批控制面：

- 前端路由：`/copilot`
- 前端页面：`frontend/src/pages/Copilot/index.tsx`
- 后端前缀：`/api/copilot`
- 编排实现：`backend/app/copilot/`

Copilot 可以读取平台资源、生成计划、创建或迁移任务，并对敏感工具执行人工审批；它不会直接替代真实训练 runner、云 worker 或设备 Executor。

项目级状态见 [project-progress.md](project-progress.md)。实验性 WAVE Agent / Executor 见 [agent-executor-protocol.md](agent-executor-protocol.md)。

## 三类机制的区别

| 名称 | 入口 | 当前职责 |
|---|---|---|
| Copilot | `/api/copilot`, `/copilot` | 用户会话、LangGraph 规划、控制面工具和审批 |
| Training Agent | `/api/jobs/agent/claim`, metrics/logs/finish | 训练进程领取任务并回传状态 |
| WAVE Agent / Executor | `/api/agent`, Socket Executor 事件 | 实验性平台工具、提案和远程执行服务端框架 |

Copilot 创建或启动 `TrainingJob` 后，仍需 Training Agent、真实 runner 或云 Provider 执行训练。

## 关键代码

| 路径 | 用途 |
|---|---|
| `backend/app/copilot/graph.py` | LangGraph 图定义 |
| `backend/app/copilot/runner.py` | 消息轮次、审批恢复和事件生成 |
| `backend/app/copilot/nodes/` | 意图、规划、数据集、模型、压缩、训练和部署节点 |
| `backend/app/copilot/tools/registry.py` | Tool 风险分级 |
| `backend/app/copilot/tools/scripts.py` | 白名单脚本执行 |
| `backend/app/services/copilot_tools.py` | ORM 和领域工具 |
| `backend/app/services/copilot_session.py` | 会话、消息和待审批持久化 |
| `backend/app/routers/copilot.py` | REST/SSE API |
| `frontend/src/pages/Copilot/index.tsx` | 前端页面 |
| `frontend/src/api/copilot.ts` | REST 和 SSE 客户端 |
| `frontend/src/components/copilot/` | 审批卡片和计划展示 |

## 当前图流程

```mermaid
flowchart LR
  Intent[intent_parser]
  Planner[planner]
  Chat[chat]
  Workflow[workflow]
  Dataset[dataset]
  Model[model_config]
  Compression[compression]
  Train[train]
  Deploy[deploy]

  Intent --> Planner
  Planner -->|chat| Chat
  Planner -->|workflow| Workflow
  Planner -->|pipeline| Dataset
  Dataset --> Model --> Compression --> Train --> Deploy
```

| 节点 | 当前行为 | 边界 |
|---|---|---|
| `intent_parser` | 分类对话、工作流、流水线意图 | 规则和可选 LLM |
| `planner` | 生成本轮步骤 | 不执行外部训练 |
| `chat` | 通用对话 | 无 LLM 时返回规则引导 |
| `workflow` | 列出、创建或触发工作流 | 工作流 handler 多为模拟实现 |
| `dataset` | 查询并选择数据集 | 不完成云端数据准备 |
| `model_config` | 生成/校验 DSL | DSL -> PyTorch 仍为 stub |
| `compression` | 写入压缩配置 | 不执行真实蒸馏、剪枝或量化 |
| `train` | 生成高风险任务操作并中断审批 | `start` 主要更新数据库状态 |
| `deploy` | 本地结束或提出云迁移 | 不创建真实部署服务 |

## 会话与审批

主要数据模型：

| 模型 | 用途 |
|---|---|
| `CopilotSession` | 目标、状态、Pipeline 配置、关联 job 和 graph thread |
| `CopilotMessage` | user / assistant / system / tool 消息 |
| `CopilotPendingAction` | Tool、参数、风险、摘要和审批决定 |

审批流程：

```mermaid
sequenceDiagram
  participant UI as Copilot UI
  participant API as /api/copilot
  participant Graph as LangGraph
  participant DB as Database

  UI->>API: send message
  API->>Graph: invoke
  Graph-->>API: interrupt for risky tool
  API->>DB: persist pending action
  API-->>UI: approval card
  UI->>API: approve or reject
  API->>API: execute approved control-plane tool
  API->>Graph: resume
  API-->>UI: updated session
```

高风险操作应保持审批，尤其是创建/启动任务、迁移、执行白名单脚本和未来云资源操作。

## API

鉴权使用用户 Bearer JWT。`COPILOT_ENABLED=false` 时 API 返回 503。

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/api/copilot/sessions` | 会话列表 |
| POST | `/api/copilot/sessions` | 创建会话 |
| GET | `/api/copilot/sessions/{id}` | 会话、消息和待审批详情 |
| PATCH | `/api/copilot/sessions/{id}` | 重命名 |
| DELETE | `/api/copilot/sessions/{id}` | 删除 |
| POST | `/api/copilot/sessions/{id}/messages` | 同步执行一轮 |
| POST | `/api/copilot/sessions/{id}/messages/stream` | SSE 推送计划、工具、审批和完成事件 |
| POST | `/api/copilot/sessions/{id}/approve` | 批准或拒绝待审批动作 |
| GET | `/api/copilot/llm/status` | Provider 和配置状态，不返回密钥 |
| POST | `/api/copilot/llm/test` | LLM 连通性测试 |

精确请求/响应模型以 `routers/copilot.py` 和 OpenAPI 为准。

## LLM 配置

```env
COPILOT_ENABLED=true
COPILOT_LLM_PROVIDER=custom
OPENAI_API_KEY=
OPENAI_BASE_URL=
COPILOT_MODEL=gpt-4o-mini
COPILOT_MAX_STEPS=12
COPILOT_REQUIRE_APPROVAL=true
```

Provider 预设支持 `openai`、`mimo`、`mimo_cn`、`custom`。MiMo 使用 OpenAI 兼容接口，不再依赖独立代理脚本。

没有 `OPENAI_API_KEY` 时，Copilot 的规则路径和部分控制面流程仍可运行，但不能将其描述为完整 LLM 能力。

## Tool 风险边界

| 风险 | 示例 | 默认审批 |
|---|---|---|
| low | 查询数据集、任务、仓库，校验工作流 | 否 |
| medium | 创建部分控制面资源 | 取决于配置 |
| high | 创建/启动/迁移任务，执行白名单脚本 | 必须 |

白名单脚本只能来自 `backend/scripts/copilot/manifest.yaml`；禁止把任意用户文本直接交给 shell。

## 已知缺口

1. `create_and_start_job` 不会自动拉起 `tools/wave_train.py`。
2. 云迁移不会完成真实 Provider 生命周期。
3. DSL 翻译和压缩节点仍包含 stub/配置占位。
4. 工作流执行成功可能只是模拟 handler 成功。
5. 部署节点没有真实服务创建、设备发布或回滚。
6. Copilot 与实验性 WAVE Agent 的长期产品边界仍需收敛。

## 测试

```bash
python -m pytest \
  backend/tests/test_copilot_api.py \
  backend/tests/test_copilot_intent.py \
  backend/tests/test_copilot_llm.py \
  backend/tests/test_copilot_tools.py -v
```

完整测试和 CI 口径见 [development-and-ci.md](development-and-ci.md)。

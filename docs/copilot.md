# Copilot（LangGraph 控制面助手）

> 迁移说明：面向用户的产品已经统一为 **WAVE Agent**。当前实现、安装和
> 安全事实源是 [vela-architecture.md](vela-architecture.md)、
> [vela-skills.md](vela-skills.md) 与 [vela-security.md](vela-security.md)。
> `/api/copilot` 只保留为同一 WAVE Agent router 的弃用兼容别名，
> `/copilot` 会跳转 `/agent`。本文以下内容记录旧 LangGraph Copilot 的
> 历史设计，不能作为当前路由或工具清单依据。

Copilot 是已接前端的对话、规划和审批控制面：

- 前端：`/copilot`, `frontend/src/pages/Copilot/`
- 后端：`/api/copilot` 与 `/api/v1/copilot`
- 编排：`backend/app/copilot/`

它可以读取平台资源、生成计划并提出/执行经批准的控制面操作，但不会绕过 Training Agent、云 Provider、工作流 handler 或部署服务各自的真实边界。

## 与其他 Agent 的区别

| 名称 | 当前职责 |
|---|---|
| Copilot | 面向用户的会话、LangGraph 规划、平台工具和审批 |
| Training Agent | 认领 TrainingJob，运行 `tools/wave_train.py` 并回传状态 |
| WAVE Agent / Executor | 实验性会话、提案和通用命令执行 POC |

Copilot 创建/启动 Job 后，只有对应 worker/Provider 已启用且配置正确时，任务才会真实执行。

## 图流程

```mermaid
flowchart TD
  Intent[intent]
  Plan[planner]
  Chat[chat]
  Flow[workflow]
  Data[dataset]
  Model[model config]
  Train[train approval]
  Deploy[deploy]

  Intent --> Plan
  Plan --> Chat
  Plan --> Flow
  Plan --> Data --> Model --> Train --> Deploy
```

| 节点 | 当前行为 | 边界 |
|---|---|---|
| intent / planner | 规则和可选 LLM 分类、生成步骤 | 不直接执行外部资源 |
| chat | 通用对话；无 LLM 时规则降级 | 不代表已配置 LLM |
| workflow | 列出、创建或触发工作流 | 真实与模拟 handler 并存 |
| dataset | 查询/选择数据集，工具可调用真实 COCO 导出 | 大规模云数据准备仍需 Provider 链路 |
| model_config | 生成/校验 DSL | DSL→PyTorch 只支持线性 `nn.Sequential` 子集 |
| compression | 写入压缩配置 | 蒸馏、剪枝、量化仍可能被 runner 记录为 skipped |
| train | 提出高风险 Job 创建/启动并等待审批 | 本地 worker 或真实云 Provider 决定是否执行 |
| deploy | 提出部署操作 | ONNX CPU 服务真实；统一端侧/云发布未闭环 |

## 会话与审批

| 模型 | 用途 |
|---|---|
| `CopilotSession` | 目标、状态、Pipeline、关联 Job 和 graph thread |
| `CopilotMessage` | user / assistant / system / tool 消息 |
| `CopilotPendingAction` | Tool、参数、风险、摘要和审批决定 |

```mermaid
sequenceDiagram
  participant UI as Copilot UI
  participant API as Copilot API
  participant Graph as LangGraph
  participant DB as Database

  UI->>API: message
  API->>Graph: invoke
  Graph-->>API: risky action interrupt
  API->>DB: persist pending action
  API-->>UI: approval card
  UI->>API: approve or reject
  API->>Graph: execute and resume
  API-->>UI: updated session
```

创建/启动/迁移任务、运行脚本和产生云费用的操作必须保持清晰审批。审批只能授权显示的具体动作，不能作为 Executor 任意命令的通用许可。

## API

鉴权使用用户 Bearer JWT。`COPILOT_ENABLED=false` 时 API 不可用。

| 方法 | 路径 | 用途 |
|---|---|---|
| GET/POST | `/sessions` | 列表/创建会话 |
| GET/PATCH/DELETE | `/sessions/{id}` | 详情、重命名、删除 |
| POST | `/sessions/{id}/messages` | 同步运行一轮 |
| POST | `/sessions/{id}/messages/stream` | SSE 事件 |
| POST | `/sessions/{id}/approve` | 批准/拒绝待审批动作 |
| GET | `/llm/status` | Provider 配置状态，不返回密钥 |
| POST | `/llm/test` | LLM 连通性测试 |

表中路径位于 `/api/copilot` 或 `/api/v1/copilot` 下；精确 schema 以 OpenAPI 为准。

## LLM 配置

```dotenv
COPILOT_ENABLED=true
COPILOT_LLM_PROVIDER=custom
OPENAI_API_KEY=
OPENAI_BASE_URL=
COPILOT_MODEL=gpt-4o-mini
COPILOT_MAX_STEPS=12
COPILOT_REQUIRE_APPROVAL=true
```

Provider 预设支持 `openai`、`mimo`、`mimo_cn`、`custom`。MiMo 使用 OpenAI 兼容接口，没有独立代理脚本。无 `OPENAI_API_KEY` 时，规则路径和部分控制面流程仍可运行，但不是完整 LLM 体验。

## Tool 风险

| 风险 | 示例 | 默认审批 |
|---|---|---|
| low | 查询数据集、任务、仓库，校验工作流 | 否 |
| medium | 创建部分控制面资源 | 按配置 |
| high | 创建/启动/迁移任务，运行允许的脚本，产生费用 | 必须 |

脚本只能来自 `backend/scripts/copilot/manifest.yaml` 白名单；禁止把任意用户文本直接交给 shell。

## 当前执行边界

- 本地 Training Agent 已能在显式启用后自动认领 queued Job 并运行真实 runner；旧的“只能改数据库状态”结论失效。
- AutoDL 与 ModelArts 已有真实生命周期；PAI adapter 仍有配置缺陷且未验收。
- 工作流只有部分 handler 真实，其他 `_simulated` 结果必须显式标识。
- COCO 导出是真实实现；DSL 编译是线性子集，不是任意图编译。
- ONNX CPU 服务可真实推理；通用部署占位端点、Ascend 发布和回滚仍未闭环。
- 压缩配置存在不代表 runner 已执行蒸馏、剪枝或量化。
- Copilot 与实验性 WAVE Agent 的长期产品边界仍需收敛。

这些模块的最新状态只在 [project-progress.md](project-progress.md) 维护。

## 测试

```bash
python -m pytest \
  backend/tests/test_copilot_api.py \
  backend/tests/test_copilot_intent.py \
  backend/tests/test_copilot_llm.py \
  backend/tests/test_copilot_tools.py -v
```

完整 CI 口径见 [development-and-ci.md](development-and-ci.md)。

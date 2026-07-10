# Copilot（LangGraph 全流程助手）

## Scope

- **覆盖**：Copilot 与 Training Agent 的命名区分、LangGraph 状态机、审批（HITL）、REST/SSE API、数据模型、内部 Tool、前端页面、环境变量、联调与测试、已实现边界与未来缺口。
- **不覆盖**：训练边车 HTTP 上报（见 [backend.md](backend.md)「Socket.IO 与 Agent 上报」）、通用 JWT 鉴权（见 [backend.md](backend.md)）、DSL 算法 stub 契约（见 [architecture-overview.md](architecture-overview.md)）。

## Key paths

| 路径 | 用途 |
|------|------|
| `backend/app/copilot/` | LangGraph 图、节点、checkpointer、runner |
| `backend/app/copilot/graph.py` | `StateGraph` 定义与 `compile` |
| `backend/app/copilot/llm.py` | 统一 LLM 接口（OpenAI 兼容） |
| `backend/app/copilot/llm_providers.py` | Provider 预设（openai / mimo / mimo_cn / custom） |
| `backend/app/copilot/intent_keywords.py` | 工作流/流水线意图关键词共享表 |
| `backend/app/copilot/nodes/chat.py` | 通用对话节点 |
| `backend/app/copilot/nodes/workflow.py` | 工作流创建/列表/执行节点 |
| `backend/app/copilot/runner.py` | 消息轮次、审批恢复、SSE 事件 |
| `backend/app/copilot/tools/registry.py` | Tool 风险分级 |
| `backend/app/copilot/tools/scripts.py` | 白名单脚本执行 |
| `backend/app/routers/copilot.py` | `/api/copilot` REST |
| `backend/app/services/copilot_tools.py` | 内部 Tool（ORM / editor 逻辑） |
| `backend/app/services/copilot_session.py` | 会话/消息/待审批持久化 |
| `backend/app/services/pipeline_config.py` | `PipelineConfig` Pydantic |
| `backend/app/db_models.py` | `CopilotSession` / `CopilotMessage` / `CopilotPendingAction` |
| `backend/scripts/copilot/` | 白名单脚本与 `manifest.yaml` |
| `backend/tests/test_copilot_api.py` | Copilot API pytest |
| `backend/tests/test_copilot_intent.py` | 意图分类与图路由 pytest |
| `backend/tests/test_copilot_llm.py` | LLM Provider pytest |
| `backend/tests/test_copilot_tools.py` | Tool / 脚本 pytest |
| `backend/scripts/copilot/test_llm.py` | LLM 连接 CLI 自检 |
| `frontend/src/pages/Copilot.tsx` | AI 助手页面 |
| `frontend/src/api/copilot.ts` | 前端 API + SSE |
| `frontend/src/components/copilot/` | `ApprovalCard`、`PlanCard` |

## When to read

- 扩展「一句话训练」编排、新增 Copilot Tool 或图节点时。
- 排查审批卡住、`waiting_approval` 状态、SSE 无事件时。
- 区分 **Copilot**（LLM 编排）与 **Training Agent**（metrics/logs 上报）时。
- 配置 `OPENAI_API_KEY` 或关闭 `COPILOT_ENABLED` 时。

---

## 命名约定：Copilot vs Training Agent

| 名称 | 含义 | 鉴权 | 典型操作 |
|------|------|------|----------|
| **Copilot** | 控制面内的 LangGraph 工作流助手 | 用户 `Authorization: Bearer` | 选数据集、写 `pipeline_config`、创建/启动任务（需审批）、迁移云端 |
| **Training Agent** | 训练进程边车（桌面/容器，规划中） | `X-Agent-Token`（`JOB_AGENT_SECRET`） | `POST /api/jobs/{id}/metrics`、`/logs` → Socket 推送监控页 |

二者职责分离：Copilot **编排并触发控制面 API**；真实训练执行仍依赖未来桌面 Agent / 云 worker，当前 `POST /api/jobs/{id}/start` 仅更新 DB 状态并写日志。

```mermaid
flowchart TB
  subgraph browser [浏览器]
    CopilotUI["/copilot"]
    MonitorUI["/train/monitor"]
  end
  subgraph api [FastAPI]
    CopilotAPI["/api/copilot"]
    JobsAPI["/api/jobs"]
    SIO[Socket.IO]
  end
  subgraph orchestration [Copilot 编排]
    LG[LangGraph]
    Tools[内部 Tools]
  end
  subgraph execution [计算执行 - 未完整实现]
    DesktopAgent[桌面 Training Agent]
  end
  CopilotUI --> CopilotAPI --> LG --> Tools --> JobsAPI
  LG --> HITL[用户审批]
  JobsAPI --> SIO --> MonitorUI
  DesktopAgent -->|metrics/logs| JobsAPI
```

---

## 系统架构

Copilot 运行在 **FastAPI 控制面进程内**（不单独拆微服务）。一次用户消息触发 LangGraph 一轮遍历；高风险步骤在节点内 `interrupt()`，持久化 `copilot_pending_actions`，用户 `approve` 后 `Command(resume=...)` 继续。

```mermaid
flowchart TB
  Intent[intent_parser]
  Plan[planner]
  Chat[chat]
  WF[workflow]
  DS[dataset]
  MC[model_config]
  CP[compression]
  TR[train]
  DP[deploy]
  Intent --> Plan
  Plan -->|chat| Chat
  Plan -->|workflow| WF
  Plan -->|pipeline| DS
  DS --> MC --> CP --> TR --> DP
```

| 节点 | 文件 | 行为（当前实现） |
|------|------|------------------|
| `intent_parser` | `nodes/intent.py` | 分类 `chat` / `pipeline` / `workflow`；解析 epoch、云端/压缩关键词 |
| `planner` | `nodes/planner.py` | 按 `intent_type` 生成步骤：对话无步骤；工作流仅 `workflow`；流水线 `dataset → … → train → deploy?` |
| `chat` | `nodes/chat.py` | LLM 通用对话；无 LLM 时返回引导文案 |
| `workflow` | `nodes/workflow.py` | 列出/创建/执行工作流；创建时可 LLM 生成 WorkflowSpec |
| `dataset` | `nodes/dataset.py` | `list_datasets`，默认选最新数据集 |
| `model_config` | `nodes/model_config.py` | 生成最小 DSL → `validate_workflow` / `translate_dsl`（stub） |
| `compression` | `nodes/compression.py` | 写入 `CompressionConfig` 占位（不执行真实压缩） |
| `train` | `nodes/train.py` | **`interrupt`**：`create_and_start_job` 待审批 |
| `deploy` | `nodes/deploy.py` | 若需云端：**`interrupt`** `migrate_job`；否则标记完成 |

**Checkpointer**：`langgraph.checkpoint.sqlite.SqliteSaver`，默认文件 `backend/data/copilot_checkpoints.db`（`Settings.copilot_checkpoint_path()`）。线程 ID 使用 `CopilotSession.graph_thread_id`。

**LLM**：`copilot/llm.py` + `llm_providers.py` 提供 OpenAI 兼容多 Provider（`COPILOT_LLM_PROVIDER`：`openai` \| `mimo` \| `mimo_cn` \| `custom`）。未配置 `OPENAI_API_KEY` 时 `llm_available()` 为 false，流水线/工作流节点仍可用规则逻辑跑通演示闭环。诊断：`GET /api/copilot/llm/status`、`POST /api/copilot/llm/test`。

---

## 数据模型

### ORM（`db_models.py`）

| 表 | 实体 | 要点 |
|----|------|------|
| `copilot_sessions` | `CopilotSession` | `status`: `active` \| `waiting_approval` \| `completed` \| `failed`；`pipeline_config_json`；`job_id`；`graph_thread_id` |
| `copilot_messages` | `CopilotMessage` | `role`: user \| assistant \| system \| tool；`content_json` |
| `copilot_pending_actions` | `CopilotPendingAction` | `tool_name`、`arguments_json`、`risk`、`summary`、`decision`: pending \| approved \| rejected |

`TrainingJob` **首期未扩列**；流水线配置存在 session 上，关联任务通过 `CopilotSession.job_id`。

### PipelineConfig（`services/pipeline_config.py`）

```json
{
  "dataset_id": "uuid",
  "dsl": { "version": 1, "nodes": [], "edges": [] },
  "train": { "epochs": 10, "lr": 0.001, "batch_size": 32 },
  "compression": { "distill": false, "prune": false, "quantize": true },
  "deploy": { "target": "cloud", "notes": "..." },
  "dsl_preview": "# generated stub\n..."
}
```

---

## REST API（`/api/copilot`）

鉴权：与用户其它业务接口相同，`Depends(get_current_user)`。`COPILOT_ENABLED=false` 时返回 **503**。

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/copilot/sessions` | 当前用户会话列表 |
| POST | `/api/copilot/sessions` | 创建会话，body: `{ "goal": "可选首句" }` |
| GET | `/api/copilot/sessions/{id}` | 详情：消息、`pipeline_config`、`pending_action` |
| PATCH | `/api/copilot/sessions/{id}` | 重命名会话（`goal_text`） |
| DELETE | `/api/copilot/sessions/{id}` | 删除会话 |
| POST | `/api/copilot/sessions/{id}/messages` | 发送消息，同步跑图一轮 |
| POST | `/api/copilot/sessions/{id}/messages/stream` | 同上，**SSE** 推送 `plan` / `tool` / `interrupt` / `done` |
| POST | `/api/copilot/sessions/{id}/approve` | 审批，body: `{ "action_id", "approved", "comment?" }` |
| GET | `/api/copilot/llm/status` | LLM 配置与 Provider 列表（无密钥） |
| POST | `/api/copilot/llm/test` | 发送探测 prompt 验证第三方 API 连通性 |

响应仍遵循全局信封 `{ "ok": true, "data": ... }`（见 [backend.md](backend.md)）。

### 审批流程

```mermaid
sequenceDiagram
  participant UI as Copilot 页
  participant API as /api/copilot
  participant LG as LangGraph
  participant DB as SQLite

  UI->>API: POST .../messages { content }
  API->>LG: invoke(thread_id)
  LG->>LG: train 节点 interrupt()
  LG-->>API: StateSnapshot.tasks[].interrupts
  API->>DB: CopilotPendingAction + status=waiting_approval
  API-->>UI: pending_action 摘要
  UI->>API: POST .../approve { approved: true }
  API->>API: 执行 create_and_start_job / migrate_job
  API->>LG: Command(resume)
  API-->>UI: session 更新 + job_id
```

拒绝审批：会话 `status=failed`，图以 `resume({ approved: false })` 结束。

---

## Tool 风险分级

定义于 `backend/app/copilot/tools/registry.py`；实现于 `backend/app/services/copilot_tools.py`（直接调 ORM，不经 HTTP）。

| Tool | 风险 | 审批（`COPILOT_REQUIRE_APPROVAL=true`） |
|------|------|----------------------------------------|
| `list_datasets`, `list_jobs`, `list_train_repos` | low | 否 |
| `validate_workflow`, `translate_dsl` | low | 否 |
| `create_dataset` | medium | 是（配置开启时） |
| `create_job`, `create_and_start_job`, `start_job`, `migrate_job`, `run_copilot_script` | high | **必须** |

图内 `interrupt` 使用的逻辑名 **`create_and_start_job`**：审批通过后由 `runner._execute_approved_tool` 依次 `create_job` + `start_job`（并 `emit_job_log`）。

### 白名单脚本

| 路径 | 说明 |
|------|------|
| `backend/scripts/copilot/manifest.yaml` | 注册脚本名、风险、`path` |
| `backend/scripts/copilot/echo_plan.py` | 开发用：打印 pipeline 摘要，不写盘 |

执行入口：`copilot/tools/scripts.py` → `subprocess`，禁止任意 shell；仅 manifest 内脚本。

---

## 与现有控制面的对接

| Copilot 步骤 | 调用的现有能力 | 限制 |
|--------------|----------------|------|
| 选数据集 | `copilot_tools.list_datasets` | 无数据时需用户先在「数据集」页上传 |
| 模型配置 | `validate_workflow` + `translate_dsl` | 翻译为 **editor stub**，非真实 PyTorch |
| 训练 | `create_job` + `start_job` | **不启动**真实训练进程 |
| 监控 | 前端跳转 `/train/monitor?job=` | 进度依赖 Training Agent 或 `agent_ingest_demo.py` |
| 部署 | `migrate_job` | 仅 `mode=cloud`, `status=queued`；无云 worker |

---

## 环境变量

详见 [configuration.md](configuration.md)。摘要：

| 变量 | 字段 | 默认 | 说明 |
|------|------|------|------|
| `COPILOT_ENABLED` | `copilot_enabled` | `true` | 关闭后 Copilot API 返回 503 |
| `OPENAI_API_KEY` | `openai_api_key` | — | 配置后启用 LLM 工厂 |
| `OPENAI_BASE_URL` | `openai_base_url` | — | OpenAI 兼容端点（DeepSeek / MiMo 等） |
| `COPILOT_MODEL` | `copilot_model` | `gpt-4o-mini` | 模型名 |
| `COPILOT_MAX_STEPS` | `copilot_max_steps` | `12` | 防死循环（预留） |
| `COPILOT_REQUIRE_APPROVAL` | `copilot_require_approval` | `true` | 敏感 Tool 是否必须 interrupt |

模板见仓库根 [`.env.example`](../.env.example)。

---

## 前端

| 路径 | 组件 | 说明 |
|------|------|------|
| `/copilot` | `CopilotPage` | 对话 + `ApprovalCard` + 右侧 `PlanCard`（JSON 配置） |
| 侧栏 | `AppLayout` | 「AI 助手」入口 |

API 模块：`frontend/src/api/copilot.ts`

- 非流式：`sendCopilotMessage`
- 流式：`streamCopilotMessage`（`fetch` + ReadableStream 解析 SSE）
- 审批：`approveCopilotAction`

`VITE_USE_MOCK=true` 时走 `mockApi.ts` 中 Copilot mock。

训练启动后页面提供深链：**训练监控**（`?job=`）、**任务与迁移**。

---

## 本地联调

### 1. 启用 Copilot

```bash
# .env（仓库根）
COPILOT_ENABLED=true
COPILOT_REQUIRE_APPROVAL=true
# 可选 LLM
# OPENAI_API_KEY=sk-...
# OPENAI_BASE_URL=https://api.openai.com/v1
```

### 2. 准备数据

登录前端 → **数据集** 至少创建一个数据集并上传图片（否则 Copilot 会提示无数据集）。

### 3. 对话示例

打开 **AI 助手**，输入例如：

```text
用我最新的数据集训一个小模型，epoch 设 10，量化后迁移云端
```

预期：展示执行计划 → **训练** 步骤弹出审批（`create_and_start_job`）→ 批准后可在右侧看到 `job_id` → 若含「云端」可能第二次审批 **migrate_job**。

### 4. 验证控制面

- **任务与迁移**：任务 `status=running`（本地）或 `mode=cloud`（迁移后）
- **训练监控**：`?job=<uuid>`；真实曲线需 `JOB_AGENT_SECRET` + `agent_ingest_demo.py`（见 [development-and-ci.md](development-and-ci.md)）

### 5. API 快速探测

```bash
# 登录后取 TOKEN
curl -s -X POST http://127.0.0.1:5000/api/copilot/sessions \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"goal":"训练 5 epoch"}'

curl -s -X POST "http://127.0.0.1:5000/api/copilot/sessions/<SESSION_ID>/messages" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"content":"用最新数据集训 5 epoch"}'
```

---

## 测试

```bash
# 仓库根
pip install -r requirements.txt
python -m pytest backend/tests/test_copilot_api.py backend/tests/test_copilot_tools.py -v
```

- `conftest.py` 对 Copilot 使用 **MemorySaver** 作为 checkpointer，避免测试污染 `copilot_checkpoints.db`。
- 覆盖：会话 CRUD、消息流、interrupt + approve、SSE、Tool 注册表、白名单脚本。

全量后端：`python -m pytest backend/tests`。

---

## 已实现 vs 占位

### 已实现

| 能力 | 说明 |
|------|------|
| LangGraph 七节点流水线 | 规则 + 可选 LLM |
| 会话 / 消息 / 待审批 ORM | `create_all` 自动建表 |
| interrupt + approve 恢复 | `StateSnapshot.tasks[].interrupts` |
| 内部 Tool 调数据集 / 任务 / DSL | `copilot_tools.py` |
| SSE 流式事件 | `/messages/stream` |
| 前端 Copilot 页 + 审批 UI | `/copilot` |
| pytest | `test_copilot_*` |

### 占位或未接入

| 能力 | 说明 |
|------|------|
| 真实训练执行 | Training Agent 的 claim/metrics/logs/finish API 已有；仍缺常驻真实 runner，实验性 Executor 客户端也未交付 |
| DSL → PyTorch | 仍用 editor **stub** |
| 蒸馏 / 剪枝 / 量化执行 | 仅写 `pipeline_config.compression` |
| 一键部署 | `migrate` 仅改 DB；无 ModelArts / 推理端点 API |
| Copilot Socket 推送 | 首期仅 SSE；未发 `copilot:step` |
| `prompts/` 目录 | 各节点以代码内启发式为主，未拆 prompt 文件 |
| RAG / CodeArts AI | 未接 |

---

## 扩展指南

### 新增 LangGraph 节点

1. 在 `backend/app/copilot/nodes/` 增加模块。
2. 在 `graph.py` 中 `add_node` 并调整 `add_conditional_edges`。
3. 若需 DB：通过 `copilot/context.py` 的 `get_run_context()` 取 `db` / `user`（由 `runner` 在 invoke 前 `set_run_context`）。

### 新增 Tool

1. 在 `copilot_tools.py` 实现业务函数。
2. 在 `tools/registry.py` 注册 `ToolSpec`（风险级别）。
3. 在对应节点或 `runner._execute_approved_tool` 中调用；高风险在节点内 `interrupt({ tool_name, arguments, summary })`。

### 新增白名单脚本

1. 将 `.py` 放入 `backend/scripts/copilot/`。
2. 在 `manifest.yaml` 注册。
3. 在 `tools/scripts.py` 的 `run_script` 中按需解析参数（参考 `echo_plan`）。

### 新增 REST 端点

1. 扩展 `routers/copilot.py`。
2. 在 `main.py` 的 `/api/copilot` 挂载已存在，一般无需改 `main.py`。
3. 补充 `backend/tests/test_copilot_api.py`。

---

## 未来工作（产品级，Copilot 之外）

与 [project-progress.md](project-progress.md) 对齐，按优先级：

| 优先级 | 项 | 说明 |
|--------|-----|------|
| P0 | 训练执行层 | 桌面 / 云 worker、Docker、checkpoint → OBS |
| P0 | `TrainingJob` 扩展 | `pipeline_config_json`、超参路径、队列消费 |
| P0 | 真实 DSL + CodeArts | 替换 editor stub |
| P1 | 压缩流水线 | Copilot 从写 JSON 变为触发子 job |
| P1 | 部署 API | ModelArts / ECS / 推理端点 |
| P1 | OBS STS | Agent 短期密钥 |
| P2 | Socket `copilot:step` | 与 `job:*` 同屏 |
| P2 | 版本三位一体事务 | DB + commit + 权重对齐 |
| P2 | 多轮澄清 interrupt | 缺数据集 / 标注完成度 |
| P3 | 独立 Copilot worker | Celery / Redis |
| P3 | RAG、CodeArts AI | planner 增强 |

---

## 相关文档

- [architecture-overview.md](architecture-overview.md) — 系统边界与 Copilot 简图
- [backend.md](backend.md) — 全量路由表（含 `/api/copilot`）
- [frontend.md](frontend.md) — `/copilot` 路由与 `api/copilot.ts`
- [configuration.md](configuration.md) — Copilot 环境变量
- [development-and-ci.md](development-and-ci.md) — 启动、pytest、Training Agent 演示
- [project-progress.md](project-progress.md) — 愿景与四层进度

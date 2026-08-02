# 前后端 API 对齐审计报告

> 日期：2026-08-02
> 方法：静态提取前端所有 `api.*()` 调用路径 vs 后端所有 `@router.*()` 路由（含 `include_router` prefix 拼接、尾斜杠/动态参数归一化），再做 i18next 式人工核对。

---

## 1. 总体统计

| 指标 | 数量 |
|---|---|
| 前端 API 调用（唯一 method+path） | **175** |
| 后端 API 路由（唯一 method+path） | **267** |
| **两端对齐** | **172**（前端 98.3%） |
| 前端调用但后端缺失 | **3**（全部为未使用的死函数） |
| 后端存在但前端未调用 | **95**（大部分为内部服务/兼容别名/后端先行功能） |

> 说明：后端同时挂载 `/api`（前端使用）与 `/api/v1`（版本化）两套；前端 baseURL 为 `/api`。统计基于相对路径。

---

## 2. 前端调用但后端缺失（3 个）

全部集中在 **`frontend/src/api/workspaces.ts` 的 data-sources 数据源接口**：

| Method | 路径 | 前端函数 | 结论 |
|---|---|---|---|
| GET | `/workspaces/{id}/data-sources` | `listWorkspaceDataSources()` | 死函数 |
| POST | `/workspaces/{id}/data-sources/{id}/sync` | `syncWorkspaceDataSource()` | 死函数 |
| DELETE | `/workspaces/{id}/data-sources/{id}` | `deleteWorkspaceDataSource()` | 死函数 |

- 后端**无** data-sources 路由（`backend/app/routers/workspaces.py` 未实现）。
- 前端这 3 个函数**没有任何页面 import/调用**（grep 全库无引用），纯死代码；本地 mock 分支也无效。
- **影响**：当前无实际断链；但若未来启用"数据源"功能，需后端补齐路由。
- **建议**：删除这 3 个死函数，或标注"待后端实现"。

---

## 3. 后端存在但前端未调用（95 个，按性质分类）

| 分类 | 数量 | 说明 |
|---|---|---|
| **executor / Agent 内部服务 API** | 17 | `/devices`、`/gpu-info`、`/health`、`/poll`、`/result`、`/heartbeat`（executor_api），`/jobs/agent/*`、`/jobs/{id}/{control,finish,stop,metrics,logs,checkpoints}` —— 由本地执行器/Agent 运行时调用，**非 Web 前端** |
| **copilot `/copilot/*` 兼容别名** | 13 | 后端 `copilot.py` 同时挂 `/agent` 与 `/copilot`（deprecated），前端用 `/agent/*`（`AGENT_BASE="/agent"`），`/copilot/*` 为兼容保留 |
| **AutoDL / ModelArts / 云部署后端** | 19 | `/compute/autodl/*`、`/compute/ssh/*`、`/deploy/cloud/*`（modelarts/sts/swr/functiongraph）—— 云服务侧接口，前端本地走 mock 或未接入 |
| **collaboration 团队协作** | 12 | `/workspaces/{ws}/teams/{t}/collaboration/*` —— 后端先行实现，前端未接入 |
| **billing / 计费** | 7 | `/workspaces/{ws}/billing/*`（invoices/packs/subscription）—— 后端先行，前端未接入 |
| **auth 补充** | 9 | `/auth/oauth/*/callback`、`/auth/providers`、`/auth/github/token`、`/auth/wechat/*`、`/auth/huawei-consumer/token`、`/auth/test-login`、`/register` —— OAuth 回调多为浏览器跳转，其余未用 |
| **marketplace community 管理** | 5 | `/marketplace/community/threads/{id}`、`/replies/{id}` 的详情/删除/编辑 —— 前端仅用列表与发帖 |
| **media / 资源文件** | 3 | `/media/dataset-image`、`/media/model-file`、`/resource-files` —— 经 `<img>`/文件 URL 直接访问，非 `api.*` 调用 |
| **其他** | 5 | `/workflows/{id}/run`、`/workflows/{id}/validate`、`/workflows/{id}/run/step`、`/logs/report`、`/task-templates/{id}` —— 部分为 SSE/内部/未接入 |
| **agent 补充** | 4 | `/agent/chat`、`/agent/sessions/{id}/messages/stream`（后者被前端 `fetch` SSE 调用，脚本仅抓 `api.*` 未计入）、`/marketplace/assets/{id}` 删除/编辑 —— 部分经 fetch/SSE 或未用 |

> 注：`/agent/sessions/{id}/messages/stream` 实为前端 `copilot.ts:202` 用原生 `fetch` 建立的 SSE 流，实际**已对齐**（脚本只统计 `api.*` 调用）。其余多数为后端先行或内部链路。

---

## 4. 潜在风险点

1. **data-sources 死函数**（3 个）：若有人误用会直接 404。建议删除或标注。
2. **billing / collaboration 后端先行**：前端 PlanBilling 页目前为静态展示，若后续接真实账单/订阅，需确认与 `/workspaces/{ws}/billing/*` 字段契约。
3. **copilot 双挂载**（`/agent` + `/copilot`）：长期保留会重复维护，建议前端完全迁移到 `/agent` 后移除 `/copilot` 兼容。

---

## 5. 结论

- 前端 **98% 的活跃 API 调用与后端对齐**，无功能性断链。
- 唯一的"前端独有"是 3 个 **data-sources 死函数**（后端无路由、前端无调用方）。
- 95 个后端独有路由**几乎全部合理**（内部服务 API、copilot 兼容别名、后端先行功能、OAuth/资源直连），不需处理。
- 建议清理 data-sources 死代码；后续新功能（计费/协作）接入时以本清单为契约基准。

---

## 6. 接口层对齐实施（2026-08-02 更新）

### 已完成（纯前端改动，后端零改动）

**前端已完全转移至 `/agent`**：`copilot.ts` 全部使用 `AGENT_BASE="/agent"`（sessions/messages/approve/llm/*），无任何 `/copilot` API 调用；SPA 层 `/copilot → /agent` 兼容重定向保留。copilot 兼容路由由后端保留（未修改后端）。

**前端新增客户端函数覆盖后端接口**：

| 文件 | 新增函数 | 覆盖接口数 |
|---|---|---|
| `api/billing.ts`（新建） | get/upgrade/cancelSubscription、listPrepaidPacks、purchasePrepaidPack、list/getInvoice | 7 |
| `api/collaboration.ts`（新建） | assign/autoDistribute/getMy/submitReview/review/getReviewQueue tasks、workload、activity、training share/list、dataset share/list | 13 |
| `api/executor.ts`（新建） | register/heartbeat/poll/result/devices/gpu-info/health | 7 |
| `api/resourceFiles.ts`（新建） | listResourceFiles | 1 |
| `api/trainStudio.ts`（补充） | getTaskTemplate、autodl 系列(7)、ssh/check、ledger、mock-grant、stopComputeSession | 12 |
| `api/deploy.ts`（补充） | getCloudStatus、cloud sts/modelarts/swr/functiongraph(6)、getDeploymentService、runServiceInference、deleteDeploymentKey | 9 |
| `api/auth.ts`（补充） | getAuthProviders、testLogin、wechatNativeAuthorize/Callback | 4 |
| `api/marketplace.ts`（补充） | update/deleteAsset、get/update/deleteThread、update/deleteReply | 7 |
| `api/workflows.ts`（补充） | runWorkflow、runWorkflowStep、validateWorkflow | 3 |
| `api/logs.ts`（补充） | reportFrontendLog | 1 |
| `api/jobs.ts`（补充） | controlJob、stopCloudJob、readRecentJobLogs、listJobCheckpoints、agent claim/heartbeat/dataset/sync-output/finish/metrics/logs | 11 |
| `api/copilot.ts`（补充） | agentChat（/agent/chat） | 1 |

**对齐结果**：前端唯一调用 250（原 175），后端唯一 267，前端覆盖后端 **247/267（92.5%）**。剩余 20 个未覆盖**全部合理**：
- 12 个 `/copilot/*` 兼容别名（前端已转 `/agent`，有意不用）
- 2 个 OAuth 302 跳转（`/auth/oauth/*/callback`，非 JSON）
- 2 个 media 文件直连（`<img src>` URL）
- 3 个后端停用 stub（github/wechat/huawei-consumer token）
- 1 个 SSE 流（`/agent/sessions/{id}/messages/stream`，前端已用 `fetch` 调用，脚本只统计 `api.*`）

### 未处理（需后端配合，按用户要求不改后端）
- 3 个 data-sources 死函数（前端无调用方、后端无路由）
- 12 个 `/copilot/*` 兼容路由保留在后端（前端已不再使用，可待后端清理）

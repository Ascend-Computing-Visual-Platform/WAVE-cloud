# 前后端 API 对齐审计报告

> **审计日期**: 2026-08-05
> **基准分支**: `dev` (`8bedcde`)
> **审计范围**: `frontend/src/api/*.ts` (32 文件) vs `backend/app/routers/*.py` (31 路由模块)
> **方法**: 全量提取前端 HTTP 调用 + 全量提取后端 FastAPI 路由 → 逐条交叉比对

---

## 审计摘要

| 类别 | 数量 | 严重度 |
|---|---|---|
| **CRITICAL** — 前端调用的后端路由不存在或已废弃 | 3 | 高 |
| **WARNING** — 尾斜杠 307 重定向 / Schema 不一致 | 5 | 中 |
| **INFO** — 后端有路由但前端未调用 | 7 | 低 |
| **已对齐** | ~195 | — |

后端共暴露 **211 条 FastAPI 路由**（每条同时挂载在 `/api` 和 `/api/v1` 下）。
前端共发起 **~190 个 HTTP 调用**（含 `api/*.ts` + 2 个内联调用 + 1 个 SSE 流）。

---

## 1. CRITICAL — 前端调用与后端不对齐

### 1.1 `POST /agent/chat` → 后端返回 410 Gone

| | |
|---|---|
| **前端** | `agentChat()` in `frontend/src/api/copilot.ts:281` → `POST /agent/chat` |
| **后端** | `legacy_chat()` in `backend/app/routers/copilot.py:206` → 返回 `410 Gone` |
| **影响** | 任何调用 `agentChat()` 的代码将收到 410 错误 |
| **现状** | **死代码** — `agentChat` 未被任何页面/组件导入，当前不影响用户体验 |
| **建议** | 删除 `agentChat()` 函数，或改为调用 `POST /agent/sessions/{id}/messages` |

### 1.2 工作区数据源 — 后端完全缺失

| | |
|---|---|
| **前端** | `listWorkspaceDataSources()` → `GET /workspaces/${slug}/data-sources`<br>`syncWorkspaceDataSource()` → `POST /workspaces/${slug}/data-sources/${id}/sync`<br>`deleteWorkspaceDataSource()` → `DELETE /workspaces/${slug}/data-sources/${id}` |
| **调用方** | `frontend/src/pages/WorkspaceSettings/WorkspaceDatasourcesTab.tsx:43,62,74` |
| **后端** | **无匹配路由** — `workspaces.py` / `trash.py` 中均无 `data-sources` 路由 |
| **影响** | `listWorkspaceDataSources` 容忍 404 → 返回 `[]`（静默失败）；`syncWorkspaceDataSource` 和 `deleteWorkspaceDataSource` 将向用户报 404 错误 |
| **建议** | 后端补充 `/workspaces/{slug}/data-sources` CRUD 路由，或前端删除此 Tab |

### 1.3 Executor API — 后端路由未挂载

| | |
|---|---|
| **前端** | `executor.ts` 中 7 个函数：`registerExecutor`, `executorHeartbeat`, `executorPoll`, `executorResult`, `listDevices`, `getGpuInfo`, `executorHealth` |
| **调用路径** | `POST /register`、`POST /heartbeat`、`POST /poll`、`POST /result`、`GET /devices`、`GET /gpu-info`、`GET /health` |
| **后端** | `backend/app/routers/executor_api.py` 定义了全部 7 条路由，但 `main.py` 的 `_register_routes()` **从未 include 此 router** |
| **影响** | 7 个函数全部 404 |
| **现状** | **死代码** — `executor.ts` 未被任何页面/组件导入（executor 交互走 Socket.IO） |
| **建议** | 删除 `frontend/src/api/executor.ts`；或后端在 `main.py` 中挂载 executor router（若需要 REST API 作为 Socket.IO 的补充） |

---

## 2. WARNING — 功能可用但存在隐患

### 2.1 尾斜杠 307 重定向

FastAPI 默认 `redirect_slashes=True`：前端请求无尾斜杠 → 后端路由有尾斜杠时，会先返回 **307 Redirect** 再由 axios 跟随。功能可用，但每次多一次往返。

| 前端调用 | 后端路由 | 备注 |
|---|---|---|
| `GET /workspaces/${slug}/teams` | `GET /workspaces/{slug}/teams/` | `teams.ts:5` ↔ `teams.py:46` |
| `POST /workspaces/${slug}/teams` | `POST /workspaces/{slug}/teams/` | `teams.ts:9` ↔ `teams.py:64` |
| `GET /workspaces/${slug}/roles` | `GET /workspaces/{slug}/roles/` | `roles.ts:12` ↔ `custom_roles.py:24` |
| `POST /workspaces/${slug}/roles` | `POST /workspaces/{slug}/roles/` | `roles.ts:21` ↔ `custom_roles.py:51` |

**建议**: 前端补尾斜杠，或后端改用 `@router.get("")` 模式（与 `workspaces.py` 的 `list_workspaces` 一致）。

### 2.2 `inviteWorkspaceMembers` 默认角色不一致

| | |
|---|---|
| **前端** | `inviteWorkspaceMembers()` → body `{ emails, username, role }`，默认 `role = "admin"` |
| **后端** | `MemberAdd` schema → `role: str = "member"` |
| **影响** | 前端始终显式传 role，当前无实际 bug；但若未来某调用方省略 role，前后端行为将不一致 |
| **建议** | 统一默认值（建议都用 `"member"`，与最小权限原则一致） |

### 2.3 `deleteObsStorageConfiguration` 未使用 `unwrapApi`

| | |
|---|---|
| **前端** | `storage.ts` 中 `deleteObsStorageConfiguration()` 直接 `return api.delete(...)` 而非 `unwrapApi(api.delete(...))` |
| **影响** | 错误响应不会触发 `unwrapApi` 的标准异常处理，错误传播行为与其他 api 函数不一致 |
| **建议** | 包裹 `unwrapApi` |

### 2.4 `POST /jobs/{job_id}/logs` 与 `GET /jobs/{job_id}/logs` 路径碰撞

| | |
|---|---|
| **前端** | `agentIngestLogs()` → `POST /jobs/${jobId}/logs`；`readRecentJobLogs()` → `GET /jobs/${jobId}/logs` |
| **后端** | `ingest_logs()` → `POST /jobs/{job_id}/logs` [job-agent]；`read_recent_logs()` → `GET /jobs/{job_id}/logs` [auth] |
| **影响** | 同路径不同 HTTP 方法，FastAPI 正确区分。但 POST 版本需要 `JOB_AGENT_SECRET` 认证（`verify_job_agent`），前端通过浏览器 JWT 调用会 403 |
| **现状** | `agentIngestLogs` 等函数仅由训练 Agent 调用，浏览器不会触发 |
| **建议** | 将 agent 专用端点从 `api/` 文件移至 agent SDK 或添加注释标明非 UI 调用 |

### 2.5 `POST /deploy/inference` 路径过载

| | |
|---|---|
| **前端** | `runInference()` 发送 multipart file + `model_id` query → `POST /deploy/inference`<br>`runDatasetImageInference()` 发送空 body + `image_id` query → `POST /deploy/inference` |
| **后端** | `run_inference()` → `POST /deploy/inference` [file: optional, query: model_id, image_id, confidence_threshold] |
| **影响** | 后端通过 query 参数区分调用模式，逻辑正确。但前端两个函数的调用约定不同（一个有 file 一个没有），需确保后端 `UploadFile` 参数允许 `None` |
| **建议** | 确认后端 `file: UploadFile | None = None`（已确认 ✓） |

---

## 3. INFO — 后端有路由但前端未调用

这些路由后端已实现但前端没有对应调用，通常是因为功能尚未接入 UI 或通过其他流程覆盖。不构成对齐问题，仅供产品规划参考。

### 3.1 账号删除请求流程（GDPR）— 已补齐 ✓

| 后端路由 | 前端封装 | 说明 |
|---|---|---|
| `POST /auth/me/deletion-requests` | `createAccountDeletionRequest(reason)` | 创建账号删除请求 |
| `GET /auth/me/deletion-requests/latest` | `getLatestAccountDeletionRequest()` | 获取最新删除请求 |
| `POST /auth/me/deletion-requests/{request_id}/cancel` | `cancelAccountDeletionRequest(requestId)` | 取消删除请求 |
| `DELETE /auth/me` | `deleteMe()` | 直接删除账号（已有） |

**说明**: 后端实现了两步删除流程（先申请 → 审核期 → 确认删除），前端已补充完整封装。
新增类型 `AccountDeletionRequestItem`，位于 `frontend/src/api/auth.ts`。

### 3.2 OAuth Token 交换端点

| 后端路由 | 说明 |
|---|---|
| `POST /auth/github/token` | GitHub OAuth code → token |
| `POST /auth/wechat/token` | 微信 OAuth code → token |
| `POST /auth/huawei-consumer/token` | 华为消费者 OAuth code → token |
| `GET /auth/oauth/{provider}/callback` | OAuth 回调重定向端点 |

**说明**: 前端使用统一的 `POST /auth/oauth/grant` 流程而非各 provider 的 `/token` 端点。`/callback` 是浏览器重定向端点，不需要前端 API 封装。

### 3.3 MCP Runtime（非 REST）

| 后端挂载 | 说明 |
|---|---|
| `/api/v1/mcp` | Vela MCP JSON-RPC over HTTP/SSE ASGI 应用 |

**说明**: 不是 FastAPI 路由，是 MCP 协议端点，前端通过 MCP 客户端库调用。

### 3.4 `GET /health`

后端根级健康检查端点，前端通过 `/agent/status` 间接检查服务可用性，未直接调用 `/health`。

---

## 4. 内联 HTTP 调用（绕过 `api/` 模块）

### 4.1 `POST /workspaces/join/${token}` — 已确认后端存在 ✓

| | |
|---|---|
| **位置** | `frontend/src/pages/WorkspaceSettings/JoinWorkspacePage.tsx:17` |
| **调用** | `unwrapApi(api.post(...))` → `POST /workspaces/join/${token}` |
| **后端** | `join_workspace()` → `POST /workspaces/join/{token}` ✓ |

### 4.2 `GET /api/media/dataset-image?tk=...` — 已确认后端存在 ✓

| | |
|---|---|
| **位置** | `frontend/src/pages/Projects/test/ProjectTestPage.tsx:264` |
| **调用** | `fetch(resolveMediaUrl(image.previewUrl))` |
| **后端** | `dataset_image()` → `GET /media/dataset-image` [tk token auth] ✓ |

### 4.3 SSE 流 — `POST /agent/sessions/${id}/messages/stream` — 已确认 ✓

| | |
|---|---|
| **位置** | `frontend/src/api/copilot.ts` `streamCopilotMessage()` |
| **调用** | 原生 `fetch`（非 axios），SSE 流式响应 |
| **后端** | `post_message_stream()` → `POST /agent/sessions/{id}/messages/stream` [SSE StreamingResponse] ✓ |

### 4.4 Socket.IO — `/socket.io` — 已确认后端挂载 ✓

| | |
|---|---|
| **位置** | `frontend/src/socket/socketClient.ts` |
| **事件** | `job:log`, `job:metrics`, `project:version_changed` |
| **后端** | `backend/app/realtime.py` + `main.py` socketio.AsyncServer(path="/socket.io") ✓ |

---

## 5. 前后端命名不一致（功能正确）

### 5.1 `workspaceId` 参数实际传 `slug`

`workspaces.ts` 中多个函数形参名为 `workspaceId`（如 `fetchWorkspaceMembers(workspaceId)`, `getWorkspaceUsage(workspaceId)` 等），但所有调用方实际传入的值均为工作区 **slug**，后端 `get_workspace_by_slug()` 按 slug 查询。

**现状**: 功能正确，但形参命名误导开发者。
**建议**: 将形参 `workspaceId` 重命名为 `workspaceSlug`。

---

## 6. 审计结论

| 维度 | 状态 |
|---|---|
| 核心业务流程（项目/版本/数据集/模型/训练/部署） | ✅ 完全对齐 |
| Agent/Copilot 会话流程 | ✅ 对齐（`/agent/chat` 410 为死代码） |
| 工作区/团队/角色/权限 | ✅ 对齐（尾斜杠 307 重定向可优化） |
| 市场/社区 | ✅ 完全对齐 |
| 计算资源/训练工作室 | ✅ 完全对齐 |
| 工作区数据源 | ❌ 后端缺失 3 条路由 |
| Executor REST API | ❌ 后端未挂载 router（但双方均为死代码） |
| 登录/认证/OAuth | ✅ 对齐（前端用统一 grant 流程） |

**需要立即处理的问题**: 1.2（工作区数据源后端缺失）
**建议清理的问题**: 1.1（`agentChat` 死代码）、1.3（executor.ts 死代码）、2.1-2.3（尾斜杠/schema 统一）
**无需处理**: 第 3、4、5 节所列项

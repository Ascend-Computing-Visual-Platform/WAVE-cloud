# 前端架构（React + Vite）

## Scope

- **覆盖**：路由、页面与 API 模块映射、Axios 客户端、Mock 模式、布局与鉴权组件。
- **不覆盖**：后端 API 契约细节（见 [backend.md](backend.md)）、Vite 官方模板通用说明。

## Key paths

| 路径 | 用途 |
|------|------|
| `frontend/src/App.tsx` | 路由定义 |
| `frontend/src/main.tsx` | React 入口 |
| `frontend/src/api/client.ts` | Axios 实例、JWT、401 跳转 |
| `frontend/src/api/*.ts` | 按领域封装的 API 函数 |
| `frontend/src/pages/` | 页面组件 |
| `frontend/src/components/AppLayout.tsx` | 侧栏布局 |
| `frontend/src/components/PrivateRoute.tsx` | 登录守卫 |
| `frontend/src/mocks/mockApi.ts` | Mock 数据实现 |
| `frontend/vite.config.ts` | 代理、`envDir` 指向仓库根 |

## When to read

- 新增页面、改导航、改 API 调用或 Mock 行为时。

---

## 技术栈

React 19、TypeScript、Vite 6、Tailwind CSS 4、React Router 7、Axios、@xyflow/react（图编辑）、Vitest + jsdom。

环境变量从**仓库根**加载（`vite.config.ts` 中 `envDir: ..`），仅 `VITE_*` 注入客户端。

## 路由表（`App.tsx`）

| 路径 | 组件 | 鉴权 | 说明 |
|------|------|------|------|
| `/login` | `LoginPage` | 否 | 登录 |
| `/auth/callback` | `AuthCallbackPage` | 否 | 华为 OIDC 回调 |
| `/` | `AppLayout` + `PrivateRoute` | 是 | 默认重定向到 `/datasets` |
| `/datasets` | `DatasetsPage` | 是 | 数据集列表 |
| `/datasets/:datasetId/annotate` | `AnnotatePage`（lazy） | 是 | 标注 |
| `/editor` | `GraphEditorPage`（lazy） | 是 | 工作流/DSL 图编辑 |
| `/models` | `ModelsPage`（lazy） | 是 | 模型文件 |
| `/train/repos` | `TrainReposPage`（lazy） | 是 | 训练仓库绑定 |
| `/train/monitor` | `MonitorPage`（lazy） | 是 | 训练监控；`?job=` 选任务、Socket 过滤 |
| `/jobs` | `JobsPage`（lazy） | 是 | 任务 CRUD、本地运行、迁移、跳转监控 |
| `/copilot` | `CopilotPage`（lazy） | 是 | AI 助手：对话、流水线配置、敏感操作审批 |
| `*` | 重定向到 `/datasets` | — | — |

重页面使用 `React.lazy` + `Suspense`，fallback 为「加载中…」。

## API 客户端（`api/client.ts`）

```typescript
// 要点（非完整代码）
baseURL: import.meta.env.VITE_API_BASE ?? "/api"
// 请求头：localStorage access_token → Authorization: Bearer
// 401：清除 token 并跳转 /login
unwrapApi(): 检查 envelope.ok，否则 throw Error
isMockEnabled(): VITE_USE_MOCK === "true"
```

## API 模块与页面

| 文件 | 职责 | 典型页面 |
|------|------|----------|
| `api/auth.ts` | 登录、注册、华为 authorize/token/demo | `Login`, `AuthCallback` |
| `api/datasets.ts` | 数据集、图片、任务、标注、导出 | `Datasets`, `Annotate` |
| `api/models.ts` | 模型列表、上传、预签名 | `Models` |
| `api/train.ts` | CodeArts 仓库 | `TrainRepos` |
| `api/jobs.ts` | 列表、详情、创建、patch、start、migrate | `Jobs`, `Monitor` |
| `api/copilot.ts` | 会话、消息、审批、SSE 流 | `Copilot` |
| `api/editor.ts` | DSL 翻译 | `GraphEditor` |
| `api/workflow.ts` | 工作流校验 | `GraphEditor` |

各模块在 `VITE_USE_MOCK=true` 时应分支到 `mocks/mockApi.ts`（与 `isMockEnabled()` 配合）。

## Mock 模式

| 变量 | 作用 |
|------|------|
| `VITE_USE_MOCK=true` | 使用 `mockApi.ts`，不请求真实后端 |
| `VITE_USE_MOCK=false` | 默认；经 Vite 代理访问 `/api` |

`.env.development` 默认 `VITE_USE_MOCK=false`。仅看 UI 时在 `.env.local` 设为 `true`。

## 开发代理

`vite.config.ts`：

- `/api` → `VITE_DEV_PROXY_TARGET`（默认 `http://127.0.0.1:5000`）
- `/socket.io` → 同上（WebSocket）；后端由 `app.main:asgi_app` 提供 Socket.IO 服务

Docker Compose 中 `web` 服务设置 `VITE_DEV_PROXY_TARGET=http://api:5000`。

### Socket.IO 客户端（`socket/socketClient.ts`）

- **连接地址**：`VITE_SOCKET_URL`（可选）；未设则用当前页面 origin，经 Vite 代理到后端
- **鉴权**：`auth: (cb) => cb({ token: localStorage access_token })`；无效 token 时连接被拒绝
- **自动重连**：无限次，延迟 500ms–20s，随机因子 0.5
- **服务端事件**：
  - `job:log`：日志行 → `connectionStore.logLines`（最多 500 条）
  - `job:metrics`：`{ epoch, loss, lr }` → `connectionStore.metrics`（最多 2000 个点）
- **客户端事件**（可选）：
  - `job_subscribe` / `job_unsubscribe`：`{ job_id }`，加入/离开 `job:{id}` 房间
  - 导出函数：`subscribeJob(jobId)`、`unsubscribeJob(jobId)`
- **状态同步**：`AppLayout` 挂载时 `connectSocket()`；`ConnectionBadge` 显示 online/offline/reconnecting
- **Mock 模式**：`VITE_USE_MOCK=true` 时监控页本地定时假数据；真实联调需 `false` 且 Agent 或演示脚本上报

## 鉴权流（前端侧）

1. 登录成功后将 `access_token` 存入 `localStorage`。
2. `PrivateRoute` 检查 token，无则跳转 `/login`。
3. 华为登录：`/auth/callback` 用 code 调 `/api/auth/huawei/token`，再存 token。

## 类型定义

- `frontend/src/types/api.ts` — API 信封与 DTO
- `frontend/src/types/dsl.ts` — 图编辑器 DSL 结构

## 其它前端资源

| 路径 | 说明 |
|------|------|
| `hooks/usePresignedImage.ts` | 预签名图片 URL（自动取消、loading 状态） |
| `stores/connectionStore.ts` | Zustand 全局状态：Socket 连接、日志、指标 |
| `socket/socketClient.ts` | Socket.IO 客户端（自动重连） |
| `components/ConnectionBadge.tsx` | 连接状态展示（online/offline/reconnecting） |

### Zustand Store（`stores/connectionStore.ts`）

```typescript
interface ConnectionState {
  socketState: "online" | "offline" | "reconnecting";
  lastError?: string;
  logLines: string[];      // 最多保留 500 条
  metrics: MetricPoint[];  // 最多保留 2000 个点 { t, loss, lr }
}
```

- Socket.IO 客户端通过 `job:log` 和 `job:metrics` 事件推送到 store。
- `ConnectionBadge` 组件从 store 读取状态并展示。

### usePresignedImage Hook

```typescript
function usePresignedImage(datasetId: string, imageId: string): {
  url: string | null;
  error: string | null;
  loading: boolean;
}
```

- 自动在 `datasetId`/`imageId` 变化时调用 `presignDatasetImage`。
- 内置取消逻辑（`cancelled` flag）防止组件卸载后更新状态。

## 路径别名

`vite.config.ts` 配置了 `@` → `src/` 的路径别名：

```typescript
import { Button } from "@/components/Button";
import { api } from "@/api/client";
```

## 测试与构建

```bash
cd frontend
npm ci
npm run test    # Vitest，tests/**/*.test.{ts,tsx}
npm run build   # 输出 frontend/dist/
```

## 相关文档

- [copilot.md](copilot.md) — `/copilot` 页面、SSE、审批 UI
- [backend.md](backend.md) — REST 端点表
- [configuration.md](configuration.md) — `VITE_*` 变量
- [development-and-ci.md](development-and-ci.md) — 本地启动

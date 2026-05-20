# 前端架构（Roboflow 风格 UI）

## 技术栈

<<<<<<< Updated upstream
- Vite + React 19 + TypeScript
- Tailwind CSS v4（`@theme` + `tokens.css`）
- React Router 7
- `@headlessui/react`（侧栏下拉、活动、账户菜单）
- `@xyflow/react`（工作流画布）
- Zustand（workflow / chat 状态）
- Sonner（Toast）
=======
React 19、TypeScript、Vite 8、Tailwind CSS 4、React Router 7、Axios、@xyflow/react、Zustand（`chatStore` / `workflowStore`）、react-markdown、react-resizable-panels、sonner、Vitest + jsdom。
>>>>>>> Stashed changes

## 设计系统

<<<<<<< Updated upstream
- 令牌：[`frontend/src/styles/tokens.css`](../frontend/src/styles/tokens.css) — 品牌色 `#6706ce`、`--color-purboflow-*`、导航深色背景
- 组件：[`frontend/src/components/ui/`](../frontend/src/components/ui/) — `Btn`、`Chip`、`Card`、`PageHeader`、`PageContainer`
- Roboflow 风格按钮：全局 `.btn2`（见 [`index.css`](../frontend/src/index.css)）
- 图标：Font Awesome 6（`@fortawesome/fontawesome-free`）
- 字体：Inter（`@fontsource/inter`）

## 应用壳层

[`AppLayout`](../frontend/src/components/AppLayout.tsx) + [`RoboflowNav`](../frontend/src/components/shell/RoboflowNav.tsx) 及子组件：

| 组件 | 职责 |
=======
## 设计系统（Roboflow 风格）

- Token：`frontend/src/styles/tokens.css`（主色 `#6066f0`、浅侧栏 `#f9fafb`、白底主区）
- 字体：Inter（`@fontsource/inter`）
- 共享组件：`components/ui/Skeleton.tsx`、`ErrorBoundary`、`ResizablePanels`、`SidebarNav`、`WorkspaceSwitcher`
- Toast：`sonner`（在 `AppLayout` 挂载）

## 路由表（`App.tsx`）

| 路径 | 组件 | 说明 |
|------|------|------|
| `/login` | `LoginPage` | 登录 |
| `/auth/callback` | `AuthCallbackPage` | OAuth 回调 |
| `/` | `AppLayout` | 默认重定向 `/workspaces` |
| `/workspaces` | `WorkspacesPage` | Dashboard / 工作区列表 |
| `/workspaces/:slug/projects` | `ProjectsHomePage` | 项目卡片 + 创建向导 |
| `/workspaces/:slug/settings/*` | `WorkspaceSettingsPage` | 成员 / 团队 / 角色 |
| `/universe` | `UniversePage` | 社区目录（Mock） |
| `/universe/:id` | `UniverseDetailPage` | 概览 / 数据 / 模型 / 分析 |
| `/datasets` | `DatasetsPage` | 数据集 |
| `/datasets/:datasetId/annotate` | `AnnotatePage` | 标注（队列 + 多工具） |
| `/train` | `TrainPage` | 训练配置与版本历史 |
| `/train/monitor` | `MonitorPage` | 实时监控 |
| `/deploy` | `DeployPage` | 推理测试台与部署片段 |
| `/workflows` | `WorkflowsPage` | Chat + Canvas（`?workflowUrl=`） |
| `/editor` | `GraphEditorPage` | Comfy DSL 图（保留） |
| `/jobs` | `JobsPage` | 任务 |
| `/copilot` | `CopilotPage` | LangGraph Copilot |
| `*` | → `/workspaces` | — |

重页面使用 `React.lazy` + `Suspense`。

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
| `api/workspaces.ts` | 工作区 CRUD、成员 | `Workspaces`, `WorkspaceSwitcher` |
| `api/projects.ts` | 项目、文件夹 | `Projects` |
| `api/workflowChat.ts` | `POST /chat`、workflow 存取 | `Workflows` |
| `api/deploy.ts` | 部署 Key、推理 | `Deploy` |

各模块在 `VITE_USE_MOCK=true` 时应分支到 `mocks/mockApi.ts`（与 `isMockEnabled()` 配合）。

## Mock 模式

| 变量 | 作用 |
>>>>>>> Stashed changes
|------|------|
| `NavLogo` | 品牌与返回 `/home` |
| `WorkspaceSwitcher` | 当前工作区切换 |
| `NavLinkItem` / `NavDropdown` | 主导航与 Models/Deployments/Settings 子菜单 |
| `ActivityPanel` | 最近任务（`GET /api/jobs`） |
| `AccountMenu` | 账户、Copilot、数据集、退出 |
| `CreditsBar` | 额度 UI 占位 |
| `MobileNavDrawer` | 小屏抽屉菜单 |

- 桌面：左侧 220px 深色导航
- 移动：顶栏 + 抽屉
- 顶栏（连接状态、用户）：非 `/home`、`/workflows` 页面显示
- **全屏变体**：`/home`、`/workflows` 无顶栏、main 零 padding

## Agent 首页（`/home`）

- 页面：[`frontend/src/pages/Home/`](../frontend/src/pages/Home/)
- 视觉：紫蓝渐变背景、Agent 输入框、示例卡片
- **Copilot 串联**：发送 → `createCopilotSession` + SSE → 跳转 `/copilot?session={id}`
- 共享逻辑：[`useCopilotSend`](../frontend/src/hooks/useCopilotSend.ts)
- 示例资源：`frontend/public/examples/*.svg`

## Workflows（Solutions 布局）

```text
[IconRail 60px] | [ChatPanel 可折叠] | [MainColumn]
                                      ├─ ArtifactBar (Preview | Editor | Deploy)
                                      ├─ Preview: 紫渐变上传测试区
                                      └─ Editor: React Flow（Inputs / Outputs / EmptyPrompt / 业务块）
```

- 页面：[`frontend/src/pages/Workflows/`](../frontend/src/pages/Workflows/)
- API：`POST /api/workflows/chat`，`GET|POST /api/workflows/{url_slug}`
- 适配：[`workflowAdapter.ts`](../frontend/src/lib/workflowAdapter.ts)

## 路由（节选）

<<<<<<< Updated upstream
| 路径 | 页面 |
=======
## 鉴权流（前端侧）

1. 登录成功后将 `access_token` 存入 `localStorage`。
2. `PrivateRoute` 检查 token，无则跳转 `/login`。
3. 华为登录：`/auth/callback` 用 code 调 `/api/auth/huawei/token`，再存 token。

## 类型定义

- `frontend/src/types/api.ts` — API 信封与 DTO
- `frontend/src/types/dsl.ts` — 图编辑器 DSL 结构
- `frontend/src/types/workflow.ts` — Roboflow `WorkflowDefinition`、Chat 消息
- `frontend/src/types/workspace.ts` — 工作区 / 项目 DTO
- `frontend/src/stores/chatStore.ts`、`workflowStore.ts` — Workflows 双面板状态
- `frontend/src/lib/workflowAdapter.ts` — WorkflowDefinition ↔ React Flow
- `frontend/src/mocks/universe.ts` — Universe 列表 Mock

## 其它前端资源

| 路径 | 说明 |
>>>>>>> Stashed changes
|------|------|
| `/` | 重定向至 `/home` |
| `/home` | Agent 首页（默认登录落地） |
| `/workspaces` | 工作区管理（Settings 子菜单进入） |
| `/projects` | 项目网格 |
| `/workflows` | 工作流 Solutions |
| `/copilot` | LangGraph Copilot（支持 `?session=` 深链） |
| `/train` | 训练配置 |
| `/deploy` | 部署 Playground |
| `/universe` | 公开资源浏览 |
| `/datasets` | 数据集与标注入口 |

## 开发

```bash
cd frontend
npm install
npm run dev
```

可选 Mock：`VITE_USE_MOCK=true`（工作区/项目/工作流聊天）。

Copilot 联调需服务端 `COPILOT_ENABLED=true` 与 `OPENAI_API_KEY`（见 [copilot.md](copilot.md)）。

## 与学期排期

- Roboflow UI + Workflows 壳层在 **W1 提前交付**（见 [daily-schedule.md](daily-schedule.md)），不替代 **α（6/14）** 的标注联调签字。
- **α 演示路径**：登录 → `/datasets` 创建 → `/datasets/:id/annotate` 框选保存（与 `/home` Agent 入口并行，演示可二选一）。

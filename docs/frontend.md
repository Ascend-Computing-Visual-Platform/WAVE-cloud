# 前端架构

本文维护前端技术栈、应用壳层、当前路由和数据访问边界。路由的最终事实源是 `frontend/src/App.tsx`；页面文件存在但未注册路由时，不算用户可达能力。

## 技术栈

- React 19 + TypeScript + Vite
- React Router 7
- Tailwind CSS 4 + Material Design 3 token
- shadcn/ui / Radix UI
- `@xyflow/react` 工作流画布
- Zustand、Axios、i18next
- Vitest + jsdom

## 关键入口

| 路径 | 用途 |
|---|---|
| `frontend/src/App.tsx` | 路由注册与懒加载 |
| `frontend/src/components/AppLayout.tsx` | 登录后应用壳层和 Outlet |
| `frontend/src/components/shell/` | 桌面/移动导航与工作区切换 |
| `frontend/src/pages/` | 页面模块；存在不代表已挂载 |
| `frontend/src/api/` | REST / SSE 客户端 |
| `frontend/src/stores/` | 跨页面状态 |
| `frontend/src/styles/tokens.css` | 设计 token |

## 当前路由

### 公共入口

| 路径 | 页面/行为 |
|---|---|
| `/login` | `LoginPage` |
| `/auth/callback` | OAuth 回调 |
| `/` | 登录后重定向 `/home` |
| 未匹配路径 | 重定向 `/home` |

### 登录后全局页面

| 路径 | 页面 | 边界 |
|---|---|---|
| `/home` | `HomePage` | 首页 |
| `/workspaces` | 重定向 `/home` | 没有独立工作区列表页 |
| `/projects` | `ProjectsHomePage` | 项目列表 |
| `/projects/create` | `CreateProjectPage` | 创建项目 |
| `/workflows` | `WorkflowsListPage` | 工作流列表 |
| `/workflows/:urlSlug` | `WorkflowEditorPage` | 编辑、验证和运行；部分 handler 仍模拟 |
| `/deploy` | `DeployPage` | 部署控制面；能力边界见项目进度 |
| `/universe` | `UniversePage` | 数据集目录 |
| `/universe/:id` | `UniverseDetailPage` | 数据集详情 |
| `/models` | `ModelsPage` | 模型库与 ONNX 服务生命周期 |
| `/marketplace` | `MarketplacePage` | Marketplace / 社区 MVP |
| `/copilot` | `CopilotPage` | 已挂载的 AI 助手 |
| `/join/:token` | `JoinWorkspacePage` | 工作区邀请 |

PR #83 已删除 Vision Events，当前没有 `/vision-events` 路由。`Agent.tsx` 即使仍在源码中也未被 `App.tsx` 挂载，不能列为产品入口。

### 项目页面

`/projects/:projectSlug` 使用 `ProjectLayout`，默认重定向 `upload`：

| 子路径 | 页面 |
|---|---|
| `upload` | `ProjectUploadPage` |
| `annotate` | `ProjectAnnotatePage` |
| `dataset` | `ProjectDatasetPage` |
| `versions` | `ProjectVersionsPage` |
| `train` | `ProjectTrainPage` / TrainStudio |
| `analytics` | `ProjectAnalyticsPage` |

当前没有项目级 `classes`、`models` 或 `nas` 路由。若侧栏、旧截图或页面文件仍引用它们，应删除入口或补齐路由和后端能力后再写入文档。

### 工作区设置

| 路径 | 页面 |
|---|---|
| `/workspace-settings/account` | `AccountLoginTab`；在设置 layout 之外单独挂载 |
| `/workspace-settings/members` | 成员 |
| `/workspace-settings/teams` | 团队 |
| `/workspace-settings/teams/:teamSlug` | 团队详情 |
| `/workspace-settings/roles` | 自定义角色 |
| `/workspace-settings/trash` | 回收站 |
| `/workspace-settings/plan` | 套餐与账单 |
| `/workspace-settings/usage` | 使用量 |
| `/workspace-settings/audit-logs` | 审计日志 |
| `/workspace-settings/api` | API Keys |
| `/workspace-settings/datasources` | 数据源 |

`/workspace-settings` 默认重定向到 `members`。路由和组件已挂载并不代表后端、权限、空状态和真实账单均已完成；应逐页验收。

## 数据访问约定

- 页面通过 `frontend/src/api/` 调用后端，不直接访问云 Provider 或数据库。
- 新调用优先使用 `/api/v1/*`；`/api/*` 是兼容路径。
- Bearer JWT 由统一客户端处理；workspace/project 作用域在请求参数和后端权限中同时校验。
- 上传、流式日志和 Socket.IO 各有不同超时/重连语义，不应塞进同一个通用请求函数。
- 模拟价格、模拟 handler、payload preview 和真实 Provider 响应必须在 UI 中明确区分。

## 训练、工作流与部署边界

| 页面 | 可以说明 | 不能仅凭页面说明 |
|---|---|---|
| TrainStudio | 能创建 TaskSpec/TrainingJob 并选择本地或云目标 | 所有 Provider 均已真实训练 |
| Workflows | 能保存、验证、运行和单步调试 | 所有 block 均为真实 handler |
| Models | ONNX CPU 服务可真实推理 | 已有多实例/GPU/Ascend serving |
| Deploy | 有部署控制面与部分真实服务 | 通用部署/端侧发布已闭环 |
| Copilot | 会话、审批和工具入口存在 | LLM、云训练和 Executor 在所有环境均可用 |

具体状态只在 [project-progress.md](project-progress.md) 维护。

## UI 与响应式

组件、色彩、密度和交互规范见 [ui.md](ui.md)；移动导航、断点和触控约定见 [MOBILE_GUIDE.md](MOBILE_GUIDE.md)。PR #92 统一了主要页面的 surface/card 语言，新增页面应复用 token 和共享组件，不复制页面级硬编码样式。

## 路由维护检查

修改页面时至少检查：

1. `App.tsx` 是否真正注册并位于正确的 `PrivateRoute` / layout 下。
2. 导航项与路由是否双向一致，未挂载页面是否仍被文档或截图宣传。
3. 直接访问、刷新、懒加载失败、权限不足和未匹配路由是否有确定行为。
4. 项目/workspace 参数是否通过统一上下文和 API 权限校验。
5. 更新本文件和 [project-progress.md](project-progress.md)，删除已经失效的旧路由结论。

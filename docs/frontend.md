# 前端架构

## 文档范围

本文维护前端技术栈、应用壳层、当前路由、页面模块和数据访问边界。视觉细节见 [ui.md](ui.md)，移动端规范见 [MOBILE_GUIDE.md](MOBILE_GUIDE.md)，项目级完成状态见 [project-progress.md](project-progress.md)。

## 技术栈

- React 19 + TypeScript + Vite
- React Router 7
- Tailwind CSS 4 + Material Design 3 token
- shadcn/ui / Radix UI
- `@xyflow/react` 工作流画布
- Zustand 局部状态
- Axios REST 客户端
- i18next + react-i18next
- Vitest + jsdom

## 关键入口

| 路径 | 用途 |
|---|---|
| `frontend/src/App.tsx` | 路由注册和懒加载入口 |
| `frontend/src/components/AppLayout.tsx` | 应用壳层、导航和 Outlet |
| `frontend/src/components/shell/` | 桌面 Navigation Rail、移动抽屉、账户和工作区切换 |
| `frontend/src/pages/` | 页面模块 |
| `frontend/src/api/` | REST/SSE 客户端 |
| `frontend/src/stores/` | 跨页面状态 |
| `frontend/src/i18n/` | 中文文案和命名空间 |
| `frontend/src/styles/tokens.css` | 设计 token |
| `frontend/src/index.css` | 全局样式 |

## 应用壳层

`AppLayout` 负责：

- 渲染 `ShellNav` 和当前页面 `Outlet`。
- 在项目页、工作区设置等双侧栏页面自动收起主导航。
- 挂载全局错误处理、主题 Toast 和路由过渡。
- 建立需要的 Socket.IO 客户端连接。

移动端由 `MobileNavDrawer` 承载导航，不再使用旧的 `MobileDrawer`、`MobileHeader` 或 `ResponsiveNav`。具体交互见 [MOBILE_GUIDE.md](MOBILE_GUIDE.md)。

## 当前路由

以下表格直接对应 `frontend/src/App.tsx`。

### 公共与全局页面

| 路径 | 页面 | 说明 |
|---|---|---|
| `/` | 重定向 | 跳转 `/home` |
| `/login` | `LoginPage` | 本地与 OAuth 登录 |
| `/auth/callback` | `AuthCallbackPage` | OAuth 统一回调 |
| `/home` | `HomePage` | 首页与 Copilot 入口 |
| `/projects` | `ProjectsHomePage` | 项目列表 |
| `/projects/create` | `CreateProjectPage` | 创建项目 |
| `/workflows` | `WorkflowsListPage` | 工作流列表 |
| `/workflows/:urlSlug` | `WorkflowEditorPage` | 工作流编辑、运行面板和 JSON 检查 |
| `/models` | `ModelsPage` | 全局模型库、ONNX 发布和在线服务生命周期 |
| `/marketplace` | `MarketplacePage` | 资源市场与社区 |
| `/deploy` | `DeployPage` | 部署控制面 |
| `/vision-events` | `VisionEventsPage` | 视觉事件列表 |
| `/vision-events/:useCaseId` | `VisionEventsPage` | 视觉事件详情 |
| `/universe` | `UniversePage` | 数据集目录 |
| `/universe/:id` | `UniverseDetailPage` | 数据集详情 |
| `/copilot` | `CopilotPage` | LangGraph Copilot，会话可通过 query 参数定位 |
| `/join/:token` | `JoinWorkspacePage` | 工作区邀请 |

### 项目页面

| 路径 | 页面 | 当前状态 |
|---|---|---|
| `/projects/:projectSlug/upload` | `ProjectUploadPage` | 已挂载 |
| `/projects/:projectSlug/annotate` | `ProjectAnnotatePage` | 已挂载 |
| `/projects/:projectSlug/dataset` | `ProjectDatasetPage` | 已挂载 |
| `/projects/:projectSlug/versions` | `ProjectVersionsPage` | 已挂载 |
| `/projects/:projectSlug/analytics` | `ProjectAnalyticsPage` | 已挂载 |
| `/projects/:projectSlug/train` | `ProjectTrainPage` | 已挂载；包装 TrainStudio 并注入项目/数据集上下文 |

项目侧栏中仍可能出现 `classes`、项目级 `models` 或 `nas` 项，但 `App.tsx` 当前没有对应路由。页面文件存在不等于用户入口可用；应补路由和浏览器测试，或移除无效入口。

### 工作区设置

`/workspace-settings` 默认跳转 `account`，当前已挂载：

- `account`
- `members`
- `teams`
- `teams/:teamSlug`
- `roles`
- `trash`
- `plan`

`usage`、`audit-logs`、`api`、`datasources` 当前使用 `WorkspaceSettingsSoonTab`，属于占位入口。

## 主要页面模块

### Projects

`frontend/src/pages/Projects/` 按上传、标注、数据集、版本、分析和训练拆分。`ProjectLayout` 与 `ProjectSidebar` 负责项目级上下文和二级导航。

注意区分：

- 项目训练页已可进入。
- `ProjectClassesPage` 和 `ProjectModelsPage` 文件存在，但项目级路由尚未注册。
- 全局 `/models` 不等于项目级 `/projects/:slug/models`。

### TrainStudio

- 项目入口：`pages/Projects/train/ProjectTrainPage.tsx`
- 主模块：`pages/TrainStudio/index.tsx`
- 状态与任务规格转换：`pages/TrainStudio/trainStudioState.ts`
- API：`api/trainStudio.ts`

TrainStudio 能保存浏览器本地命名配置、生成 TaskSpec、校验 YOLO、生成 Pipeline/dry-run、创建训练任务并操作模拟算力市场。真实执行边界见 [train-studio.md](train-studio.md)。

### Workflows

`pages/Workflows/` 包含列表、画布、节点、运行面板和块注册表。后端已有完整运行、单步调试和验证 API，但当前 step handler 多为模拟实现；前端出现“运行成功”不应解释为真实训练或部署完成。

源码跳转规则见 [workflows-block-source-index.md](workflows-block-source-index.md)。

### Copilot 与实验性 Agent

- Copilot 页面：`frontend/src/pages/Copilot/index.tsx`，路由 `/copilot` 已挂载。
- 实验性 Agent 页面：`frontend/src/pages/Agent.tsx`，当前没有在 `App.tsx` 注册路由。

两套助手不能混写。产品入口和后端边界见 [copilot.md](copilot.md) 与 [agent-executor-protocol.md](agent-executor-protocol.md)。

### Marketplace

- 页面：`frontend/src/pages/Marketplace/index.tsx`
- API：`frontend/src/api/marketplace.ts`
- 路由：`/marketplace`

覆盖资源列表、草稿、发布、收藏、社区主题和回复 MVP。

### Models 与在线服务

- `pages/Models/index.tsx` 提供模型上传、下载、删除和 ONNX 一键发布入口。
- “在线服务”页签显示服务状态、调用地址、调用次数和模型信息。
- 用户可以停止、启动、重启、轮换 API Key、删除服务，并上传图片执行真实推理测试。
- 完整 API 契约和运行边界见 [model-serving.md](model-serving.md)。

### Vision Events

路由已挂载，但用例数据主要保存在 `localStorage`。它是前端产品原型，不是完整后端持久化闭环。

## 数据访问

### REST

`frontend/src/api/client.ts`：

- `baseURL` 默认 `/api`。
- 自动附加 Bearer JWT。
- `unwrapApi()` 解析 `{ ok, data, error }` 信封。
- 402 档位错误触发全局升级引导。

开发环境由 Vite 将 `/api` 代理到 `VITE_DEV_PROXY_TARGET`。浏览器端不要写 Docker 服务名 `http://api:5000`。

### SSE 与 Socket.IO

- Copilot 消息流使用 SSE。
- 训练指标、日志和部分活动事件使用 Socket.IO。
- 未使用后端 `asgi_app` 启动时，REST 可用但 Socket 不可用。

## 状态管理与持久化

| 类型 | 位置 | 用途 |
|---|---|---|
| API 服务端状态 | React 页面/hooks + Axios | 数据集、项目、任务、市场等 |
| 工作流编辑状态 | Zustand / 页面 hooks | 画布、选择、编辑器状态 |
| TrainStudio 配置 | `localStorage` + 页面 state | 自定义训练配置和表单恢复 |
| Vision Events 原型数据 | `localStorage` | 尚未接后端 |
| 认证 | token/session helper | 登录状态和 API Header |

## 国际化

入口：`frontend/src/i18n/index.ts`。主要命名空间：

| 命名空间 | 用途 |
|---|---|
| `common` | 通用按钮和状态 |
| `nav` | 壳层导航 |
| `workspace` | 工作区设置 |
| `workflows` | 工作流列表、画布和块 |
| `agent` | Home/Copilot 消息 UI |
| `projects` | 项目、版本、数据集和分析 |
| `auth` | 登录与账户 |
| `visionEvents` | 视觉事件 |
| `deploy` | 部署 |
| `models` | 模型库 |
| `trainStudio` | 训练配置 |

新增可见文案应优先进入对应 namespace，避免页面硬编码中英文混用。

## 已知边界

- 项目级 `classes`、`models`、`nas` 路由未闭环。
- 实验性 `Agent.tsx` 未挂载。
- Vision Events 仍主要使用浏览器本地数据。
- `/deploy` 的部分云端/设备部署结果和工作流运行 UI 仍来自占位或模拟后端；`/models` 的 ONNX 在线服务使用真实本地推理。
- TrainStudio 创建 Job/ComputeSession 不等于真实训练已启动。

最新项目级状态见 [project-progress.md](project-progress.md)。

## 开发与测试

```bash
cd frontend
npm ci
npm run test
npm run build
```

完整 CI、Node 版本和代理配置见 [development-and-ci.md](development-and-ci.md) 与 [configuration.md](configuration.md)。

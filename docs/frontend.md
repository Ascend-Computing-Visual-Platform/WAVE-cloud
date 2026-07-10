# 前端架构（Roboflow 风格 UI）

## 技术栈

- Vite + React 19 + TypeScript
- Tailwind CSS v4（`@theme` + `tokens.css`）
- React Router 7
- `@xyflow/react`（工作流画布）
- Zustand（`chatStore` / `workflowStore`）
- Sonner（Toast）
- i18next + react-i18next（zh-CN 文案）
- Vitest + jsdom（单元测试）

## 国际化（i18n）

入口：[`frontend/src/i18n/index.ts`](../frontend/src/i18n/index.ts)（在 [`main.tsx`](../frontend/src/main.tsx) 侧 import）。

| 命名空间 | 文件 | 典型用途 |
|----------|------|----------|
| `common` | `locales/zh-CN/common.json` | 通用按钮、状态 |
| `nav` | `locales/zh-CN/nav.json` | 壳层导航 |
| `workspace` | `locales/zh-CN/workspace.json` | 工作区设置各 Tab |
| `workflows` | `locales/zh-CN/workflows.json` + `workflow-block-items.json`（合并至 `blocks`） | 工作流列表 / 编辑器 / 画布 / Block 词条 |
| `agent` | `locales/zh-CN/agent.json` | Copilot / Home / 消息 UI |
| `projects` | `locales/zh-CN/projects.json` | 项目、版本向导、数据集浏览 |
| `auth` | `locales/zh-CN/auth.json` | 登录与账户 |
| `visionEvents` | `locales/zh-CN/visionEvents.json` | 视觉事件引导与页面 |
| `deploy` | `locales/zh-CN/deploy.json` | 部署各 Tab |
| `models` | `locales/zh-CN/models.json` | 模型库页面 |
| `trainStudio` | `locales/zh-CN/trainStudio.json` | 训练工坊（Pipeline / 任务规格） |

用法：`useTranslation("workflows")` + `t("editor.chatTitle")`。单测：[`frontend/tests/i18n.test.ts`](../frontend/tests/i18n.test.ts)。

## 主题

- 解析：[`useResolvedTheme`](../frontend/src/hooks/useResolvedTheme.ts) — 将 `light` / `dark` / `system` 解析为 `light` | `dark`（工作流画布 `colorMode`、CodeMirror 等共用）
- Toast：[`ThemedToaster`](../frontend/src/components/ThemedToaster.tsx) — 随主题切换 Sonner 样式（在 `App.tsx` 挂载）
- 切换：[`ThemeToggle`](../frontend/src/components/shell/ThemeToggle.tsx)

## 文件命名约定

| 类型 | 约定 | 示例 |
|------|------|------|
| React 组件 | `PascalCase.tsx`，与导出名一致 | `WorkflowCanvas.tsx` |
| Hooks | `use` + `PascalCase.ts` | `useResolvedTheme.ts` |
| 非组件逻辑 | `camelCase.ts` | `workflowCanvasConnection.ts` |
| 样式 | `kebab-case.css` | `workflow-json-panel.css`、`project-template-editor.css` |
| M3 样式常量 / CVA | `m3` + 域（camelCase） | 统一入口 [`m3Classes.ts`](../frontend/src/lib/m3Classes.ts)（原 `m3ButtonClasses` 等已合并） |

> **shadcn/ui 组件说明**：`components/ui/` 目录中 shadcn/ui 生成的基础组件保持 lowercase 命名（如 `button.tsx`、`card.tsx`），项目自建的 UI 组件使用 PascalCase（如 `EmptyState.tsx`、`PageHeader.tsx`）。这是双轨制设计，无需统一。

### M3 样式常量命名

跨页 M3 样式放 [`frontend/src/lib/`](../frontend/src/lib/)，文件名 `{m3}{Domain}Classes.ts`（camelCase）。

| 导出类型 | 命名 | 示例 |
|----------|------|------|
| CVA 变体函数 | `m3` + 组件 + `Variants` | `m3ButtonVariants` |
| 预置 className 字符串 | `m3` + 组件 + 语义 + `ClassName` | `m3ButtonOutlinedClassName`、`m3SelectTriggerClassName` |
| 分组对象（多键表面/排版） | 短前缀对象 | `m3`、`m3Grid`；域模块 spread 后扩展为 `pe`、`ve` |
| React 组件 | `M3` + PascalCase | `M3Button`、`M3Select` |

域模块样式文件同样 camelCase（如 `projectM3Classes.ts`、`visionEventsUiClasses.ts`）。**禁止** kebab-case 的 `m3-*-variants.ts` 等与 lib 约定冲突的文件名。

## 设计系统

- 令牌：[`frontend/src/styles/tokens.css`](../frontend/src/styles/tokens.css) — 品牌色、导航与表面 token
- 组件：[`frontend/src/components/ui/`](../frontend/src/components/ui/) — `Button`、`Card`、`Chip`、`Skeleton`、`PageHeader`、`LineTabs`、`EmptyStateHero`、`M3Select` 等
- **M3 复用约定**：跨页样式常量统一从 [`m3Classes.ts`](../frontend/src/lib/m3Classes.ts) 导入（`m3Button`、`m3Select`、`m3DataGrid` 等命名空间）；Radix 重复组装（≥2 处）抽 [`components/ui/select/M3Select.tsx`](../frontend/src/components/ui/select/M3Select.tsx)
- Shell 样式常量：[`shellNavLinkClass.ts`](../frontend/src/components/shell/shellNavLinkClass.ts) — `shellNavLinkClass`、`shellNavItemLabelClass`、`shellNavTrailingIconClass`、`shellListItemClass`、`workspaceSwitcherItemClass`
- Shell 导航样式：[`styles/shell-nav.css`](../frontend/src/styles/shell-nav.css) — `.shell-nav`、`data-collapsed` 驱动坍缩、`.menu-container` 弹出层
- 壳层导航状态：[`shellNavStore.ts`](../frontend/src/stores/shellNavStore.ts) — 展开 200px / 坍缩 52px、用户偏好 `localStorage`、双栏路由自动坍缩
- 导航配置：[`shellNavConfig.ts`](../frontend/src/components/shell/shellNavConfig.ts) — `SHELL_NAV_SECTIONS`、`WORKSPACE_SETTINGS_NAV`、`WORKSPACE_SETTINGS_SIDEBAR_LINKS`
- 全局 CSS：[`index.css`](../frontend/src/index.css) — Tailwind、`workflow-*` 表面类、Font Awesome 修复；Shell 样式已拆至 `shell-nav.css`
- 图标：Font Awesome 6（`@fortawesome/fontawesome-free`）
- 字体：Roboto（`@fontsource/roboto`）

## 应用壳层

[`AppLayout`](../frontend/src/components/AppLayout.tsx) + [`ShellNav`](../frontend/src/components/shell/ShellNav.tsx)：

| 组件 | 职责 |
|------|------|
| `ShellNavLogo` | 品牌与返回 `/home` |
| `ShellNavCollapseToggle`（[`ShellNavRailUi`](../frontend/src/components/shell/ShellNavRailUi.tsx)） | 桌面侧栏展开/坍缩 |
| `ShellNavLinks` | 数据驱动主导航（[`shellNavConfig.ts`](../frontend/src/components/shell/shellNavConfig.ts)） |
| `ShellNavSectionLabel` | 可选分区标题（坍缩时 CSS 隐藏） |
| `WorkspaceSwitcher` | 当前工作区切换；桌面为 `DropdownMenu` + [`WorkspaceSwitcherPanel`](./../frontend/src/components/shell/WorkspaceSwitcherPanel.tsx)，小屏抽屉内为内联展开（复用同一 Panel） |
| `WorkspaceSwitcherPanel` | 工作区列表与新建入口（`ShellMenuPanelHeader` + `ShellMenuScroll`） |
| `ShellNavLinkItem` / `ShellNavMenuItem` | 主导航链接与「部署」子菜单 |
| `ActivityPanel` | 最近任务 |
| `AccountMenu` | 账户、Copilot、退出（`clearAuthSession` 统一清理 token） |
| `CreditsBar` | 额度与升级入口（展开/坍缩双布局） |
| `RowOverflowMenu` | 表格/卡片行 ⋯ 菜单（`ShellMenuPanel` compact + 冒泡阻止） |
| `MobileNavDrawer` | 小屏抽屉（`shell-mobile-drawer`）；`SheetTitle` 满足 Radix 无障碍；Logo 尺寸见 `shell-nav.css` |
| `ShellMenuPanel` | 壳层下拉大面板；小屏 `useIsMobile` 时 `side=bottom`、`collisionPadding`，宽度 `min(20rem, 100vw-2rem)`，勿再覆写 `!w-80` |
| `WorkspaceSettingsMobileSection` | 抽屉内工作区设置入口（桌面由 `ShellNavMenuItem` 弹出） |

- 桌面：左侧 **Navigation Rail**（`data-collapsed` + CSS 变量 `12.5rem` ↔ `3.25rem`）；坍缩时图标 + 右侧 Tooltip（`ShellNavTooltip`）
- 小屏：`shellNavItemIconClass` 为 `text-xs md:text-sm`；工作区/子菜单避免视口外溢出
- **自动坍缩**：`/projects/:slug/*`、`/workspace-settings/*` 出现第二列侧栏时，`AppLayout` 按路由调用 `setAutoCollapsed`（不再使用无 DOM wrapper 组件）
- **全屏变体**：`/home`、`/workflows` 编辑器、`/copilot` 等 main 零 padding

## 路由（完整列表）

| 路径 | 页面 | 说明 |
|------|------|------|
| `/` | 重定向 | 默认 `/home` |
| `/login`、`/auth/callback` | 登录 / OAuth | [`pages/auth/`](../frontend/src/pages/auth/) |
| `/home` | Agent 首页 | Copilot 串联入口 |
| `/projects` | 项目列表 | `ProjectsHomePage` |
| `/projects/create` | 创建项目 | `CreateProjectPage` |
| `/projects/:projectSlug/upload` | 上传 | `ProjectUploadPage` |
| `/projects/:projectSlug/annotate` | 标注 | `ProjectAnnotatePage` |
| `/projects/:projectSlug/dataset` | 数据集浏览 | `ProjectDatasetPage` |
| `/projects/:projectSlug/versions` | 版本管理 | `ProjectVersionsPage` |
| `/projects/:projectSlug/analytics` | 数据分析 | `ProjectAnalyticsPage` |
| `/workflows` | 工作流列表 | `WorkflowsListPage` |
| `/workflows/:urlSlug` | 工作流编辑器 | Chat + Canvas + Run |
| `/deploy` | 部署 | 推理 API Key + 分段面板 |
| `/models` | 模型库 | 我的模型 / 开源模型目录 |
| `/marketplace` | 资源市场与社区 | 资源草稿/发布/收藏、主题和回复 |
| `/vision-events` | 视觉事件 | 用例列表 / 空状态引导；数据暂存 `localStorage` |
| `/vision-events/:useCaseId` | 视觉事件详情 | 概览（接入指引）/ 搜索 |
| `/universe`、`/universe/:id` | Universe | 对接 `api/datasets` 列表与详情 |
| `/copilot` | Copilot | 支持 `?session=` |
| `/join/:token` | 加入工作区 | 邀请链接跳转 |
| `/workspace-settings` | 工作区设置 | 重定向到 `/workspace-settings/account` |
| `/workspace-settings/account` | 账户 | 登录方式 / 邮箱 / 删除账户 |
| `/workspace-settings/members` | 成员管理 | 邀请 / 角色 / 移除 |
| `/workspace-settings/teams` | 团队列表 | 创建 / 管理 |
| `/workspace-settings/teams/:teamSlug` | 团队详情 | 成员与项目权限 |
| `/workspace-settings/roles` | 自定义角色 | 编辑权限模板 |
| `/workspace-settings/trash` | 回收站 | 恢复 / 永久删除工作流与项目 |
| `/workspace-settings/plan` | 方案与账单 | Standard / Business |
| `/workspace-settings/usage`、`audit-logs`、`api`、`datasources` | 设置占位页 | 当前显示即将推出 |

> 当前项目侧栏还会链接 `classes`、`train`、`models`、`nas`，但 `App.tsx` 未注册这些项目级路由。对应页面文件存在不等于用户入口可用；恢复路由后需补浏览器验证。
> 已移除的 ML 专页：独立 Datasets、Jobs、Monitor 页面；对应 REST API 仍保留供 Copilot / Mock 调用。

### 动效与目录

- 壳层路由淡入：[`components/ui/motion/PageTransition.tsx`](../frontend/src/components/ui/motion/PageTransition.tsx) + [`lib/motion.ts`](../frontend/src/lib/motion.ts)
- 列表 stagger：[`components/ui/motion/StaggerList.tsx`](../frontend/src/components/ui/motion/StaggerList.tsx)（工作流 / 项目 / 模型 / 工作区等列表页）
- 侧栏选中：展开态 `bg-sidebar-accent` 药丸（`NavLinkItem` / `NavMenuItem`）；标签淡入淡出与宽度动画分步（`labelsVisible` + `index.css` 中 `.shell-nav-item-label`）

重页面使用 `React.lazy` + `Suspense`；工作流路由从 [`pages/Workflows/index.tsx`](../frontend/src/pages/Workflows/index.tsx) 统一导出。

## API 客户端

- `baseURL`：`import.meta.env.VITE_API_BASE ?? "/api"`
- 请求头：`localStorage` 中 `access_token` → `Authorization: Bearer`
- 401：清除 token 并跳转 `/login`
- Mock：`VITE_USE_MOCK=true` 时走 `mocks/mockApi.ts`

| 模块 | 职责 | 典型页面 |
|------|------|----------|
| `api/auth.ts` | 登录/注册/OAuth/`getMe` | Login, Account |
| `api/projects.ts` | 项目 CRUD、workflow 数据 | Projects 列表/创建 |
| `api/datasets.ts` | 数据集 browse/上传/标注/批量操作/导出/analytics | 项目 dataset 页 |
| `api/workspaces.ts` | 工作区 CRUD、tier、trash、members、invites | 设置各 Tab |
| `api/folders.ts` | 项目文件夹 CRUD | 项目列表侧栏 |
| `api/workflows.ts` | 工作流列表 CRUD、meta 更新 | Workflows 列表 |
| `api/workflow.ts` | 工作流 spec 读写、校验 | 编辑器 |
| `api/workflowChat.ts` | `POST /workflows/chat` AI 对话 | 编辑器 Chat |
| `api/copilot.ts` | Copilot 会话/消息/SSE/审批 | Home、Copilot |
| `api/agent.ts` | 实验性 WAVE Agent 会话/提案 | 当前无独立已挂载页面 |
| `api/marketplace.ts` | 市场资源、收藏、社区 | Marketplace |
| `api/teams.ts` | 团队 CRUD、成员、项目权限 | Workspace Settings |
| `api/roles.ts` | 自定义角色 | Workspace Settings |
| `api/deploy.ts` | 推理 Key、部署面板 | Deploy |
| `api/versions.ts` | 项目版本 list/create/export | 项目 versions 页 |
| `api/models.ts` | 模型文件上传/下载/列表 | Models 页 |
| `api/jobs.ts` | 训练任务 CRUD/start/migrate | 训练监控 |
| `api/train.ts` | CodeArts 仓库绑定 | 训练仓库 |
| `api/trainStudio.ts` | 任务模板/校验/YOLO/Pipeline | TrainStudio |
| `api/preferences.ts` | 用户偏好读写 | DatasetBrowseView |
| `api/logs.ts` | 前端错误上报/查询 | 全局 |
| `api/activity.ts` | 活动流（动态） | Shell ActivityPanel |
| `api/editor.ts` | DSL → 代码翻译 stub | 图编辑器 |
| `api/projectPreview.ts` | 标注模板预览 | 模板编辑器 |

## Workflows（Solutions 布局）

```text
[IconRail 60px] | [ChatPanel 420px 固定宽，可折叠] | [MainColumn flex-1]
                                      ├─ Preview：上传 / 运行测试
                                      └─ Editor：React Flow 画布 + Run 侧栏
```

入口：[`frontend/src/pages/Workflows/`](../frontend/src/pages/Workflows/)

### 编辑器三栏布局（`WorkflowEditorPage`）

| 区域 | 宽度 / 行为 | 关键文件 |
|------|-------------|----------|
| 左侧 Icon Rail | 桌面 `60px` 固定 | `WorkflowEditorPage.tsx` |
| Chat 侧栏 | 桌面 **`420px` 固定**（`md:w-[420px] md:shrink-0`），折叠时 `w-0`；**勿**对侧栏使用 `flex-1` / `flexGrow: 1`，否则会与主列抢宽 | `WorkflowEditorPage.tsx`, `editor/ChatPanel.tsx` |
| 主列 | `flex-1 min-w-0`，Preview / Editor | `WorkflowMainColumn.tsx` |

Chat 输入区 [`ChatComposer`](../frontend/src/pages/Workflows/editor/ChatComposer.tsx)：

- 底部 `absolute` 固定，消息列表在上方 `overflow-y-auto` 滚动
- Textarea 自动增高：空内容 **24px**；有内容时先置 `0` 再测 `scrollHeight`，上限 **160px**（`TEXTAREA_MIN_HEIGHT` / `TEXTAREA_MAX_HEIGHT`）
- 与 Copilot 首页 [`AgentChatComposer`](../frontend/src/components/agent/AgentChatComposer.tsx)（上限 200px）独立维护

### Workflow JSON 浮窗（`WorkflowJsonPanel`）

画布上可拖拽的 JSON 编辑器浮窗，CodeMirror 6 + VS Code Light+ 主题。

| 项 | 说明 |
|----|------|
| 结构 | 标题栏 + 可选解析错误条 + **单层** `flex-1` 编辑区（无内嵌圆角边框容器） |
| 高度 | `ResizeObserver` 测量容器像素高度 → `@uiw/react-codemirror` 的 `height` prop；尺寸变化时 `editorView.requestMeasure()` |
| 样式 | [`workflow-json-panel.css`](../frontend/src/pages/Workflows/canvas/panels/workflow-json-panel.css) |
| 行号 | **禁止**对 `.cm-gutters` 设置 `min-height: 0 !important`，否则会覆盖 CM 内联高度，滚动后行号消失 |
| 滚动条 | `.cm-scroller` 细滚动条（6px、圆角 thumb、`color-mix` 半透明）；深浅色分别适配（`useResolvedTheme`） |
| 主题 | React Flow `colorMode`、CodeMirror 随 `useResolvedTheme` |

布局持久化：[`panelLayouts.ts`](../frontend/src/pages/Workflows/canvas/panels/panelLayouts.ts)（浮窗位置与 Run 侧栏宽度）。

### 目录结构

```text
pages/Workflows/
  index.tsx                 # 路由 barrel：列表页 + 编辑器页
  WorkflowEditorPage.tsx    # /workflows/:urlSlug 壳（Chat + MainColumn）
  WorkflowMainColumn.tsx    # Preview | Editor 切换
  list/                     # 列表卡片 / 表格 / 缩略预览
  editor/                   # ChatPanel、ChatComposer（420px 侧栏内）
  registry/                 # Block 注册表（分类、Schema、i18n 解析）
  blocks/                   # 按分类注册的 Block 定义与 StepSchema
  canvas/                   # React Flow 编辑器
    canvasContext.ts        # 画布动作 Context 类型
    WorkflowCanvasProvider.tsx
    useWorkflowCanvasActions.ts
    WorkflowCanvas.tsx      # ReactFlowProvider 壳
    WorkflowCanvasInner.tsx # 画布布局与面板编排
    workflowCanvasFlowTypes.ts   # nodeTypes / edgeTypes / PALETTE
    useWorkflowCanvasConnect.ts  # 连线 / reconnect / paneClick
    useWorkflowCanvasBlockActions.ts # 增删块、ghost、insertBlockOnEdge
    WorkflowCanvasToolbar.tsx
    builderAssist.ts        # Manual / Quick / Auto（localStorage）
    workflowNodeChrome.ts   # 节点共享 class 常量
    workflowBlockCatalog.ts   # 委托 workflowRegistry.buildBlockSections(i18n)
    workflowStepSchemas.ts    # 委托 workflowRegistry.getSchema
    workflowInputRefDrag.ts   # 输入引用拖放到字段
    add-block-picker.css      # AddBlockPicker 样式
    workflowCanvasConnection.ts
    useWorkflowCanvasHistory.ts
    nodes/                  # Input / Output / Step / Ghost / EmptyPrompt
    edges/                  # WorkflowEdge、连线预览
    panels/
      panelLayouts.ts       # Run 侧栏宽度 + JSON 浮窗位置
      WorkflowJsonPanel.tsx # 可拖拽 JSON 浮窗（CodeMirror）
      workflow-json-panel.css # JSON 编辑器滚动条 / gutter 样式
      WorkflowHistoryPanel.tsx
      workflowVersionHistory.ts
  run/                      # 校验 + 推理
    useWorkflowRun.ts
    WorkflowRunPanelContent.tsx   # Input / Output / 媒体区（共享）
    WorkflowRunSidebar.tsx        # 编辑器内 Run
    WorkflowPreviewPanel.tsx      # Preview 模式
```

### 共享逻辑（`lib/`）

| 文件 | 职责 |
|------|------|
| [`workflowAdapter.ts`](../frontend/src/lib/workflowAdapter.ts) | WorkflowDefinition ↔ React Flow；`buildAutoConnectedEdges` |
| [`workflowRunBody.ts`](../frontend/src/lib/workflowRunBody.ts) | 校验 / 运行请求 body |
| [`persistedState.ts`](../frontend/src/lib/persistedState.ts) | Run 宽度、Builder Assist、数值型 localStorage |
| [`jsonStorage.ts`](../frontend/src/lib/jsonStorage.ts) | JSON 数组/对象读写（Vision 用例、工作流版本历史等） |
| [`authSession.ts`](../frontend/src/lib/authSession.ts) | 登出时统一 `localStorage` 字段 + `disconnectSocket` |
| [`sessionUser.ts`](../frontend/src/lib/sessionUser.ts) | 版本历史「保存者」展示名 |
| [`workflowSnapshot.ts`](../frontend/src/lib/workflowSnapshot.ts) | 画布快照导入导出 |

状态：[`workflowStore.ts`](../frontend/src/stores/workflowStore.ts)、[`chatStore.ts`](../frontend/src/stores/chatStore.ts)。

画布壳层 CSS：`.workflow-canvas-shell` 为 **横向** `flex-row`（避免 Run 侧栏挤占高度导致画布高度为 0）。

## Vision Events（`/vision-events`）

参考 Roboflow Vision Events 的用例化事件汇总流程；**当前无后端 API**，用例与计数保存在浏览器 `localStorage`（[`visionEventsStorage.ts`](../frontend/src/pages/VisionEvents/visionEventsStorage.ts)，底层 [`jsonStorage.ts`](../frontend/src/lib/jsonStorage.ts)）。

| 路径 | 组件 | 说明 |
|------|------|------|
| 无活动用例 | `VisionEventsOnboarding` | 功能轮播 +「设置视觉事件」 |
| 有用例 | `VisionEventsUseCasesList` | 表格、归档子视图、`VisionEventsPageShell` |
| `/:useCaseId` | `VisionEventsUseCaseDetail` | 顶栏返回 + `VisionEventsTabs`（概览 / 搜索） |

入口：[`pages/VisionEvents/index.tsx`](../frontend/src/pages/VisionEvents/index.tsx) + [`useVisionUseCases.ts`](../frontend/src/pages/VisionEvents/useVisionUseCases.ts)（列表 refresh、归档/删除 + toast）。

```text
pages/VisionEvents/
  index.tsx                    # 路由壳：列表 / 详情 / 引导 + Setup 向导
  useVisionUseCases.ts         # 列表状态与变更（对接 API 时只改此 hook）
  visionEventsStorage.ts       # 用例 CRUD、归档
  visionEventsConfig.ts        # 功能介绍、事件类型、文档 URL、curl 片段、WireUp Tab 常量
  visionEventsUiClasses.ts     # M3 排版 / 表面 class 常量（camelCase 工具模块）
  VisionEventsM3.tsx           # PageShell、VisionEventsTabs、GuideSteps、WireUpPanel
  VisionEventsWireUp.tsx       # 工作流 / API / 边缘接入（WireUpTabs）
  VisionEventsSendEventsStep.tsx # 向导第 2 步薄包装（标题 + WireUpTabs）
  VisionEventsOnboarding.tsx
  VisionEventsSetupDialog.tsx  # 两步创建向导
  VisionEventsUseCasesList.tsx
  VisionEventsUseCaseRowMenu.tsx   # RowOverflowMenu 配置项
  VisionEventsUseCaseDetail.tsx
  VisionEventsSearchTab.tsx      # 主从布局（无嵌套 ve.page）
```

**结构说明（避免 God class 与过度拆分）**

| 文件 | 职责 |
|------|------|
| `VisionEventsWireUp.tsx` | 接入 UI（预览块、API/Edge 子面板、`WireUpTabs`） |
| `VisionEventsSendEventsStep.tsx` | 仅向导标题 + 调用 `WireUpTabs` |
| `VisionEventsM3.tsx` | M3 可复用原语，无业务状态 |
| `visionEventsConfig.ts` | 功能介绍常量、事件类型、文档 URL、curl 生成 |
| `visionEventsUiClasses.ts` | M3 排版 / 表面 Tailwind class 常量（`ve` 对象） |

- 创建用例：`VisionEventsSetupDialog` 完成后跳转 `/vision-events/:id` 概览；详情与向导共用 `VisionEventsWireUpTabs`（`header` 区分文案）。
- 接入说明：见 `VisionEventsWireUp.tsx`；文档 URL 与 curl 见 `visionEventsConfig.ts`。
- UI：页面 Tab 使用 `VisionEventsTabs`（[`LineTabs`](../frontend/src/components/ui/line-tabs/LineTabs.tsx)）；空状态使用 [`EmptyStateHero`](../frontend/src/components/ui/empty-state/EmptyStateHero.tsx)。

## Agent 组件（`components/agent/`）

| 文件 | 职责 |
|------|------|
| `AgentChatLayout.tsx` / `AgentChatMessages.tsx` | 会话布局与消息列表 |
| `AgentChatComposer.tsx` | 输入区（含上下文环） |
| `AgentUserBubble.tsx` / `AgentAssistantMessage.tsx` | 用户 / 助手消息气泡 |
| `AgentMarkdown.tsx` / `AgentMessageActions.tsx` | Markdown 渲染与操作 |
| `ConversationContextRing.tsx` | 上下文用量环 |
| `agentChatUtils.ts` | `isAgentUserRole`、`estimateContextUsagePercent` 等 |

## Agent 首页（`/home`）

- 页面：[`frontend/src/pages/Home/`](../frontend/src/pages/Home/)（`HomeComposer` 使用 `agentChatUtils`）
- 发送逻辑：[`useCopilotSend`](../frontend/src/hooks/useCopilotSend.ts)

## 项目模块（`/projects`）

入口：[`pages/Projects/index.tsx`](../frontend/src/pages/Projects/index.tsx)。按功能分子目录，避免 `pages/Projects/` 根目录堆叠 God class。

```text
pages/Projects/
  index.tsx                 # 项目列表路由（响应式工作区订阅）
  list/                     # 工作区视图、列表、创建项目向导
    ProjectsWorkspaceView.tsx   # 工作区主视图（Tab 切换、搜索、排序、文件夹导航）
    useWorkspaceFolderNav.ts    # 文件夹列表/当前文件夹 hook
    WorkspaceFolderToolbar.tsx  # 搜索、排序、新建文件夹/项目工具栏
    ProjectListGrid.tsx         # 项目网格布局
    ProjectTile.tsx             # 项目磁贴卡片
    ProjectTileMenu.tsx         # 磁贴右键菜单（重命名、可见性、归档）
    FolderCard.tsx              # 文件夹磁贴
    CreateFolderDialog.tsx      # 创建文件夹对话框
    WorkspaceFolderBreadcrumb.tsx  # 文件夹面包屑
    FolderProjectsEmptyPanel.tsx   # 文件夹内空项目状态
    AssetLibraryTab.tsx         # 资源库标签页（跨项目图片浏览）
    ProjectWorkspaceEmptyPanel.tsx  # 工作区空状态面板
    ProjectPageEmptyState.tsx   # 新用户引导页
    projectOnboardingStorage.ts    # 引导状态 localStorage
    project-workspace.css       # 工作区视图样式（仅在 ProjectsWorkspaceView 入口 import）
  shared/                   # 侧栏、M3 class、内存数据集 store
    ProjectSidebar.tsx
    projectDatasetStore.ts
    projectM3Classes.ts
    projectTypes.ts
    useProjectDataset.ts
  upload/                   # 上传页 + 文件面板
  annotate/                 # 标注看板、任务详情、模板编辑器
    AnnotateJobCardShell.tsx    # Job 卡片共享壳层
    AnnotateJobOverflowMenu.tsx # Job 卡片溢出菜单
    ProjectAnnotateBoard.tsx
    AnnotateBoard.tsx
    BatchDetailView.tsx
    BatchTeamAssignmentPanel.tsx
    AnnotationJobDetailView.tsx
    annotateBoardUtils.ts   # 排序、标题、进度统计等纯函数
    AnnotateBoardUi.tsx     # M3SortSelect、进度条等共享 UI
    team/                   # 批次团队分配子表单
    template/               # XML 模板构建与预览
  shared/
    ProjectOverviewDialog.tsx
    RenameEntityDialog.tsx      # 通用重命名对话框
    RenameProjectDialog.tsx     # 项目重命名（薄包装）
    M3ConfirmDialog.tsx          # M3 确认对话框
    ProjectSidebarTitleRow.tsx
    projectI18nUtils.ts
      preview/              # 预览 SVG、hooks、工具函数
  dataset/                  # Roboflow 风格数据集浏览（Bulk 对话框、标注 overlay 已拆分）
  versions/                 # 版本生成向导（wizard/ 步骤、VersionStepPreviewShared、versionStepPreviewCanvas）
  shared/projectDataset/    # projectDatasetStore 拆分模块（types / batches / annotations 等）
  settings/                 # 项目设置占位 Tab
```

| 路径 | 页面 | 说明 |
|------|------|------|
| `/projects` | 工作区视图 | `ProjectsWorkspaceView`（项目列表 + 资源库 Tab） |
| `/projects/:slug/upload` | 上传 | 批次上传 → 内存 `projectDatasetStore` |
| `/projects/:slug/annotate` | 标注 | 三列看板（Unassigned / Annotating / Dataset）+ 模板编辑器 |
| `/projects/:slug/dataset` | 数据集 | 搜索、筛选、网格浏览（`DatasetBrowseView`） |
| `/projects/:slug/analytics` | 数据集分析 | 散点图/热力图/直方图 + 图片面板联动 |
| `/projects/:slug/train` | 项目训练 | 训练工坊配置 + YOLO 校验 |
| `/train-studio` | 训练工坊 | Pipeline 列表 + 任务规格管理 |

**工作区视图架构**

`ProjectsWorkspaceView` 是工作区级的项目管理主视图，包含：
- **项目标签页**：搜索、排序（按编辑时间/名称）、项目网格（`ProjectTile`）
- **资源库标签页**：跨项目图片浏览（`AssetLibraryTab`）
- **空状态处理**：新用户引导（`ProjectPageEmptyState`）和工作区空面板（`ProjectWorkspaceEmptyPanel`）
- **响应式工作区切换**：通过 `useActiveWorkspaceId` hook 订阅 localStorage 变更，切换工作区时自动重新加载项目列表

**命名约定（本模块）**

| 类型 | 约定 | 示例 |
|------|------|------|
| React 组件 | `PascalCase.tsx` | `ProjectAnnotateBoard.tsx` |
| Hooks | `use` + `PascalCase.ts` | `useProjectDataset.ts` |
| 工具 / store | `camelCase.ts` | `projectDatasetStore.ts`、`datasetBrowseUtils.ts` |
| M3 样式常量 | `projectM3Classes.ts` | 导出 `pe` 对象 |
| 页面 CSS | `kebab-case.css` | `project-annotate-board.css`、`project-workspace.css` |

**结构说明（避免 God class 与过度拆分）**

| 文件 | 行数（约） | 职责 |
|------|-----------|------|
| `ProjectAnnotateBoard.tsx` | ~90 | 路由编排：看板 / 批次详情 / 任务详情切换 |
| `AnnotateBoard.tsx` | ~170 | 三列看板（Unassigned / Annotating / Dataset） |
| `BatchDetailView.tsx` | ~310 | 批次详情、标注方式选择与团队分配入口 |
| `BatchTeamAssignmentPanel.tsx` | ~280 | 团队分配主面板（子表单在 `annotate/team/`） |
| `DatasetBrowseView.tsx` | ~830 | 数据集浏览（搜索/筛选/网格/分页/批量操作；Bulk 对话框已外提） |
| `VersionsGenerateView.tsx` | ~730 | 版本向导编排（VersionsPageHeader、wizard/ 常量已外提） |
| `AssetLibraryTab.tsx` | ~190 | 资源库 Tab（复用 ImageBrowseLayout + useAssetLibraryBrowse） |
| `DatasetImageCard.tsx` | ~100 | 数据集网格单图卡片 |
| `annotateBoardUtils.ts` | ~100 | 排序、标题格式化、进度统计 |
| `AnnotateBoardUi.tsx` | ~200 | 进度条、排序 Select、共享 UI 组件 |
| `AnnotationJobDetailView.tsx` | ~295 | 任务详情、Instructions、Reassign |
| `projectDatasetStore.ts` | facade | 内存批次/图片/标注；实现见 `shared/projectDataset/` |

预览标注子模块仍按 [`annotate/template/preview/`](../frontend/src/pages/Projects/annotate/template/preview/) 拆分；`usePreviewAnnotation.ts` / `usePreviewAnnotationInteractions.ts` 较长但职责单一（状态与指针/SVG 交互），**不强制**合并到 300–500 行。

## 项目模板与标注

| 文件 | 职责 |
|------|------|
| `annotate/ProjectAnnotatePage.tsx` | 标注路由壳：侧栏 + 看板 / 模板编辑器切换 |
| `annotate/template/ProjectTemplateBuilder.tsx` | 多图模板构建、批次保存 |
| `annotate/template/ProjectTemplateCodeEditor.tsx` | CodeMirror XML + 行内 Copilot（[`project-template-editor.css`](../frontend/src/pages/Projects/annotate/template/project-template-editor.css)） |
| `annotate/template/ProjectTemplatePreview.tsx` | 模板预览主组件 |
| `lib/projectTemplateXml.ts` / `projectTemplateXmlLinter.ts` | 模板 XML 解析与校验 |

### 项目模板预览组件结构

`ProjectTemplatePreview.tsx` 已重构为模块化结构；`usePreviewAnnotation.ts` 负责标签/缩放/同步，`usePreviewAnnotationInteractions.ts` 负责指针与 SVG 交互：

| 文件 | 职责 | 行数（约） |
|------|------|-----------|
| `preview/previewAnnotationUtils.ts` | 类型与几何/标注工具 | ~350 |
| `preview/PreviewIcons.tsx` | SVG 图标 | ~80 |
| `preview/PreviewToolbar.tsx` | 工具栏 | ~110 |
| `preview/ImageStatusBanner.tsx` | 加载状态横幅 | ~25 |
| `preview/usePreviewAnnotation.ts` | 标注状态、缩放、键盘 | ~515 |
| `preview/usePreviewAnnotationInteractions.ts` | 拖拽、框选、多边形 | ~630 |
| `preview/PreviewAnnotationSvg.tsx` | SVG 覆盖层 | ~260 |
| `preview/PreviewLabelList.tsx` | 底部标签列表 | ~100 |
| `annotate/template/ProjectTemplatePreview.tsx` | 组合各子模块 | ~400 |

### 工具函数库

| 文件 | 职责 |
|------|------|
| `lib/projectTemplateXml.ts` | 模板 XML 解析与生成 |
| `lib/previewAnnotations.ts` | Label Studio 格式标注转换 |
| `lib/projectTemplateXmlCompletions.ts` | XML 自动补全 |
| `lib/templateCopilot.ts` | 模板 Copilot 逻辑 |
| `lib/formatTemplateEditorValue.ts` | 编辑器值格式化 |

## 开发

```bash
cd frontend
npm install
npm run dev
```

```bash
npm run build
npm run lint
npm run test
npm run test:coverage
```

单元测试位于 [`frontend/tests/`](../frontend/tests/)（Vitest + jsdom + Testing Library），类型检查配置见 [`tsconfig.test.json`](../frontend/tsconfig.test.json) 与 [`tests/tsconfig.json`](../frontend/tests/tsconfig.json)（供 IDE 解析 `@testing-library/*` 等）。`test:coverage` 对 tier、lib 纯函数、Shell/Deploy/设置常量等模块统计覆盖率（阈值见 `vite.config.ts`）。

**PowerShell 注意**：`cd frontend; npm run test:coverage` 之后当前目录仍在 `frontend/`，后端测试须在**仓库根目录**执行，例如：

```powershell
cd D:\path\to\WAVE-cloud\frontend; npm run test:coverage
cd ..
python -m pytest backend/tests/ -q
```

或分两个终端，避免在 `frontend/` 下运行 `backend/tests/`（会报 `file or directory not found`）。

可选 Mock：`VITE_USE_MOCK=true`。Copilot 联调见 [copilot.md](copilot.md)。

## 与学期排期

- Roboflow UI + Workflows 壳层已经入库；里程碑是否验收应以当前路由、测试和实际联调结果为准。

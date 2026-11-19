# WAVE 前端架构

WAVE（端云一体化低代码AI工作站）前端 — React 19 + TypeScript + Vite 8 SPA。

## 技术栈

| 类别 | 技术 | 版本 |
|------|------|------|
| 框架 | React | 19.2 |
| 语言 | TypeScript | 6.0 |
| 构建 | Vite | 8.0 |
| CSS | Tailwind CSS | 4.3 |
| 路由 | react-router-dom | 7.6 |
| 状态管理 | Zustand | 5.0 |
| HTTP 客户端 | Axios | 1.9 |
| 实时通信 | socket.io-client | 4.8 |
| 工作流画布 | @xyflow/react | 12.8 |
| 动画 | framer-motion | 12.39 |
| 组件库 | shadcn/ui + Radix UI | — |
| 图表 | @antv/g2plot | 2.4 |
| 代码编辑器 | @uiw/react-codemirror | 4.25 |
| 国际化 | i18next + react-i18next | 26.3 |
| 图标 | lucide-react + Font Awesome | — |
| 测试 | Vitest + jsdom | 3.2 |

## 快速开始

```bash
# 安装依赖
npm ci

# 启动开发服务器 (默认 http://localhost:5173)
npm run dev

# 构建生产版本
npm run build

# 运行测试
npm test

# 代码检查
npm run lint
```

## 目录结构

```
src/
├── main.tsx                 # 应用入口（StrictMode、ThemeProvider、ErrorBoundary）
├── App.tsx                  # 根路由配置（所有页面均懒加载）
├── index.css                # 全局样式（Tailwind v4、设计令牌、动画、组件层）
├── brand.ts                 # PRODUCT_NAME = "WAVE"
│
├── api/                     # API / 服务层（21 个模块）
│   ├── client.ts            # Axios 实例、拦截器、unwrapApi 工具
│   ├── auth.ts              # 登录、注册、OAuth（GitHub/微信/华为）
│   ├── workspaces.ts        # 工作空间 CRUD、成员、邀请、计费
│   ├── projects.ts          # 项目 CRUD、工作流持久化
│   ├── workflows.ts         # 工作流列表、创建、删除
│   ├── workflow.ts          # 工作流验证
│   ├── workflowChat.ts      # 工作流 AI 聊天
│   ├── datasets.ts          # 数据集浏览、图片、标注、分析
│   ├── models.ts            # 模型列表、上传
│   ├── deploy.ts            # 部署密钥、推理
│   ├── copilot.ts           # Copilot 会话、消息、流式传输
│   ├── trainStudio.ts       # Train Studio
│   ├── marketplace.ts       # 资源市场
│   ├── versions.ts          # 版本管理
│   ├── teams.ts             # 团队管理
│   ├── roles.ts             # 角色管理
│   ├── jobs.ts              # 训练任务
│   ├── train.ts             # 训练操作
│   ├── logs.ts              # 任务日志
│   ├── activity.ts          # 活动动态
│   ├── preferences.ts       # 用户偏好
│   ├── editor.ts            # DSL 翻译
│   ├── agent.ts             # Agent 聊天
│   ├── copilotHealth.ts     # Copilot 健康检查
│   ├── folders.ts           # 文件夹 CRUD
│   └── projectPreview.ts    # 项目预览
│
├── stores/                  # Zustand 状态管理（5 个 store）
│   ├── shellNavStore.ts     # 导航栏折叠/展开状态
│   ├── connectionStore.ts   # WebSocket 连接状态、日志、指标
│   ├── workflowStore.ts     # 工作流编辑器状态（节点、边、脏跟踪）
│   ├── chatStore.ts         # 聊天消息（旧版工作流聊天）
│   └── trainCanvasStore.ts  # 训练画布状态 + 版本历史
│
├── socket/
│   └── socketClient.ts      # Socket.IO 客户端（任务日志/指标流）
│
├── hooks/                   # 自定义 React Hooks
│   ├── useTheme.ts          # 主题上下文消费
│   ├── useResolvedTheme.ts  # 解析 DOM + Provider 主题
│   ├── useMediaQuery.ts     # 响应式断点判断
│   ├── useCopilotSend.ts    # Copilot 会话管理
│   └── useTemplateInlineCopilot.ts  # 标注模板内联 Copilot
│
├── lib/                     # 纯工具模块（32 个文件）
│   ├── utils.ts             # cn() 类名合并
│   ├── theme.ts             # 主题偏好存储与解析
│   ├── themeContext.ts      # React 主题上下文
│   ├── m3Classes.ts         # M3 CVA 变体与类名常量
│   ├── motion.ts            # Framer Motion 变体与工具
│   ├── motionClasses.ts     # Motion CSS 工具类
│   ├── logger.ts            # 结构化日志 + 全局错误处理
│   ├── jsonStorage.ts       # localStorage JSON 包装
│   ├── apiStorage.ts        # 偏好后端存储
│   ├── persistedState.ts    # 通用持久化状态工具
│   ├── sessionUser.ts       # 当前用户会话工具
│   ├── authSession.ts       # 认证会话工具
│   ├── formatRelativeTime.ts # 相对时间格式化
│   ├── mediaQueryBreakpoints.ts  # 响应式断点常量
│   ├── workflowAdapter.ts   # 流图 ↔ WorkflowSpec 转换
│   ├── workflowSnapshot.ts  # 脏跟踪快照
│   ├── workflowEditorJson.ts # JSON 面板编辑工具
│   ├── workflowJsonLinter.ts # JSON 代码检查
│   ├── workflowRunBody.ts   # 运行负载构建
│   ├── workflowListPreview.ts # 列表预览渲染
│   ├── workflowStepJson.ts  # 步骤 JSON 序列化
│   ├── workflowStepSubgraph.ts # 步骤子图工具
│   ├── siblingNameUtils.ts  # 同级名称冲突检测
│   ├── tierUpgradeStore.ts  # 层级升级通知
│   ├── uiFeedback.ts        # UI 反馈工具
│   ├── previewAnnotations.ts # SVG 标注预览渲染
│   ├── vscodeEditorTheme.ts # CodeMirror 主题
│   ├── formatTemplateEditorValue.ts # XML 模板格式化
│   ├── templateCopilot.ts   # 模板 Copilot 提示词构建
│   ├── projectTemplateXml.ts # 项目模板 XML 解析
│   ├── projectTemplateXmlLinter.ts  # XML 模板检查
│   └── projectTemplateXmlCompletions.ts # XML 模板自动补全
│
├── i18n/                    # 国际化（zh-CN）
│   ├── index.ts             # i18next 初始化
│   └── locales/zh-CN/
│       ├── common.json
│       ├── nav.json
│       ├── auth.json
│       ├── workspace.json
│       ├── projects.json
│       ├── workflows.json
│       ├── workflow-block-items.json
│       ├── agent.json
│       ├── deploy.json
│       ├── models.json
│       └── trainStudio.json
│
├── styles/                  # CSS 令牌文件
│   ├── tokens.css           # M3 设计令牌（亮色/暗色）— 265 行
│   └── shell-nav.css        # 导航栏样式 — 421 行
│
├── types/                   # TypeScript 类型定义
│   ├── api.ts               # API 信封、用户、数据集、Copilot、任务类型
│   ├── workflow.ts          # RF 节点数据、工作流状态
│   ├── workspace.ts         # 工作空间、项目、团队、工作流规格类型
│   ├── dsl.ts               # DSL 文档类型
│   ├── trainPipeline.ts     # 训练流水线规格、区块定义、版本管理
│   ├── agent.ts             # Agent 聊天类型
│   └── taskSpec.ts          # 训练任务规格、计算提供商、计费
│
├── mocks/                   # 开发 Mock API
│   ├── mockApi.ts           # ~20 个 API 调用的 Mock 实现
│   └── universe.ts          # Universe 页面 Mock 数据
│
├── components/              # 共享组件
│   ├── AppLayout.tsx        # 主布局：ShellNav + Outlet + 页面过渡
│   ├── ThemeProvider.tsx     # 主题上下文 Provider
│   ├── PrivateRoute.tsx      # 认证守卫（未登录跳转 /login）
│   ├── ErrorBoundary.tsx     # React 错误边界 + 重试
│   ├── ConnectionBadge.tsx   # WebSocket 连接状态指示器
│   ├── ThemedToaster.tsx     # 主题感知的 Sonner Toast
│   │
│   ├── shell/               # 应用外壳 / 导航（20+ 个文件）
│   │   ├── ShellNav.tsx, ShellNavLinks.tsx, ShellNavLogo.tsx
│   │   ├── ShellNavRailUi.tsx, ShellNavLinkItem.tsx
│   │   ├── ShellNavMenuItem.tsx, ShellNavSectionLabel.tsx
│   │   ├── shellNavConfig.ts (导航路由配置)
│   │   ├── WorkspaceSwitcher.tsx, WorkspaceSwitcherPanel.tsx
│   │   ├── ActivityPanel.tsx, CreditsBar.tsx
│   │   ├── AccountMenu.tsx, ShellUserAvatar.tsx, ThemeToggle.tsx
│   │   ├── MobileNavDrawer.tsx
│   │   └── UpgradePromptDialog.tsx
│   │
│   ├── agent/               # AI Agent 聊天 UI
│   │   ├── AgentChatLayout.tsx, AgentChatMessages.tsx
│   │   ├── AgentChatComposer.tsx, AgentChatHistory.tsx
│   │   ├── AgentUserBubble.tsx, AgentAssistantMessage.tsx
│   │   └── AgentMarkdown.tsx, AgentMessageActions.tsx
│   │
│   ├── copilot/             # Copilot 专用卡片
│   │   ├── PlanCard.tsx, ApprovalCard.tsx
│   │
│   ├── dialogs/             # 可复用对话框
│   │   ├── M3DialogShell.tsx, DiscardUnsavedChangesDialog.tsx
│   │   ├── ChangeEmailDialog.tsx, DeleteAccountDialog.tsx
│   │   └── WorkflowConfigureDialog.tsx
│   │
│   ├── home/                # 首页组件
│   │   └── ConversationCard.tsx
│   │
│   ├── upload/              # 上传工具
│   │   ├── BatchUploadDocsDialog.tsx, UploadQrCode.tsx
│   │
│   ├── workflow/            # 工作流共享组件
│   │   └── ModelSelectDialog.tsx
│   │
│   └── ui/                  # shadcn/ui + 自定义 M3 组件（60+ 个文件）
│       ├── button/, input/, select/, dialog/, popover/, tooltip/
│       ├── card/, badge/, chip/, avatar/, checkbox/, switch/
│       ├── tabs/, line-tabs/, segmented-control/
│       ├── dropdown-menu/, menu/, sheet, alert-dialog/
│       ├── datagrid/, table/, treeview/
│       ├── charts/          # 5 种图表类型（基于 G2Plot）
│       │   ├── BarChart.tsx, LineChart.tsx, PieChart.tsx
│       │   ├── ScatterChart.tsx, HeatmapChart.tsx
│       ├── motion/          # 10+ M3 动画组件
│       │   ├── MotionProvider.tsx, MotionPressable.tsx
│       │   ├── MotionRipple.tsx, MotionFade.tsx, MotionSlide.tsx
│       │   ├── MotionCollapse.tsx, PageTransition.tsx, StaggerList.tsx
│       │   └── MotionStateLayer.tsx
│       ├── layout/          # PageHeader, PageContainer, ResizablePanels
│       ├── scroll-area/     # ScrollArea, ScrollAreaFill
│       ├── skeleton/, separator/, section-header/
│       ├── empty-state/, stat-card/
│       ├── datepicker/      # Calendar, DatePicker, DateRangePicker
│       ├── virtualizer/     # VirtualList, VirtualGrid
│       ├── json-viewer/     # JsonInspectorSheet
│       └── m3-button/       # M3Button（Material 3 药丸按钮）
│
└── pages/                   # 路由级页面组件
    ├── auth/                # 认证
    │   ├── Login.tsx        # 登录/注册 + OAuth
    │   └── AuthCallback.tsx # OAuth 回调处理
    │
    ├── Home/                # 首页
    │   ├── index.tsx        # Hero + Copilot 输入 + 示例解决方案
    │   ├── HomeHero.tsx, HomeComposer.tsx
    │   ├── HomeQuickChips.tsx, HomeBottomPanel.tsx
    │   └── exampleSolutions.ts
    │
    ├── Projects/            # 项目管理（最复杂模块，100+ 文件）
    │   ├── index.tsx        # 项目列表页
    │   ├── ProjectLayout.tsx # 项目内部布局（侧边栏 + 标签页内容）
    │   ├── list/            # 项目列表与创建（15+ 文件）
    │   │   ├── ProjectsWorkspaceView.tsx, ProjectListGrid.tsx
    │   │   ├── ProjectTile.tsx, CreateProjectModal.tsx
    │   │   ├── CreateProjectPage.tsx, CreateFolderDialog.tsx
    │   │   └── WorkspaceFolderBreadcrumb.tsx, 等
    │   ├── upload/          # 项目数据上传（7 文件）
    │   │   ├── ProjectUploadPage.tsx, ProjectUploadFilesPanel.tsx
    │   │   ├── useProjectUpload.ts, uploadBackend.ts, 等
    │   ├── annotate/        # 标注面板与团队管理（25+ 文件）
    │   │   ├── ProjectAnnotatePage.tsx, AnnotateBoard.tsx
    │   │   ├── BatchDetailView.tsx, AnnotationJobDetailView.tsx
    │   │   ├── team/        # 团队邀请、成员行
    │   │   └── template/    # 标注模板编辑器（10+ 文件）
    │   │       ├── ProjectTemplateBuilder.tsx
    │   │       ├── ProjectTemplateCodeEditor.tsx
    │   │       ├── ProjectTemplatePreview.tsx
    │   │       └── preview/  # 预览标注渲染
    │   ├── dataset/         # 数据集浏览（10 文件）
    │   │   ├── ProjectDatasetPage.tsx, DatasetBrowseView.tsx
    │   │   ├── DatasetImageCard.tsx, BulkTagDialog.tsx, 等
    │   ├── versions/        # 数据集版本管理（15+ 文件）
    │   │   ├── ProjectVersionsPage.tsx, VersionDetailView.tsx
    │   │   ├── VersionWizardSection.tsx, SplitDisplay.tsx
    │   │   ├── RebalanceDialog.tsx, AugmentationDialog.tsx, 等
    │   ├── train/           # 训练流水线画布（6 文件）
    │   │   ├── ProjectTrainPage.tsx
    │   │   └── canvas/
    │   │       ├── TrainCanvas.tsx, TrainAddBlockPicker.tsx
    │   │       └── nodes/TrainBlockNode.tsx
    │   ├── analytics/       # 项目分析仪表盘（5 文件）
    │   │   ├── ProjectAnalyticsPage.tsx, DatasetAnalyticsView.tsx
    │   │   └── buildDatasetAnalytics.ts
    │   ├── models/          # 项目模型标签
    │   │   └── ProjectModelsPage.tsx
    │   ├── settings/        # 项目设置
    │   │   └── ProjectSettingsPlaceholderTabs.tsx
    │   └── shared/          # 共享项目工具（20+ 文件）
    │       ├── ProjectSidebar.tsx, ProjectEmptyState.tsx
    │       ├── ArchiveProjectDialog.tsx, RenameProjectDialog.tsx
    │       ├── useResolveProject.ts, projectDatasetStore.ts
    │       └── projectDataset/  # 项目数据集子模块
    │
    ├── Workflows/           # 可视化工作流构建器（35+ 文件）
    │   ├── WorkflowEditorPage.tsx  # 工作流编辑器外壳
    │   ├── list/            # 工作流列表视图（6 文件）
    │   │   ├── WorkflowsListPage.tsx, WorkflowListTable.tsx
    │   │   └── WorkflowListCard.tsx
    │   ├── editor/          # 聊天面板（3 文件）
    │   │   ├── ChatPanel.tsx, ChatComposer.tsx, ChatMessageList.tsx
    │   ├── run/             # 工作流运行时（7 文件）
    │   │   ├── WorkflowRunPanelContent.tsx, WorkflowRunSidebar.tsx
    │   │   └── useWorkflowRun.ts
    │   ├── registry/        # 区块注册表（5 文件）
    │   │   ├── registry.ts, types.ts, categories.ts
    │   ├── blocks/          # 区块类型定义（10+ 类别）
    │   │   ├── data-input/, model-training/, model-evaluation/
    │   │   ├── annotation/, transformation/, deployment/
    │   │   └── flow-control/, custom/
    │   └── canvas/          # XYFlow 画布（20+ 文件）
    │       ├── WorkflowCanvas.tsx, WorkflowCanvasInner.tsx
    │       ├── WorkflowCanvasToolbar.tsx, AddBlockPicker.tsx
    │       ├── useWorkflowCanvasActions.ts, useWorkflowCanvasHistory.ts
    │       ├── nodes/       # 自定义 XYFlow 节点（7 文件）
    │       │   ├── WorkflowStepNode.tsx, WorkflowInputNode.tsx
    │       │   ├── WorkflowOutputNode.tsx, OutputFieldRow.tsx
    │       │   └── TrainingPipelineNode.tsx
    │       ├── edges/       # 自定义 XYFlow 边
    │       │   ├── WorkflowEdge.tsx, WorkflowConnectionLine.tsx
    │       └── panels/      # 侧面板（5 文件）
    │           ├── WorkflowJsonPanel.tsx, WorkflowHistoryPanel.tsx
    │           └── workflowVersionHistory.ts
    │
    ├── TrainStudio/         # Train Studio 训练配置
    │   ├── index.tsx, trainStudioState.ts
    │
    ├── Copilot/             # AI Copilot 页面
    │   └── index.tsx
    │
    ├── Deploy/              # 模型部署（7 文件）
    │   ├── index.tsx
    │   ├── DeployOverviewPanel.tsx, DeployBatchPanel.tsx
    │   ├── DeployEdgePanel.tsx, DeployDedicatedPanel.tsx
    │   └── DeploySegmentNav.tsx
    │
    ├── Models/              # 模型仓库（5 文件）
    │   ├── index.tsx, MyModelsList.tsx
    │   ├── OpenSourceModelsSection.tsx, openSourceCatalog.ts
    │
    ├── Marketplace/         # 资源市场
    │   └── index.tsx
    │
    ├── Universe/            # Universe 画廊（2 文件）
    │   ├── index.tsx, Detail.tsx
    │
    └── WorkspaceSettings/   # 工作空间设置（20+ 文件）
        ├── index.tsx, WorkspaceSettingsLayout.tsx
        ├── MembersTab.tsx, TeamsTab.tsx, RolesTab.tsx
        ├── AccountLoginTab.tsx, TrashTab.tsx
        ├── PlanBillingTab.tsx, PlanTierSection.tsx
        ├── WorkspaceUsageTab.tsx, WorkspaceApiKeysTab.tsx
        ├── WorkspaceAuditLogsTab.tsx, WorkspaceDatasourcesTab.tsx
        ├── DeleteWorkspaceDialog.tsx, JoinWorkspacePage.tsx
        └── TeamDetail.tsx
```

## 路由结构

使用 react-router-dom 7.6，所有页面组件均懒加载（React.lazy + Suspense）。

```
/login                          → LoginPage（公开）
/auth/callback                  → AuthCallbackPage（公开）
/demo                           → DemoVideoPage（公开，无需登录或隐私确认）
/                               → PrivateRoute > AppLayout
  /home                         → HomePage（默认跳转）
  /projects                     → ProjectsHomePage
  /projects/create              → CreateProjectPage
  /projects/:projectSlug        → ProjectLayout（嵌套路由）
    /upload                     → ProjectUploadPage
    /annotate                   → ProjectAnnotatePage
    /dataset                    → ProjectDatasetPage
    /versions                   → ProjectVersionsPage
    /train                      → ProjectTrainPage
    /analytics                  → ProjectAnalyticsPage
  /workflows                    → WorkflowsListPage
  /workflows/:urlSlug           → WorkflowEditorPage
  /models                       → ModelsPage
  /marketplace                  → MarketplacePage
  /deploy                       → DeployPage
  /universe                     → UniversePage
  /universe/:id                 → UniverseDetailPage
  /copilot                      → CopilotPage
  /join/:token                  → JoinWorkspacePage
  /workspace-settings           → WorkspaceSettingsPage（嵌套路由）
    /members                    → WorkspaceMembersTab
    /teams                      → WorkspaceTeamsTab
    /teams/:teamSlug            → TeamDetailPage
    /roles                      → WorkspaceRolesTab
    /trash                      → WorkspaceTrashTab
    /plan                       → WorkspacePlanBillingTab
    /usage                      → WorkspaceUsageTab
    /audit-logs                 → WorkspaceAuditLogsTab
    /api                        → WorkspaceApiKeysTab
    /datasources                → WorkspaceDatasourcesTab
  /workspace-settings/account   → AccountLoginTab
*（通配）                       → 跳转至 /home
```

## 数据访问

答辩视频的资源路径、部署与二维码地址见 [答辩演示视频](../docs/demo-video.md)。

### REST API（Axios）

统一封装在 `src/api/client.ts`：
- `unwrapApi<T>(response)` — 从 `ApiEnvelope<T>` 提取 `data`，失败时抛出异常
- 请求拦截器：自动附加 `Bearer` token
- 响应拦截器：401 → 清除 token 跳转登录；402 → 触发层级升级提示
- Mock 模式：通过 `VITE_USE_MOCK=true` 启用，各 API 模块使用本地 Mock 数据

所有 API 模块位于 `src/api/`，共 21 个文件，覆盖认证、工作空间、项目、数据集、工作流、模型、部署、Copilot、训练、市场等功能。

### SSE（Server-Sent Events）

Copilot 流式消息使用 `fetch` + ReadableStream：
- `POST /api/copilot/sessions/:id/messages/stream` — 流式传输 AI 回复
- 通过 `useCopilotSend` hook 管理会话生命周期

### Socket.IO（实时通信）

位于 `src/socket/socketClient.ts`：
- `job:log` — 训练日志流式推送
- `job:metrics` — 损失/学习率指标实时更新
- 按任务 ID 订阅/取消订阅
- 连接状态同步到 `connectionStore`

## 状态管理

| Store | 用途 | 关键状态 |
|-------|------|----------|
| `shellNavStore` | 导航栏折叠/展开、二级侧边栏自动折叠 | `collapsed`, `autoCollapsed` |
| `connectionStore` | WebSocket 连接状态、日志、指标 | `socketState`, `logLines`, `metrics` |
| `workflowStore` | 工作流编辑器（节点/边/脏跟踪） | `nodes`, `edges`, `savedSnapshot` |
| `chatStore` | 旧版工作流聊天消息 | `messages` |
| `trainCanvasStore` | 训练画布 + 版本历史 | `nodes`, `edges`, `versions` |

额外状态模式：
- **主题**: React Context (`ThemeContext`)
- **持久化偏好**: localStorage（主题、用户会话、工作空间选择）；sessionStorage（Copilot 会话 ID）
- **页面级 Store**: 项目上传、版本管理、Train Studio 使用本地 Zustand Store

## 样式系统

### 设计体系：Material Design 3

- **色调层级**: 5 级 surface 颜色（`--surface-container-lowest` 到 `--surface-container-highest`），无盒阴影
- **状态层**: `--state-hover`、`--state-focus`、`--state-pressed`（基于不透明度叠加）
- **品牌色**: `#6706ce`（亮色）/ `#d0bcff`（暗色）
- **圆角**: 药丸形按钮/输入框、12px 卡片、28px 对话框
- **动效**: 200ms/400ms 时长，标准缓动曲线
- **字体**: Roboto 400/500/700
- **边框**: 仅表单元素使用轮廓线，卡片/面板不使用边框阴影

### CSS 架构

```
index.css       → Tailwind v4 @import + @theme 令牌 + 基础层 + 自定义组件类
styles/tokens.css   → 265 行 CSS 自定义属性（亮色 + 暗色主题）
styles/shell-nav.css → 421 行导航栏样式
```

### 组件样式方式

| 方式 | 说明 |
|------|------|
| Tailwind 工具类 | 主要方式，贯穿所有组件 |
| `cn()` 工具 | 合并 Tailwind 类名，去重（clsx + tailwind-merge） |
| CVA | M3 按钮、分段控件变体定义 |
| 作用域 `.css` 文件 | 复杂页面特定样式（数据集、标注、工作流节点等） |
| `m3Classes.ts` | 共享 M3 类名常量 |

## 响应式设计

| 断点 | 宽度 | 行为 |
|------|------|------|
| sm | 640px | 紧凑布局 |
| md | 768px | 移动端断点（汉堡菜单 + 抽屉导航） |
| lg | 1024px | 桌面端（固定导航栏） |
| xl | 1280px | 宽屏优化 |
| 2xl | 1536px | 超宽屏 |

- 移动端：Radix Sheet 左侧抽屉、导航自动关闭、内联工作空间切换
- 桌面端：200px（展开）/ 52px（折叠）导航栏 + Tooltip
- 触控：最小 44×44px 点击区域、最小 16px 输入字体（防止 iOS 缩放）

## 国际化

使用 i18next + react-i18next，当前仅支持 zh-CN，共 11 个命名空间：
`common`, `nav`, `workspace`, `workflows`, `workflow-block-items`, `agent`, `projects`, `auth`, `deploy`, `models`, `trainStudio`

## 开发环境变量

通过 `.env.local` 配置（基于 `.env.local.example`）：

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `VITE_API_BASE` | `/api` | API 基础路径 |
| `VITE_USE_MOCK` | `false` | 启用 Mock API |
| `VITE_SOCKET_URL` | — | Socket.IO 服务器 URL |
| `VITE_WAVE_GITHUB_REPO` | `Ascend-Computing-Visual-Platform/WAVE-cloud` | 源码链接仓库 |
| `VITE_WAVE_GITHUB_BRANCH` | `dev` | 源码链接分支 |

## 关键架构决策

1. **懒加载**: 所有页面组件通过 `React.lazy()` 实现代码分割，`App.tsx` 中注册路由
2. **API 封装**: 所有 API 调用通过 `unwrapApi()` 统一处理响应信封，错误集中管理
3. **M3 设计系统**: 全面采用 Material Design 3 色调层级、状态层、动效令牌，无盒阴影
4. **组件库策略**: shadcn/ui 基础 + Radix UI 无样式原语 + M3 自定义主题 = 高可定制性
5. **状态管理**: Zustand 轻量 Store，每个功能模块独立，避免全局 Store 膨胀
6. **Mock 模式**: 开发时可完全脱离后端运行，通过 `VITE_USE_MOCK` 切换
7. **工作流引擎**: @xyflow/react 自定义节点/边，支持拖拽连线、JSON 编辑、历史版本

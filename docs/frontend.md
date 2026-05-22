# 前端架构（Roboflow 风格 UI）

## 技术栈

- Vite + React 19 + TypeScript
- Tailwind CSS v4（`@theme` + `tokens.css`）
- React Router 7
- `@xyflow/react`（工作流画布）
- Zustand（`chatStore` / `workflowStore`）
- Sonner（Toast）
- Vitest + jsdom（单元测试）

## 设计系统

- 令牌：[`frontend/src/styles/tokens.css`](../frontend/src/styles/tokens.css) — 品牌色、导航与表面 token
- 组件：[`frontend/src/components/ui/`](../frontend/src/components/ui/) — `Button`、`Card`、`Chip`、`Skeleton`、`PageHeader` 等
- Shell 样式常量：[`shellNavLinkClass.ts`](../frontend/src/components/shell/shellNavLinkClass.ts) — `shellNavLinkClass`、`shellMenuRowClass`、`workspaceSwitcherItemClass`
- 全局 CSS：[`index.css`](../frontend/src/index.css) — Tailwind、`workflow-*` 表面类、Font Awesome 修复；不再使用 `.btn2` / `.settings*` 遗留类
- 图标：Font Awesome 6（`@fortawesome/fontawesome-free`）
- 字体：Roboto（`@fontsource/roboto`）

## 应用壳层

[`AppLayout`](../frontend/src/components/AppLayout.tsx) + [`RoboflowNav`](../frontend/src/components/shell/RoboflowNav.tsx)：

| 组件 | 职责 |
|------|------|
| `NavLogo` | 品牌与返回 `/home` |
| `WorkspaceSwitcher` | 当前工作区切换 |
| `NavLinkItem` / `NavDropdown` | 主导航与子菜单 |
| `ActivityPanel` | 最近任务 |
| `AccountMenu` | 账户、Copilot、退出 |
| `MobileNavDrawer` | 小屏抽屉 |

- 桌面：左侧固定导航
- **全屏变体**：`/home`、`/workflows` 无顶栏、main 零 padding

## 路由（节选）

| 路径 | 页面 | 说明 |
|------|------|------|
| `/` | 重定向 | 默认 `/home` |
| `/home` | Agent 首页 | Copilot 串联入口 |
| `/workspaces` | 工作区 | 列表与设置 |
| `/workflows` | 工作流列表 | `WorkflowsListPage` |
| `/workflows/:urlSlug` | 工作流编辑器 | Chat + Canvas + Run |
| `/copilot` | Copilot | 支持 `?session=` |
| `/datasets/:id/annotate` | 标注 | 多工具画布 |
| `/train`、`/deploy` | 训练 / 部署 | — |

重页面使用 `React.lazy` + `Suspense`；工作流路由从 [`pages/Workflows/index.tsx`](../frontend/src/pages/Workflows/index.tsx) 统一导出。

## API 客户端

- `baseURL`：`import.meta.env.VITE_API_BASE ?? "/api"`
- 请求头：`localStorage` 中 `access_token` → `Authorization: Bearer`
- 401：清除 token 并跳转 `/login`
- Mock：`VITE_USE_MOCK=true` 时走 `mocks/mockApi.ts`

| 模块 | 职责 | 典型页面 |
|------|------|----------|
| `api/workflowChat.ts` | `POST /workflows/chat`、按 slug 存取 | Workflows 编辑器 |
| `api/workflows.ts` | 工作流列表 CRUD | Workflows 列表 |
| `api/workflow.ts` | 校验 | 运行侧栏 |
| `api/deploy.ts` | 推理 | Run / Preview |
| `api/copilot.ts` | Copilot SSE | Home、Copilot |

## Workflows（Solutions 布局）

```text
[IconRail] | [ChatPanel 可折叠] | [MainColumn]
                                      ├─ Preview：上传 / 运行测试
                                      └─ Editor：React Flow 画布 + Run 侧栏
```

入口：[`frontend/src/pages/Workflows/`](../frontend/src/pages/Workflows/)

### 目录结构

```text
pages/Workflows/
  index.tsx                 # 路由 barrel：列表页 + 编辑器页
  WorkflowEditorPage.tsx    # /workflows/:urlSlug 壳（Chat + MainColumn）
  WorkflowMainColumn.tsx    # Preview | Editor 切换
  list/                     # 列表卡片 / 表格 / 缩略预览
  editor/                   # ChatPanel（workflow chat）
  canvas/                   # React Flow 编辑器
    canvasContext.ts        # 画布动作 Context 类型
    WorkflowCanvasProvider.tsx
    useWorkflowCanvasActions.ts
    WorkflowCanvas.tsx      # 主画布（连线、ghost、保存）
    WorkflowCanvasToolbar.tsx
    builderAssist.ts        # Manual / Quick / Auto（localStorage）
    nodeChrome.ts           # 节点共享 class
    workflowBlockCatalog.ts
    workflowStepSchemas.ts
    workflowCanvasConnection.ts
    useWorkflowCanvasHistory.ts
    nodes/                  # Input / Output / Step / Ghost / EmptyPrompt
    edges/                  # WorkflowEdge、连线预览
    panels/
      panelLayouts.ts       # Run 侧栏宽度 + JSON 浮窗位置
      WorkflowJsonPanel.tsx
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
| [`sessionUser.ts`](../frontend/src/lib/sessionUser.ts) | 版本历史「保存者」展示名 |
| [`workflowSnapshot.ts`](../frontend/src/lib/workflowSnapshot.ts) | 画布快照导入导出 |

状态：[`workflowStore.ts`](../frontend/src/stores/workflowStore.ts)、[`chatStore.ts`](../frontend/src/stores/chatStore.ts)。

画布壳层 CSS：`.workflow-canvas-shell` 为 **横向** `flex-row`（避免 Run 侧栏挤占高度导致画布高度为 0）。

## Agent 首页（`/home`）

- 页面：[`frontend/src/pages/Home/`](../frontend/src/pages/Home/)
- 发送逻辑：[`useCopilotSend`](../frontend/src/hooks/useCopilotSend.ts)

## 开发

```bash
cd frontend
npm install
npm run dev
```

```bash
npm run build
npm run lint
```

可选 Mock：`VITE_USE_MOCK=true`。Copilot 联调见 [copilot.md](copilot.md)。

## 与学期排期

- Roboflow UI + Workflows 壳层在 **W1 提前交付**（见 [daily-schedule.md](daily-schedule.md)），不替代 **α（6/14）** 的标注联调签字。

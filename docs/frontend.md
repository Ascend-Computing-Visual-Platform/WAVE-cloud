# 前端架构（Roboflow 风格 UI）

## 技术栈

- Vite + React 19 + TypeScript
- Tailwind CSS v4（`@theme` + `tokens.css`）
- React Router 7
- `@headlessui/react`（侧栏下拉、活动、账户菜单）
- `@xyflow/react`（工作流画布）
- Zustand（workflow / chat 状态）
- Sonner（Toast）

## 设计系统

- 令牌：[`frontend/src/styles/tokens.css`](../frontend/src/styles/tokens.css) — 品牌色 `#6706ce`、`--color-purboflow-*`、导航深色背景
- 组件：[`frontend/src/components/ui/`](../frontend/src/components/ui/) — `Btn`、`Chip`、`Card`、`PageHeader`、`PageContainer`
- Roboflow 风格按钮：全局 `.btn2`（见 [`index.css`](../frontend/src/index.css)）
- 图标：Font Awesome 6（`@fortawesome/fontawesome-free`）
- 字体：Inter（`@fontsource/inter`）

## 应用壳层

[`AppLayout`](../frontend/src/components/AppLayout.tsx) + [`RoboflowNav`](../frontend/src/components/shell/RoboflowNav.tsx) 及子组件：

| 组件 | 职责 |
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

| 路径 | 页面 |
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

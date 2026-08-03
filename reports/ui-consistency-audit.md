# 前端 UI 视觉语言一致性审计报告

> 日期：2026-08-02
> 范围：`frontend/src/`（约 330 个 .tsx/.ts、16 个 .css）
> 设计基准：`src/styles/tokens.css`（M3 token）+ `src/components/ui/` 全局组件库

---

## 1. 结论摘要

项目正处于"M3 化过渡期"：`ui/` 组件库（124 文件使用）、`lib/m3Classes.ts`、`projectM3Classes.ts` 已完成 token 化，但早期迁移文件（`TrainingProgressSection`、`DatasetAnalyticsView`、`TrainStudio` 等）仍是硬编码风格，且存在旧设计系统的死类残留。**全局组件使用率很高**（裸 `input`/`select`/`textarea` 为 0），主要问题集中在：硬编码 Tailwind 默认色（406 处）、手写按钮/浮层/弹窗（~250 自定义类）、以及组件方案不一致（确认对话框双体系、警告横幅手写、Switch 零使用）。

---

## 2. 硬编码 Tailwind 颜色（406 处，54 文件）

### 2.1 gray/zinc/slate/neutral 系（71 处，12 文件）—— 高
在浅色主题下完全偏离 M3（`--surface-container-lowest` 是 `#fef7ff` 而非纯白；文本应为 `--foreground`/`--muted-foreground`）。最集中：

| 文件 | 处数 | 主要类 |
|---|---|---|
| `Projects/versions/TrainingProgressSection.tsx` | 56 | `text-gray-900/700/500/600`、`border-gray-200`、`bg-gray-50`、`bg-white` |
| `Workflows/run/WorkflowPreviewPanel.tsx` | ~8 | `bg-white`、`text-gray-400/700`、`border-[#D1D5DB]`(hex) |
| `agent/AgentUserBubble.tsx`、`AgentMarkdown.tsx` | ~6 | `border-gray-300 bg-gray-100 text-gray-900` |
| `pages/Home/HomeComposer.tsx`、`Workflows/editor/ChatComposer.tsx` | ~6 | `border-gray-200 bg-white dark:bg-background` |

### 2.2 语义色不统一（中）
- **train/valid/test 分割色**：`SplitDisplay`(yellow/sky/purple)、`RebalanceSlider`(sky/amber)、`DatasetAnalyticsView`(sky/orange)、`TrainingProgressSection`(green/red/yellow) —— 四处语义相同、色值互不一致
- **警告横幅 amber**：`AgentChatMessages`、`Copilot`、`Marketplace`、`WorkflowHistoryPanel` 等 10+ 文件手写 `amber-50/amber-800`，而 `--warning-banner-*` token 仅 `M3DialogShell` 使用
- **必填/错误**：`WorkflowStepFieldRow.tsx` 用 `pink-800`，应为 `--destructive`

### 2.3 死类（类未定义，样式不生效）—— 高
| 死类 | 位置 | 说明 |
|---|---|---|
| `btn2` | `TrainingProgressSection.tsx:278,450`、`ProjectTileMenu.tsx:114`、`FolderTileMenu.tsx:70` | src 与 dist 均无定义，按钮无样式 |
| `toggle custom-toggle-class` + `switch` | `DatasetAnalyticsView.tsx:684` | 手写损坏 switch + 硬编码 id `headlessui-switch-:r4m:` |
| `text-purboflow-700/300`、`bg-purboflow-50` | `Workflows/canvas/workflowOutputRefs.ts:102,124` | `@theme inline` 未注册 `--color-purboflow-*`，Tailwind 不生成 |
| `iconFrame text-purboflow hover:bg-tint isCircle` | `DatasetAnalyticsView.tsx:666` | 无定义 |
| `App.css` 全部 | `src/App.css` | Vite 模板残留，未被任何文件 import |

---

## 3. 裸用原生元素（未用全局组件）

### 3.1 裸 `<button>`（80 文件）
多为**合理场景**（React Flow canvas 节点、标注工具、浮层内 stopPropagation）。高价值替换：
- `TrainingProgressSection.tsx:219,222,397,400` zoom 按钮（`border-gray-200 bg-white`，同文件已有 `Button size="toolbar"` 并存）
- `WorkflowCanvasInner.tsx`、`PreviewToolbar.tsx`、`AddBlockPicker.tsx` 手写圆形图标按钮（组件库有 `ToolbarIconButton`）
- `BatchImagePreviewLightbox.tsx` 关闭/删除按钮 `bg-red-500`

### 3.2 `role="dialog"`（5 处）
- `WorkflowJsonPanel`/`WorkflowHistoryPanel`/`WorkflowJsonInspectorPanel`：画布内可拖拽浮层，**合理自定义**，建议仅补焦点管理
- `ProjectTemplateInlineCopilot.tsx:241`：模板编辑器浮动 Copilot
- `BatchImagePreviewLightbox.tsx:41`：标准全屏灯箱，**应改用 `ui/dialog`**（中）

### 3.3 手写浮层
- `AgentChatHistory.tsx:189` 手写移动端抽屉背板（中）
- `TrainingPipelineNode.tsx:302` 手写下拉浮层（未用 Popover）

### 3.4 原生表单控件
- 原生 `<select>`：`Copilot/index.tsx`(4)、`WorkspaceApiKeysTab.tsx:392`、`TrainBlockNode.tsx:108`（组件库有 Select/M3Select，中）
- 原生 `<input type=checkbox>`：`WorkspaceApiKeysTab.tsx:422`、`ProjectTile.tsx:162`（低）
- **`ui/switch` 组件存在但零使用**，唯一手写 `role="switch"` 是坏的（高）

---

## 4. 组件方案不一致（双体系）

| 场景 | 方案 A | 方案 B | 严重度 |
|---|---|---|---|
| 危险操作确认 | `AlertDialog`(10 文件) | `M3ConfirmDialog`(6 文件) | **高**（双视觉体系） |
| Switch | `ui/switch`（0 使用） | 手写 `role=switch`（1 处坏） | 高 |
| 警告横幅 | `--warning-banner-*` token | 手写 amber（10+ 文件） | 高 |
| Tooltip | `ui/tooltip`（4 文件） | `title=` 属性（81 文件） | 中 |
| 确认框 | M3DialogShell | 手写 `m3-*` 类（annotate board） | 中 |
| 必填/错误色 | `--destructive` | `pink-800` | 中 |

---

## 5. 本次已实施修复

| # | 项 | 状态 |
|---|---|---|
| 1 | `TrainingProgressSection.tsx` 56 处 gray/white 硬编码 → `text-foreground`/`text-muted-foreground`/`border-border`/`bg-card`/`bg-muted`；MetricBar 默认色 → `--primary`；chartColors hex → 从 CSS token 解析（跟随主题） | ✅ |
| 2 | 死类清理：`btn2`（`TrainingProgressSection`/`ProjectTileMenu`/`FolderTileMenu`）→ 删死类 + 升级按钮改 `Button`；损坏 switch（`DatasetAnalyticsView` 无 state 无样式）→ 删除 | ✅ |
| 3 | purboflow 死类：`@theme inline` 注册 `--color-purboflow-50~950`（映射品牌紫 `--color-brand`），`text-purboflow-*`/`bg-purboflow-*` 生效，同时修复 index.css 无效变量引用 | ✅ |
| 4 | `HomeComposer`/`ChatComposer` 输入框 `border-gray-200 bg-white focus-within:border-purple-300` → `border-[var(--outline-variant)] bg-card focus-within:border-primary`（去除重复 dark 覆盖） | ✅ |
| 5 | `WorkflowPreviewPanel.tsx` `bg-white`/`text-gray-*`/`border-[#D1D5DB]`/`bg-violet-600` → `bg-card`/`bg-muted`/`text-muted-foreground`/`--color-brand` | ✅ |
| 6 | `Copilot` 原生 `<select>` → `M3Select`：**已回滚**——测试依赖 native select 的 `toHaveValue`/label 关联（且原生 select 已用 `border-input bg-background` token，视觉本就统一），替换会破坏 3 个测试。保留现状 | ⏸ 回滚 |

## 6. 后续建议（未在本次范围内）

- **确认对话框收敛**：`AlertDialog` ↔ `M3ConfirmDialog` 二选一，统一到 M3 体系（中风险，涉及交互一致性）
- **警告横幅组件化**：抽 `WarningBanner` 组件复用 `--warning-banner-*` token，替换 10+ 文件手写 amber（中风险高收益）
- **train/valid/test 分割色**：抽统一 token `--split-train/valid/test`，消除 SplitDisplay/RebalanceSlider/DatasetAnalyticsView 色值漂移
- **灯箱**：`BatchImagePreviewLightbox` 换 `ui/dialog`（保留 createPortal）
- **画布浮层**：`WorkflowJsonPanel` 等补焦点管理（Esc 关闭、焦点 trap），不强套 Dialog
- **硬编码 hex 装饰色**（`index.css` `#3b82f6` 等、`add-block-picker.css`/`workflow-step-node.css` 类别色）：画布功能色深度耦合，需全画布回归后处理
- **删除 `App.css`** Vite 残留

# WAVE-cloud 前端 UI 规范

基于 **Material Design 3** + **shadcn/ui**（Radix + Tailwind CSS 4）。实现以 [`frontend/src/styles/tokens.css`](../frontend/src/styles/tokens.css) 与 [`frontend/src/index.css`](../frontend/src/index.css) 为准。

---

## 1. 核心设计规律

### 1.1 层次：用颜色明暗，不用阴影

| 原则 | 做法 |
|------|------|
| **禁止**用 `box-shadow` / elevation 区分列表、菜单、卡片层级 | 全局 `--elevation-*`、`--shadow-*` 均为 `none` |
| **用 Surface 阶梯**表达「底 → 浮层 → 选中」 | 见下表 |
| **激活态**比周围更亮/更饱和（浅色主题）或更深（深色主题） | 列表项、侧栏项、工作区选中行统一语义 |

**Surface 阶梯（由低到高对比度）**

| 层级 | 变量 | 典型用途 |
|------|------|----------|
| 页面底 | `--background` | 主内容区 |
| 低容器 | `--sidebar`、`--card` | Navigation Rail、卡片底 |
| 中容器 | `--surface-container-high` | 次要面板 |
| 高容器 | `--menu-list-surface` | 弹出列表容器（浅 `#e6e0e9` / 深 `#48464c`） |
| 列表项默认 | `--menu-list-item-fg` | 未选中药丸文案/图标 |
| 列表项悬停 | `--menu-list-item-hover-bg` / `-fg` | 悬停反馈 |
| 选中 / 激活 | `--menu-list-item-active-bg` / `-fg` | 当前路由、选中工作区 |
| 悬停 | `--state-hover` | 未选中项的短暂反馈 |
| 按下 | `--state-pressed` | `:active` |

列表容器（`.menu-container`）使用 `--menu-surface`，比侧栏 `--sidebar` 略亮一层；**不**加边框阴影。

### 1.2 形状：药丸（Pill）

| 元素 | 圆角 |
|------|------|
| 主按钮、图标按钮、Chip | `rounded-full` / `--radius-full` |
| 侧栏导航链接 | `rounded-full`（[`shellNavLinkClass`](../frontend/src/components/shell/shellNavLinkClass.ts)） |
| 弹出菜单项 `.menu-item` | `border-radius: var(--radius-full)` |
| 工作区切换列表项 | `rounded-full` |
| 菜单外框 `.menu-container` | `--radius-md`（12px 圆角矩形面板，内项为药丸） |
| 对话框 / Sheet | `--radius-xl` |

**规律**：可点击的**单行导航/列表动作**一律药丸（`--menu-list-item-radius` = `--radius-full`，与 Button 相同）；**整块浮层面板**用 `--radius-lg`。

### 1.3 交互：State layer

- 悬停 / 聚焦：`--state-hover`（主色 8% 混合透明）
- 按下：`--state-pressed`
- 禁用：`opacity: 0.38` + `pointer-events: none`
- 危险项：文字 `--destructive`，悬停 `destructive` 10% 混合底

过渡：`background-color`、`color`，约 `200ms`，缓动 `cubic-bezier(0.2, 0, 0, 1)`。

页面级壳层与列表可使用 **framer-motion** 做透明度 / 小幅位移（见 `lib/motion.ts`），仍禁止 `box-shadow` elevation；须尊重系统「减少动态效果」。

### 1.3.1 动画组件（`components/ui/motion/`）

统一从 `@/components/ui/motion` 导入可复用 M3 动效：

| 组件 | 用途 |
|------|------|
| `MotionRipple` | 点击水波纹（`Button`、侧栏导航项默认启用） |
| `MotionPressable` | 可点击容器：Ripple + 按压缩放 |
| `MotionFade` / `MotionSlide` | 内容入场（替代手写 `animate-in` / 错误类名 `animate-fade-in`） |
| `MotionCollapse` | 高度展开/收起 |
| `PageTransition` / `StaggerList` | 路由切换、列表交错入场 |
| `motionOverlayContent` 等常量 | Dialog / Popover 浮层类名（自 `lib/motionClasses` re-export） |

**Design tokens**（`styles/tokens.css`）：`--motion-duration-short`（200ms）、`--motion-duration-medium`（300ms）、`--motion-easing-standard`、`--motion-ripple-opacity`。

**默认策略**：`Button`（非 `link` / 非 `asChild`）与 Shell 药丸导航项启用 Ripple；`useMotionEnabled()` / `prefers-reduced-motion` 时自动降级为静态渲染。

**页面迁移对照**（Phase 2，按需替换）：

- 列表卡片 → `StaggerList` + `MotionPressable`
- 手写 `transition-colors` 可点击块 → `Card interactive` 或 `MotionPressable`
- `motionEnterFromBottom` 类名 → `<MotionSlide direction="bottom">`

请统一从 `@/components/ui/motion` 导入（`PageTransition`、`StaggerList` 等）。

### 1.4 字体与色

- 字体：**Roboto**（`@fontsource/roboto` 400/500/700）
- 品牌种子色：`#6706ce` → `--primary`
- 文案：优先 `text-foreground`、`text-muted-foreground`；避免硬编码 `text-gray-*`
- 图标：侧栏用 `far`；弹出菜单内用 Solid（[`shellMenuIcon`](../frontend/src/components/shell/shellNavLinkClass.ts)）

---

## 2. 列表与弹出菜单

### 2.1 DOM 结构（扁平，无多余嵌套）

```html
<div class="menu-container menu-container--wide flex flex-col">
  <header class="… border-b shrink-0">标题</header>
  <div class="menu-container__body flex flex-col px-2 py-1">
    <a role="menuitem" class="… rounded-full …">
      <i class="fa-fw"></i>
      <span class="truncate">文案</span>
    </a>
  </div>
</div>
```

实现入口：

- 侧栏子菜单 / 账户：[`ShellMenuPanel`](../frontend/src/components/shell/ShellMenuPanel.tsx)（`flex` 列、无滚动条）+ `ShellMenuPanelHeader` + `ShellMenuScroll`（`menu-container__body`）
- 单行列表项：[`ShellListMenuItem`](../frontend/src/components/shell/ShellListMenuItem.tsx)（`role="menuitem"`，无 Radix Item 包裹）
- 多行工作区项：[`workspaceSwitcherItemClass`](../frontend/src/components/shell/shellNavLinkClass.ts)
- 页面内小菜单：`ShellMenuPanel` `variant="compact"`；行级 ⋯ 统一 [`RowOverflowMenu`](../frontend/src/components/shell/RowOverflowMenu.tsx)（样式常量见 [`rowMenuPanelClass.ts`](../frontend/src/components/shell/rowMenuPanelClass.ts)，满足 Fast Refresh 单组件导出）。用于视觉事件用例、工作流卡片、对话列表等。

### 2.2 页面级 Tab（非 Radix Tabs）

复杂业务页可在模块内复用 M3 模式，避免 elevation：

| 模式 | 实现 | 示例 |
|------|------|------|
| 线型导航 Tab | 底边 `after:` 指示条 + `text-primary` | [`LineTabs`](../frontend/src/components/ui/line-tabs/LineTabs.tsx) `variant="underline"`；Vision Events 经 [`VisionEventsTabs`](../frontend/src/pages/VisionEvents/VisionEventsM3.tsx) |
| 分段 Tab | `surface-container-highest` 轨道 + 选中项 `bg-card` | `LineTabs` `variant="segmented"`（工作流 / API / 边缘接入） |
| 图标空状态 | 圆形容器 + 标题/说明/操作 | [`EmptyStateHero`](../frontend/src/components/ui/empty-state/EmptyStateHero.tsx)（搜索 Tab 等）；简单虚线框仍用 [`EmptyState`](../frontend/src/components/ui/empty-state/EmptyState.tsx) |

排版与表面 class 常量：[`visionEventsUiClasses.ts`](../frontend/src/pages/VisionEvents/visionEventsUiClasses.ts)（`ve` 对象；`--outline-variant`、`--surface-container-*`、`--radius-*`，无 shadow）。

### 2.3 列表项状态（颜色）

| 状态 | 背景 | 文字 |
|------|------|------|
| 默认 | 透明 | `--menu-list-item-fg` |
| 悬停 | `--menu-list-item-hover-bg` | `--menu-list-item-hover-fg` |
| 激活 / 当前路由 | `--menu-list-item-active-bg` | `--menu-list-item-active-fg` |
| 按下 | `--menu-list-item-pressed-bg` | — |

浅色 / 深色由 `html.dark` 切换 `tokens.css` 中对应变量；账户菜单内「外观」分段控件与列表项共用同一套令牌。

Radix 的 `data-highlighted` 在父级 `.shell-menu-dropdown-item` 上，样式见 `index.css` 后代选择器。

### 2.4 侧栏 Navigation Rail

- 组件：[`ShellNav`](../frontend/src/components/shell/ShellNav.tsx)、[`ShellNavLinks`](../frontend/src/components/shell/ShellNavLinks.tsx)、[`ShellNavLinkItem`](../frontend/src/components/shell/ShellNavLinkItem.tsx)、[`ShellNavMenuItem`](../frontend/src/components/shell/ShellNavMenuItem.tsx)、[`ShellNavSectionLabel`](../frontend/src/components/shell/ShellNavSectionLabel.tsx)
- 样式：[`styles/shell-nav.css`](../frontend/src/styles/shell-nav.css)（`.shell-nav`、`data-collapsed`、`.menu-container`）
- 宽度：展开 **200px**、坍缩 **52px**（CSS 变量 + `data-collapsed`，[`shellNavStore`](../frontend/src/stores/shellNavStore.ts) 同步布尔态）
- 分区标题：`.shell-nav-section-label` 在坍缩时 `display: none`
- Rail 辅助：[`ShellNavRailUi`](../frontend/src/components/shell/ShellNavRailUi.tsx)（`ShellNavTooltip`、`ShellNavCollapseToggle`）
- 行内结构：图标 + `shell-nav-item-label`（勿给尾部 chevron 加 `flex-1`，用 `shellNavTrailingIconClass`）
- 底：`bg-sidebar`；选中：`bg-sidebar-accent` + `text-sidebar-accent-foreground`（与 `--secondary` 同系药丸）
- 子菜单/账户下拉：[`ShellMenuPanel`](../frontend/src/components/shell/ShellMenuPanel.tsx) `menu-container--shell` 与侧栏同色（`bg-sidebar`）；小屏 `side=bottom`、面板宽 `min(20rem, 100vw-2rem)`
- 移动端：[`MobileNavDrawer`](../frontend/src/components/shell/MobileNavDrawer.tsx)；工作区 [`WorkspaceSwitcherPanel`](../frontend/src/components/shell/WorkspaceSwitcherPanel.tsx) 内联展开；Logo 用 `.shell-mobile-drawer`（Sheet Portal 不在 `.shell-nav` 内）

---

## 3. 按钮（M3 × shadcn）

[`button-variants.ts`](../frontend/src/components/ui/button/button-variants.ts)：`rounded-full`，`shadow-none`。

| `variant` | M3 形态 |
|-----------|---------|
| `default` | Filled |
| `secondary` / `tonal` | Filled tonal |
| `outline` | Outlined |
| `ghost` | Text |
| `destructive` | Error filled |

| `size` | 用途 |
|--------|------|
| `toolbar` | 工具栏 / 页顶操作（`h-9`；勿再叠 `rounded-full` / `shadow-none`） |

遗留 [`Btn.tsx`](../frontend/src/components/ui/Btn.tsx)：`primary`→`default`，`secondary`→`outline`，`ghost`→`ghost`。

---

## 4. 组件映射

| 用途 | 路径 |
|------|------|
| 按钮 | `@/components/ui/button`（`size="toolbar"` 用于工具栏） |
| 卡片 | `@/components/ui/card`（无阴影，靠 `bg-card` + `border-border`） |
| 共享 M3 表面/排版 | `@/lib/m3SurfaceClasses`（`m3`）；域模块 `pe` / `ve` spread 后扩展 |
| M3 Select | `@/components/ui/select`（`M3Select`）+ `@/lib/m3SelectClasses` |
| 表单输入 | `Input` `variant="outlined"`（[`m3InputClasses`](../frontend/src/lib/m3InputClasses.ts)）；`Textarea`；裸 `Select` 或 `M3Select` |
| 弹层 | `Dialog` / `Sheet` / `DropdownMenu`（无阴影；列表用 `.menu-container`） |
| 行溢出菜单 | `RowOverflowMenu` + `rowMenuPanelClass` |
| 页面 Tab | `LineTabs`（underline / segmented） |
| 插图空状态 | `EmptyStateHero` |
| 通知 | `sonner` |

### 4.1 MUI X 风格（无 `@mui` 依赖）

MD3 未覆盖的**数据密集组件**采用与 [@mui/x](https://mui.com/x/) 对齐的 **API 命名与组合方式**，实现仍为 Radix + Tailwind + 项目令牌（见 [`m3DataGridClasses.ts`](../frontend/src/lib/m3DataGridClasses.ts)）。

| 能力 | 导入路径 | 对齐的 MUI X 概念 |
|------|----------|-------------------|
| 数据表格 | `@/components/ui/datagrid` | `DataGrid`、`GridColDef`、`renderCell`、`pagination` |
| 树形列表 | `@/components/ui/treeview` | `SimpleTreeView` / `TreeViewBaseItem` |
| 虚拟滚动 | `@/components/ui/virtualizer` | 固定行高列表/网格窗口化 |
| 图表 | `@/components/ui/charts` | `LineChart` / `BarChart` / `PieChart` + `dataset` / `series` |
| 日期 | `@/components/ui/datepicker` | `DatePicker` / `DateRangePicker` |

**DataGrid 示例**（列定义与官方相同思路，样式走 M3 surface）：

```tsx
const columns: GridColDef<Row>[] = [
  { field: "name", headerName: "名称", flex: 1 },
  { field: "updated_at", headerName: "更新", width: 160, valueFormatter: (v) => formatTime(String(v)) },
  { field: "id", type: "actions", width: 48, renderCell: ({ row }) => <RowMenu row={row} /> },
];

<DataGrid rows={rows} columns={columns} getRowId={(r) => r.id} onRowClick={({ row }) => open(row)} />
```

仍使用 `table.tsx` 仅作 DataGrid 内部实现；页面列表应优先 `DataGrid`，避免手写 `<table>`。

添加 shadcn 组件：

```bash
cd frontend && npx shadcn@latest add <name> -y
```

---

## 5. 禁止与例外

**禁止（列表 / 导航 / 壳层）**

- `box-shadow`、`shadow-md` 等 elevation 类
- 用灰色描边堆叠模拟「浮起」
- 列表项用小圆角矩形（应用药丸）

**例外**

- `@xyflow/react` 工作流画布节点内部 UI 可保持独立样式，不强制本规范。
- **CodeMirror 嵌入**（如 `WorkflowJsonPanel`）：滚动条可在组件 CSS 内单独定制（见 [`workflow-json-panel.css`](../frontend/src/pages/Workflows/canvas/panels/workflow-json-panel.css)），仍避免 elevation 阴影。

---

## 6. 滚动条（非 elevation 例外）

列表 / 面板可用**细滚动条**替代系统默认样式，仍不使用阴影：

| 场景 | 类名 / 选择器 | 说明 |
|------|----------------|------|
| Preview 输入列表 | `.workflow-preview-scroll`（[`index.css`](../frontend/src/index.css)） | 6px、圆角 track/thumb；hover 加深 |
| Workflow JSON 编辑器 | `.workflow-json-panel .cm-scroller`（[`workflow-json-panel.css`](../frontend/src/pages/Workflows/canvas/panels/workflow-json-panel.css)） | 透明 track、半透明 thumb；`scrollbar-width: thin`；随 `useResolvedTheme` 深浅色 |
| 项目模板 XML 编辑器 | `.project-template-editor .cm-scroller`（[`project-template-editor.css`](../frontend/src/pages/Projects/project-template-editor.css)） | 与 JSON 面板同风格的细滚动条 |
| Toast（Sonner） | [`ThemedToaster`](../frontend/src/components/ThemedToaster.tsx) | 随 `light` / `dark` 切换，无 elevation 阴影 |
| 隐藏滚动条 | `.scrollbar-hidden` | 侧栏步骤面板等 |

**CodeMirror gutter 注意**：勿用 `min-height: 0 !important` 覆盖 `.cm-gutters`，否则行号 gutter 高度与文档不同步，滚动后行号缺失。

---

## 7. 验收清单

- [ ] 弹出列表、工作区菜单无阴影，容器比侧栏略亮/略深一层
- [ ] 列表项与侧栏链接为药丸形；激活项为 `secondary` 容器色
- [ ] 主按钮 `rounded-full`，无 shadow
- [ ] 全局 Roboto；语义色 token，无随意 `gray-*`
- [ ] `npm run build` 通过

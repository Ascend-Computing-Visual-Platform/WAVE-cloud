# WAVE-cloud 前端 UI 规范

> **设计规范，不是功能完成度清单**：本文描述前端视觉、布局和交互约定。页面是否存在以 `frontend/src/App.tsx` 为准，功能是否真实闭环以 [project-progress.md](project-progress.md) 和对应测试/执行实现为准。

WAVE-cloud 前端采用 Material Design 3 语义、shadcn/ui（Radix）和 Tailwind CSS 4。实现以以下文件为最终依据：

- `frontend/src/styles/tokens.css`
- `frontend/src/index.css`
- `frontend/src/styles/shell-nav.css`
- `frontend/src/lib/m3Classes.ts`
- `frontend/src/components/ui/`

`m3Classes.ts` 是全局样式常量的唯一来源。除下述类外，`m3.card`、`m3.panel`、`m3Grid`、`m3Segmented*`、`m3Select*` 均定义于此。新增跨页样式惯例时优先在此沉淀为常量，而非在各页面重复内联。

本文维护跨页面的视觉和交互约定，不重复记录单个业务页面的内部结构。

## 1. 核心原则

### 1.1 用 tonal surface 表达层级

列表、菜单、卡片和壳层不使用 `box-shadow` 模拟 elevation。层级主要由 Surface 颜色和状态层表达。

| 层级 | 变量 | 浅色值 | 用途 |
|---|---|---|---|
| 0 (最深) | `--surface-container-lowest` | `#fef7ff` | 页面底色、`--background` |
| 1 | `--surface-container-low` | `#f7f2fa` | 侧边栏、`--sidebar`、`--card` |
| 2 | `--surface-container` | `#f3edf7` | 卡片、面板 |
| 3 | `--surface-container-high` | `#ece6f0` | 工具栏、次级面板 |
| 4 | `--surface-container-highest` | `#e6e0e9` | 弹出菜单、Dialog、Popover |

暗色模式底层加深为 `#141218`，形成 5 级清晰可辨的色调层。

```css
--elevation-1: none;
--elevation-2: none;
--elevation-3: none;
--shadow-card: none;
```

边框仅用于输入框、分隔线、表格结构或必要的可访问性轮廓，不应用于堆叠 Surface 模拟浮起。Surface 之间的区隔通过背景色差异自然形成。

**分隔线：** 结构需要时使用 `--divider` token（`color-mix(40% outline, transparent)`），而非完整 `--border`。

### 1.2 形状

| 元素 | 约定 |
|---|---|
| 主按钮、输入框、Chip、单行操作 | `rounded-full` / `--radius-full` |
| 卡片、面板 | `rounded-xl`（12px） |
| 菜单外框 | `rounded-xl` |
| Dialog / Sheet | `--radius-xl`（28px） |
| 侧栏导航项、菜单项 | 药丸形 |
| 工作流节点 | 可保留模块独立形态 |

跨页按钮和列表项不要重复叠加圆角、阴影和高度类；优先使用已有 variant 和 size。

### 1.3 状态层

| 状态 | Token / 行为 |
|---|---|
| Hover | `--state-hover`，主色约 8%（暗色 10%） |
| Focus | `--state-focus` |
| Pressed | `--state-pressed` |
| Active | `--state-active` 或对应 active token |
| Disabled | 降低透明度并禁用指针事件 |
| Destructive | `--destructive` 与派生交互色 |

基础颜色过渡使用 `--motion-duration-short` 和 `--motion-easing-standard`。

## 2. 页面布局标准

### 2.1 容器

所有列表/详情页统一使用以下容器规范：

```css
mx-auto max-w-7xl px-4 py-6 md:px-8
```

区块垂直间距统一为 `gap-8`（32px）。

### 2.2 标题层级

| 层级 | 类名 |
|---|---|
| 页面标题 h1 | `text-2xl font-semibold tracking-tight text-foreground` |
| 页面副标题 | `mt-1 max-w-2xl text-sm text-muted-foreground` |
| 区块标题 h2 | `text-base font-semibold text-foreground` |
| 计数/统计 | `text-xs text-muted-foreground`（h2 同行右侧） |

### 2.3 卡片标准

所有卡片统一使用：

```
rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none p-5
```

**全局常量**：`m3Classes.ts` 提供 `cardClass`（含 `p-5 shadow-none`）、`cardHoverClass`（`hover:border-white/[0.12]`）、`m3.card`（`overflow-hidden` 无 padding 变体）。页面新卡片应直接复用这些常量，不再内联拼写。

卡片内图片/图标容器：`bg-primary/10 text-primary rounded-lg`。统一使用全局 `iconFrameClass(variant, size)`：

| variant | size | 类 |
|---|---|---|
| `accent` | `md` | `size-10 rounded-full bg-primary/10 text-primary` |
| `neutral` | `md` | `size-10 rounded-full bg-[var(--surface-container-high)]` |
| `destructive` | `md` | `size-10 rounded-full bg-destructive/10 text-destructive` |

size 支持 `sm`(8) / `md`(10) / `lg`(12)。

### 2.4 Tab 切换

页面级分类切换一律使用 Pill Tab（药丸形），不得使用下划线式 LineTabs 作为主 Tab：

```
rounded-full px-4 py-2 text-sm font-medium
  选中: bg-primary text-primary-foreground
  未选中: bg-[var(--surface-container)] text-muted-foreground
         hover: bg-[var(--state-hover)] hover:text-foreground
```

### 2.5 空状态

统一使用居中卡片式空状态：

```
rounded-xl border border-dashed border-white/[0.08] bg-[var(--surface-container)]/40 px-6 py-12
  图标: size-12 rounded-full bg-primary/10 text-primary/60
  标题: text-sm font-medium text-foreground
  提示: text-xs text-muted-foreground
  操作按钮: mt-2
```

**全局常量**：`m3Classes.ts` 的 `emptyStateClass` 已封装上述容器（虚线边框）。简单空状态优先使用 `EmptyState` 组件，插图空状态使用 `EmptyStateHero`，不再手写内联空态容器。

### 2.6 状态徽章

状态徽章统一使用 `m3Classes.ts` 的 `statusBadgeClass(tone)`：

```
rounded-full px-2.5 py-0.5 text-[11px] font-medium
```

| tone | 着色 |
|---|---|
| `primary` | `bg-primary/10 text-primary` |
| `neutral` | `bg-[var(--surface-container-high)] text-muted-foreground` |
| `amber` | `bg-amber-500/15 text-amber-400` |
| `blue` | `bg-blue-500/15 text-blue-400` |
| `emerald` | `bg-emerald-500/15 text-emerald-400` |
| `destructive` | `bg-destructive/10 text-destructive` |

禁止使用 `bg-*-50/100 text-*-700/800` 旧式配色（如 `bg-amber-100 text-amber-800`、`bg-blue-50 text-blue-800`）——这些在暗色下需额外 dark: 覆盖且易遗漏。

### 2.7 危险区（Danger Zone）

删除/高危操作区块统一：

- 小节标签：`dangerZoneHeadingClass` = `text-xs font-semibold uppercase tracking-wide text-destructive`
- 容器：`dangerZoneCardClass` = `rounded-xl border-2 border-destructive/20 bg-destructive/5 p-5`
- 危险描边按钮：`destructiveOutlineButtonClass` = `border-destructive/35 text-destructive hover:bg-destructive/10 hover:text-destructive`

### 2.8 区块标题

区块标题统一使用 `sectionTitleClass` = `text-base font-semibold text-foreground`。

### 2.6 搜索和 CTA 布局

Header 右侧操作区从左到右依次排列：搜索框 → 次要 CTA → 主要 CTA。

搜索框内嵌放大镜图标（`absolute left-3`），高度 `h-9`，宽度 `w-44`，使用 `bg-surface-container` + `border-outline-variant`。

## 3. 动效

### 3.1 Token

当前 `tokens.css` 定义：

| Token | 当前值 |
|---|---|
| `--motion-duration-short` | `200ms` |
| `--motion-duration-medium` | `400ms` |
| `--motion-easing-standard` | `cubic-bezier(0.2, 0, 0, 1)` |
| `--motion-ripple-opacity` | `0.16` |

不得在文档或组件中另行假定 `--motion-duration-medium=300ms`。

### 3.2 动画体系

| 类名 | 用途 |
|---|---|
| `motionOverlayBackdrop` | Dialog/Sheet 遮罩淡入淡出 |
| `motionOverlayContent` | Popover/Dropdown/Select/Tooltip 浮层滑入 |
| `motionDialogContent` | Dialog 居中弹窗滑入 |
| `motionSheetContent` | Sheet 小位移滑入（配置面板） |
| `motionDrawerSheet` | Sheet 全幅滑入（导航抽屉） |

所有动画使用 Radix 的 `data-[state=open]` / `data-[state=closed]` 属性控制，不得使用 `data-open` 或 `data-closed`（这些属性 Radix 不设置，动画不会生效）。

### 3.3 共享组件

统一从 `@/components/ui/motion` 导入：

| 组件 | 用途 |
|---|---|
| `MotionRipple` | 点击水波纹 |
| `MotionPressable` | Ripple 与按压反馈 |
| `MotionFade` / `MotionSlide` | 内容入场 |
| `MotionCollapse` | 展开和收起 |
| `PageTransition` | 路由内容切换 |
| `StaggerList` | 列表交错入场 |

必须尊重 `prefers-reduced-motion`。减少动态效果时，应退化为静态渲染或零时长过渡，不能阻塞操作。

## 4. 字体、颜色和图标

- 字体：Roboto 400 / 500 / 700。
- 品牌种子色：`#6706ce`，映射到 `--primary`。
- 文案优先使用 `text-foreground`、`text-muted-foreground` 等语义色。
- 禁止新增长期存在的 `text-gray-*`、`bg-white`、`border-gray-*` 等主题不感知硬编码。
- 壳层图标继续使用当前 Font Awesome 约定；新页面需优先复用已有图标封装。
- 深色模式由 `html.dark` 和 `.dark` token 切换，不依赖系统媒体查询直接覆盖业务组件。

## 5. Navigation Rail 与菜单

### 5.1 关键实现

| 路径 | 用途 |
|---|---|
| `frontend/src/components/shell/ShellNav.tsx` | 主导航 Rail |
| `frontend/src/components/shell/ShellNavLinks.tsx` | 数据驱动导航链接 |
| `frontend/src/components/shell/ShellNavLinkItem.tsx` | 普通链接项 |
| `frontend/src/components/shell/ShellNavMenuItem.tsx` | 带子菜单的导航项 |
| `frontend/src/components/shell/ShellMenuPanel.tsx` | 下拉和弹出菜单容器 |
| `frontend/src/components/shell/MobileNavDrawer.tsx` | 移动端导航抽屉 |
| `frontend/src/stores/shellNavStore.ts` | 展开、坍缩和自动坍缩状态 |

Rail 当前宽度：

- 展开：200px。
- 坍缩：52px。

项目页和工作区设置页出现第二列侧栏时，可以自动坍缩主 Rail。

### 5.2 导航项规则

顶层导航项有子项时使用 `ShellNavMenuItem`（弹出菜单）；无子项时使用 `ShellNavLinkItem`（直接链接）。避免将所有导航项做成弹出菜单。

### 5.3 菜单结构

菜单容器使用 `menu-container` Surface；单行操作使用药丸形列表项。推荐结构：

```html
<div class="menu-container flex flex-col">
  <header>标题</header>
  <div class="menu-container__body">
    <a role="menuitem" class="rounded-full">
      <i class="fa-fw"></i>
      <span class="truncate">文案</span>
    </a>
  </div>
</div>
```

行级"更多"操作统一使用 `RowOverflowMenu`，不要在页面中重复拼装 DropdownMenu 样式。

## 6. 按钮和表单

### 6.1 Button

统一使用 `@/components/ui/button`。

| Variant | M3 形态 |
|---|---|
| `default` | Filled |
| `secondary` / `tonal` | Filled tonal |
| `outline` | Outlined |
| `ghost` | Text |
| `destructive` | Error filled |

工具栏按钮使用 `size="toolbar"`。旧 `Btn.tsx` 已移除，不应恢复第二套按钮系统。

### 6.2 表单

- 输入框优先使用 `Input variant="outlined"`。
- 多行文本使用 `Textarea`。
- 下拉选择优先使用 `M3Select` 或已存在的 Radix Select 封装。
- 移动端文本输入保持至少 16px，避免 iOS 自动缩放。
- 错误、帮助文本和禁用状态必须使用语义 token。

### 6.3 输入框样式规范

所有表单输入框使用 M3 药丸形标准：

```
rounded-[var(--radius-full)] border border-[var(--outline-variant)]
bg-background px-4 py-2 text-foreground
focus:border-2 focus:border-primary
placeholder:text-muted-foreground
disabled:opacity-50
```

训练工作室等特殊页面的输入框可与全局标准形状保持一致（`rounded-full`）。

## 7. 弹出层 (Overlay) 组件

### 7.1 DropdownMenu

- 背景：`bg-[var(--surface-container-highest)]`
- 圆角：`rounded-xl`
- 阴影：`shadow-lg`
- 动画：`motionOverlayContent`

### 7.2 Popover / Select

- 背景：`bg-[var(--surface-container-highest)]`
- 圆角：`rounded-[var(--radius-lg)]`
- 阴影：`shadow-none`
- 动画：`motionOverlayContent`

### 7.3 Dialog / Sheet

- Sheet 面板：`variant="panel"`（配置面板）或 `variant="drawer"`（导航抽屉）
- 关闭按钮：左上角 `top-3 left-3`，或嵌入 SheetHeader 标题同行
- Sheet 标题：`text-base font-semibold`

## 8. 页面级 Tab 与空状态

| 用途 | 组件 |
|---|---|
| 药丸型 Tab（推荐） | Pill Tab（`rounded-full` 直接实现） |
| 线型 Tab（仅子导航） | `LineTabs variant="underline"` |
| 插图空状态 | `EmptyStateHero` |
| 简单空状态 | `EmptyState` |
| 通知 | Sonner / `ThemedToaster` |

业务模块不得各自重新实现一套 Tab、Toast 或空状态视觉规则。

## 8.1 全局样式常量清单（`src/lib/m3Classes.ts`）

以下跨页惯例已沉淀为全局常量，页面代码应复用而非内联拼写：

| 常量 | 值 | 用途 |
|---|---|---|
| `cardClass` | `rounded-xl border-white/[0.06] bg-surface-container p-5 shadow-none` | 标准卡片（带 padding） |
| `cardHoverClass` | `transition-colors hover:border-white/[0.12]` | 卡片悬浮态 |
| `m3.card` | 同上但含 `overflow-hidden` 无 padding | 需要裁切的卡片 |
| `iconFrameClass(variant, size)` | `size-8/10/12 rounded-full bg-primary/10 \| surface-container-high \| destructive/10` | 图标框 |
| `statusBadgeClass(tone)` | `rounded-full px-2.5 py-0.5 text-[11px] font-medium` + 6 色 tone | 状态徽章 |
| `emptyStateClass` | 虚线边框空态容器 | 空状态容器 |
| `dangerZoneCardClass` / `dangerZoneHeadingClass` | 危险区卡片 / 标签 | Danger Zone |
| `destructiveOutlineButtonClass` | 危险描边按钮 | 危险按钮 |
| `sectionTitleClass` | 区块标题 | 区块头部 |
| `m3SegmentedTrack/Item/ItemActiveClassName` | 分段控件 | 分段切换 |
| `m3SelectTrigger/Content/Item/Compact/ChevronClassName` | Select 部件 | 下拉 |
| `m3Grid` | DataGrid 全套类 | 表格 |
| `m3ToolbarInputClassName` | 工具栏输入框 | 搜索等 |
| `m3ButtonControlShellClassName` | Outlined 控件壳 | Select/按钮共用 |

## 9. 数据密集组件

项目未引入 `@mui`，但部分 API 命名参考 MUI X：

| 能力 | 导入路径 |
|---|---|
| 数据表格（推荐） | `@/components/ui/table`（`DataTable` / `Table` / `TableContainer`） |
| 图表 | `@/components/ui/charts` |
| 日期选择 | `@/components/ui/datepicker` |

页面列表统一使用 `DataTable`（声明式列 + 内置 loading/空态/卡片容器）；简单静态表格使用 `Table` + `TableContainer`。裸 `<table>` 仅作底层实现，不在页面中出现。

`TableContainer` / `DataTable` 外框统一为 `rounded-xl border-white/[0.06] bg-[var(--surface-container)]`，表头背景 `bg-[var(--surface-container-high)]`，行分隔线 `border-[var(--divider)]`。

## 10. 滚动条和嵌入式编辑器

允许为长列表和编辑器使用细滚动条，但仍不能借助阴影表达层级。

| 场景 | 实现 |
|---|---|
| 工作流 Preview | `.workflow-preview-scroll` |
| Workflow JSON | `workflow-json-panel.css` |
| 项目模板 XML | `project-template-editor.css` |
| 项目侧栏 | `.project-sidebar-scroll` |
| 添加块面板 | `.add-block-picker-scroll` |

全局 `html { scrollbar-gutter: stable }`，防止 Sheet/Dialog 打开时滚动条消失导致布局跳动。

CodeMirror gutter 不得使用会破坏高度同步的 `min-height: 0 !important`。

## 11. 允许的例外

- `@xyflow/react` 节点内部可保留特定布局，但外层面板仍应使用项目 Surface token。
- 图表、代码编辑器和媒体画布可有专用交互样式。
- 必须使用描边的输入、表格和分隔线不受"无 Surface 边框"规则限制。
- 第三方组件的必要内部样式可以保留，但应在外层统一主题和圆角。
- Pre 代码块内部可保留 `overflow-x-auto` 横向滚动。

## 12. 验收清单

- [ ] 页面在浅色和深色主题下均使用语义 token。
- [ ] 导航、菜单和卡片没有非必要 elevation 阴影。
- [ ] 单行导航和操作项使用药丸形。
- [ ] 页面容器统一 `mx-auto max-w-7xl px-4 py-6 md:px-8`。
- [ ] 卡片统一 `rounded-xl border-white/[0.06] bg-surface-container shadow-none`。
- [ ] Button、Tab、空状态和 Toast 复用共享组件。
- [ ] 状态徽章使用 `statusBadgeClass(tone)`，图标框使用 `iconFrameClass()`，危险区使用 `dangerZone*Class`。
- [ ] 弹出层动画使用正确的 `data-[state=open]` 选择器。
- [ ] 动效尊重减少动态效果设置。
- [ ] 移动端点击目标和输入字号符合规范。
- [ ] 没有新增长期存在的硬编码灰色、白色或黑色（`bg-white`、`text-gray-*`、`bg-zinc-*` 等）。
- [ ] 表单输入统一使用 `Input` 组件（药丸形），禁止手写 `<input>` 自定义样式。
- [ ] 操作按钮统一使用 `Button` 组件，禁止手写 `<button>` 拼接药丸样式。
- [ ] `npm run test` 和 `npm run build` 通过。

# WAVE-cloud 前端 UI 规范

WAVE-cloud 前端采用 Material Design 3 语义、shadcn/ui（Radix）和 Tailwind CSS 4。实现以以下文件为最终依据：

- `frontend/src/styles/tokens.css`
- `frontend/src/index.css`
- `frontend/src/styles/shell-nav.css`
- `frontend/src/lib/m3Classes.ts`
- `frontend/src/components/ui/`

本文维护跨页面的视觉和交互约定，不重复记录单个业务页面的内部结构。

## 1. 核心原则

### 1.1 用 tonal surface 表达层级

列表、菜单、卡片和壳层不使用 `box-shadow` 模拟 elevation。层级主要由 Surface 颜色和状态层表达。

| 层级 | 主要变量 | 典型用途 |
|---|---|---|
| 页面底 | `--background` | 主内容区 |
| 低容器 | `--sidebar`、`--card` | Navigation Rail、卡片 |
| 中容器 | `--surface-container-high` | 工具栏、次级面板 |
| 高容器 | `--surface-container-highest`、`--menu-list-surface` | 弹出菜单、Popover |
| 激活状态 | `--menu-list-item-active-bg` | 当前路由、选中项 |

`tokens.css` 中：

```css
--elevation-1: none;
--elevation-2: none;
--elevation-3: none;
--shadow-card: none;
```

边框仅用于输入框、分隔线、表格结构或必要的可访问性轮廓，不应用于堆叠 Surface 模拟浮起。

### 1.2 形状

| 元素 | 约定 |
|---|---|
| 主按钮、Chip、单行操作 | `rounded-full` / `--radius-full` |
| 侧栏导航项、菜单项 | 药丸形 |
| 菜单和小面板外框 | `--radius-md` 或 `--radius-lg` |
| Dialog / Sheet | `--radius-xl` |
| 工作流节点 | 可保留模块独立形态 |

跨页按钮和列表项不要重复叠加圆角、阴影和高度类；优先使用已有 variant 和 size。

### 1.3 状态层

| 状态 | Token / 行为 |
|---|---|
| Hover | `--state-hover`，主色约 8% |
| Focus | `--state-focus` |
| Pressed | `--state-pressed` |
| Active | `--state-active` 或对应 active token |
| Disabled | 降低透明度并禁用指针事件 |
| Destructive | `--destructive` 与派生交互色 |

基础颜色过渡使用 `--motion-duration-short` 和 `--motion-easing-standard`。

## 2. 动效

### 2.1 Token

当前 `tokens.css` 定义：

| Token | 当前值 |
|---|---|
| `--motion-duration-short` | `200ms` |
| `--motion-duration-medium` | `400ms` |
| `--motion-easing-standard` | `cubic-bezier(0.2, 0, 0, 1)` |
| `--motion-ripple-opacity` | `0.16` |

不得在文档或组件中另行假定 `--motion-duration-medium=300ms`。

### 2.2 共享组件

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

## 3. 字体、颜色和图标

- 字体：Roboto 400 / 500 / 700。
- 品牌种子色：`#6706ce`，映射到 `--primary`。
- 文案优先使用 `text-foreground`、`text-muted-foreground` 等语义色。
- 禁止新增长期存在的 `text-gray-*`、`bg-white` 等主题不感知硬编码。
- 壳层图标继续使用当前 Font Awesome 约定；新页面需优先复用已有图标封装。
- 深色模式由 `html.dark` 和 `.dark` token 切换，不依赖系统媒体查询直接覆盖业务组件。

## 4. Navigation Rail 与菜单

### 4.1 关键实现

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

### 4.2 菜单结构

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

行级“更多”操作统一使用 `RowOverflowMenu`，不要在页面中重复拼装 DropdownMenu 样式。

## 5. 按钮和表单

### 5.1 Button

统一使用 `@/components/ui/button`。

| Variant | M3 形态 |
|---|---|
| `default` | Filled |
| `secondary` / `tonal` | Filled tonal |
| `outline` | Outlined |
| `ghost` | Text |
| `destructive` | Error filled |

工具栏按钮使用 `size="toolbar"`。旧 `Btn.tsx` 已移除，不应恢复第二套按钮系统。

### 5.2 表单

- 输入框优先使用 `Input variant="outlined"`。
- 多行文本使用 `Textarea`。
- 下拉选择优先使用 `M3Select` 或已存在的 Radix Select 封装。
- 移动端文本输入保持至少 16px，避免 iOS 自动缩放。
- 错误、帮助文本和禁用状态必须使用语义 token。

## 6. 页面级 Tab 与空状态

| 用途 | 组件 |
|---|---|
| 线型 Tab | `LineTabs variant="underline"` |
| 分段 Tab | `LineTabs variant="segmented"` |
| 插图空状态 | `EmptyStateHero` |
| 简单空状态 | `EmptyState` |
| 通知 | Sonner / `ThemedToaster` |

业务模块不得各自重新实现一套 Tab、Toast 或空状态视觉规则。

## 7. 数据密集组件

项目未引入 `@mui`，但部分 API 命名参考 MUI X：

| 能力 | 导入路径 |
|---|---|
| 数据表格 | `@/components/ui/datagrid` |
| 树形列表 | `@/components/ui/treeview` |
| 虚拟滚动 | `@/components/ui/virtualizer` |
| 图表 | `@/components/ui/charts` |
| 日期选择 | `@/components/ui/datepicker` |

页面列表优先使用 `DataGrid`；裸 `<table>` 主要作为底层实现或简单静态表格。

## 8. 滚动条和嵌入式编辑器

允许为长列表和编辑器使用细滚动条，但仍不能借助阴影表达层级。

| 场景 | 实现 |
|---|---|
| 工作流 Preview | `.workflow-preview-scroll` |
| Workflow JSON | `workflow-json-panel.css` |
| 项目模板 XML | `project-template-editor.css` |
| 项目侧栏 | `.project-sidebar-scroll` |
| 添加块面板 | `.add-block-picker-scroll` |

CodeMirror gutter 不得使用会破坏高度同步的 `min-height: 0 !important`。

## 9. 允许的例外

- `@xyflow/react` 节点内部可保留特定布局，但外层面板仍应使用项目 Surface token。
- 图表、代码编辑器和媒体画布可有专用交互样式。
- 必须使用描边的输入、表格和分隔线不受“无 Surface 边框”规则限制。
- 第三方组件的必要内部样式可以保留，但应在外层统一主题和圆角。

## 10. 验收清单

- [ ] 页面在浅色和深色主题下均使用语义 token。
- [ ] 导航、菜单和卡片没有非必要 elevation 阴影。
- [ ] 单行导航和操作项使用药丸形。
- [ ] Button、Tab、空状态和 Toast 复用共享组件。
- [ ] 动效尊重减少动态效果设置。
- [ ] 移动端点击目标和输入字号符合规范。
- [ ] 没有新增长期存在的硬编码灰色、白色或黑色。
- [ ] `npm run test` 和 `npm run build` 通过。

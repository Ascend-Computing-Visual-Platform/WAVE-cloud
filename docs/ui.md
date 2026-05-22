# WAVE-cloud 前端 UI（shadcn/ui + Material Design 3）

## 技术栈

- **shadcn/ui**（Radix UI + Tailwind CSS 4）
- **M3 视觉**：Roboto 字体、种子色 `#6706ce`、shape/elevation 令牌、浅色 Navigation Rail
- 主题变量：[`frontend/src/styles/tokens.css`](../frontend/src/styles/tokens.css)
- Tailwind 桥接：[`frontend/src/index.css`](../frontend/src/index.css) 的 `@theme inline`
- 字体：`@fontsource/roboto`（400/500/700）

## M3 设计令牌（节选）

| M3 角色 | CSS 变量 | shadcn / Tailwind |
|---------|----------|-------------------|
| Primary | `--primary` | `bg-primary`, `text-primary` |
| On primary | `--primary-foreground` | `text-primary-foreground` |
| Primary container | `--secondary` | `bg-secondary`（tonal 按钮/选中态） |
| Surface | `--background` | `bg-background` |
| Surface container low | `--card`, `--sidebar` | `bg-card`, 侧栏底 |
| Outline variant | `--border`, `--input` | `border-border` |
| Error | `--destructive` | `bg-destructive` |
| State hover | `--state-hover` | `hover:bg-[var(--state-hover)]` |

**Shape**：`--radius-xs` 4px … `--radius-xl` 28px（对话框 extra-large）

**Elevation**：`--elevation-1`（卡片）… `--elevation-3`（对话框）

**侧栏**：`--sidebar`、`--sidebar-accent`（选中 pill）、`--color-nav-*` 浅色 Rail

## 按钮 variant 对照

| shadcn `variant` | M3 形态 | 说明 |
|------------------|---------|------|
| `default` | Filled | 主色实心，圆角 pill |
| `secondary` / `tonal` | Filled tonal | `primary-container` 底色 |
| `outline` | Outlined | 描边 + 主色文字 |
| `ghost` | Text | 无底色，hover state-layer |
| `destructive` | — | 错误操作 |

遗留 [`Btn.tsx`](../frontend/src/components/ui/Btn.tsx)：`primary`→`default`，`secondary`→`outline`，`ghost`→`ghost`。

## 组件约定

| 用途 | 导入路径 |
|------|----------|
| 按钮 | `@/components/ui/button` 或 `Btn` |
| 卡片 | `@/components/ui/card` |
| 徽章 / Chip | `badge` / `Chip`（圆角 pill，`secondary` = assist） |
| 表单 | `Input`（outlined）、`Textarea`、`Select` |
| 弹层 | `Dialog` / `Sheet` / `DropdownMenu`（M3 圆角 + elevation） |
| 表格 | `Table` / `ResponsiveTable` |
| 通知 | `sonner` |

## 侧栏（Navigation Rail）

- 组件：[`RoboflowNav`](../frontend/src/components/shell/RoboflowNav.tsx)、[`NavLinkItem`](../frontend/src/components/shell/NavLinkItem.tsx)
- 背景 `bg-sidebar`（surface-container-low）
- 选中：`bg-sidebar-accent` + `text-sidebar-accent-foreground`（圆角 pill）
- 移动端：[`MobileNavDrawer`](../frontend/src/components/shell/MobileNavDrawer.tsx)（M3 modal drawer）

## 页面语义色

优先使用 `text-foreground`、`text-muted-foreground`、`bg-background`、`bg-card`、`border-border`，避免 `text-gray-*` / `bg-white`。

**排除**：`@xyflow/react` 画布节点内部 UI（`WorkflowNode`、`WorkflowInputNode` 等）保持原样。

## 添加 shadcn 组件

```bash
cd frontend
npx shadcn@latest add <component-name> -y
```

[`components.json`](../frontend/components.json) 中 `aliases` 指向 `@/`；`tsconfig` 含 `paths: { "@/*": ["./src/*"] }`。

## 全局包装

[`main.tsx`](../frontend/src/main.tsx)：`TooltipProvider` + `sonner` `<Toaster />`。

## 验收清单

- [ ] 侧栏浅色 Rail，选中为 container pill
- [ ] 主按钮 filled 紫色；次要 outlined/tonal
- [ ] 卡片/菜单/对话框有 elevation，非细灰边框堆叠
- [ ] 全局 Roboto
- [ ] `npm run build` / `npm run test` 通过

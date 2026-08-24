# WAVE-cloud 移动端与响应式指南

> **Web 响应式设计规范，不是 WAVE-app 产品状态说明**：本文只描述 WAVE-cloud Web 在窄屏下的 UI 约定。HarmonyOS 原生客户端的功能、签名和真机状态以 WAVE-app 仓库为准；项目级完成度以 [project-progress.md](project-progress.md) 为准。

本文维护 WAVE-cloud 的响应式断点、移动端导航、触摸交互和验收方法。组件与样式以当前前端代码为准。

## 1. 关键路径

| 路径 | 用途 |
|---|---|
| `frontend/src/lib/mediaQueryBreakpoints.ts` | 与 Tailwind 对齐的断点常量 |
| `frontend/src/hooks/useMediaQuery.ts` | `useIsMobile`、`useIsTablet`、`useIsDesktop`、`useIsSmallScreen` |
| `frontend/src/components/AppLayout.tsx` | 应用壳层和页面 Outlet |
| `frontend/src/components/shell/ShellNav.tsx` | 桌面 Rail 与移动端触发器 |
| `frontend/src/components/shell/MobileNavDrawer.tsx` | 移动端抽屉 |
| `frontend/src/components/shell/ShellMenuPanel.tsx` | 响应式弹出菜单 |
| `frontend/src/styles/shell-nav.css` | Rail、抽屉和菜单布局 |
| `frontend/src/index.css` | 触摸目标、输入字号、hover 抑制和响应式辅助类 |

## 2. 断点

当前断点来自 `mediaQueryBreakpoints.ts`：

```ts
export const breakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  "2xl": 1536,
};
```

对应设备区间：

| 区间 | 判定 | 主要布局 |
|---|---|---|
| 小屏 | `<640px` | 紧凑间距、单列、全宽操作 |
| Mobile | `<768px` | 汉堡按钮和 `MobileNavDrawer` |
| Tablet | `768–1023px` | 响应式栅格、可折叠或简化布局 |
| Desktop | `≥1024px` | 固定 Navigation Rail |

不要在业务组件中重新硬编码 767、1023 等边界；优先复用 hook 或 Tailwind 的 `sm:`、`md:`、`lg:`。

## 3. 导航策略

### 3.1 Mobile

- `ShellNav` 显示移动端菜单触发器。
- `MobileNavDrawer` 使用 Radix Sheet 从左侧进入。
- 路由切换后应关闭抽屉。
- `SheetTitle` 必须保留，以满足 Radix 无障碍要求。
- 工作区切换器在抽屉中以内联面板显示，避免嵌套下拉超出视口。
- 小屏弹出菜单应优先 `side="bottom"`，并使用 `collisionPadding`。
- 菜单宽度不得超过 `min(20rem, 100vw - 2rem)`。

### 3.2 Desktop

- Navigation Rail 展开宽度为 200px。
- 坍缩宽度为 52px。
- 坍缩状态由 `shellNavStore` 管理。
- `/projects/:slug/*` 和 `/workspace-settings/*` 出现第二列侧栏时，可自动坍缩主 Rail。
- 坍缩状态下图标必须保留 Tooltip，不能只依赖隐藏文字。

## 4. 当前组件

| 组件 | 作用 |
|---|---|
| `AppLayout` | ShellNav、Outlet、页面过渡和 Socket 连接 |
| `ShellNav` | 桌面 Rail 与移动端触发器 |
| `MobileNavDrawer` | 小屏导航抽屉 |
| `ShellNavRailUi` | Rail 展开/坍缩和 Tooltip |
| `ShellMenuPanel` | 桌面下拉和移动端底部弹出 |
| `WorkspaceSwitcher` | 当前工作区切换 |
| `WorkspaceSwitcherPanel` | 工作区列表和创建入口 |
| `AccountMenu` | 账户、Copilot 和退出 |
| `CreditsBar` | 用量和升级入口 |

以下旧组件已经移除，不应在新文档或代码中继续引用：

- `MobileDrawer`
- `MobileHeader`
- `ResponsiveNav`
- `ResponsiveTable`

## 5. 响应式布局模式

### 5.1 表单

移动端默认纵向堆叠：

```tsx
<div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-end">
  <label className="min-w-0 flex-1">...</label>
  <button className="w-full md:w-auto">提交</button>
</div>
```

原则：

- Mobile 先写单列和全宽。
- 在 `md:` 或 `lg:` 再恢复横向布局。
- 长标签和文件名必须允许 `min-w-0`、`truncate` 或换行。
- 固定宽度只用于明确的图标、Rail 或可控工具栏。

### 5.2 栅格和间距

```tsx
<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
  ...
</div>

<div className="p-2 sm:p-4 md:p-6">
  ...
</div>
```

已有辅助类：

- `.responsive-pad-sm`
- `.responsive-pad-md`
- `.responsive-gap-sm`
- `.responsive-gap-md`

## 6. 触摸交互

### 6.1 点击目标

`frontend/src/index.css` 定义：

```css
.touch-target {
  @apply min-h-11 min-w-11;
}
```

`min-h-11/min-w-11` 对应 44×44px。图标按钮、抽屉操作和紧凑链接需要确认实际可点击区域达到该尺寸；不能只扩大图标而不扩大按钮盒子。

### 6.2 输入字号

文本输入、数字输入、搜索框、Textarea 和 Select 在 CSS 中强制至少 16px，以避免 iOS 聚焦时自动缩放。

业务组件不要使用会把这些输入降到 12px 或 14px 的高优先级覆盖。

### 6.3 Hover

桌面指针设备保留正常 hover。触摸设备在 `frontend/src/index.css` 中使用：

```css
@media (hover: none) {
  button:not(.hover-enabled):hover,
  a:not(.hover-enabled):hover {
    @apply opacity-100;
    background-color: inherit;
  }
}
```

因此：

- 关键操作不能依赖 hover 才出现。
- 需要在触摸设备保留特殊 hover 行为时，必须显式使用 `.hover-enabled`，并验证不会产生粘滞状态。
- 不要把 `@media (hover: hover)` 误写成“抑制触摸 hover”；它只选择支持 hover 的设备。

## 7. 页面注意事项

### Universe

- `/universe` 使用响应式卡片网格。
- `/universe/:id` 展示数据集详情和图片统计。
- 独立 Datasets、Jobs、Monitor、GraphEditor 路由已移除，不应继续写入移动端导航说明。

### Workflows

- 小屏应减少画布高度占用并隐藏非必要 MiniMap。
- 添加块、配置和运行面板不能超出视口。
- 节点操作不能仅依赖鼠标 hover。
- 文件上传、摄像头和流输入需分别测试权限拒绝和窄屏状态。

### Deploy 和数据表格

- 操作按钮在窄屏纵向堆叠或换行。
- 数据密集列表优先 DataGrid 的响应式能力；无法横向压缩时使用可滚动容器或卡片化摘要。
- 不要把完整桌面表格按比例缩小到不可点击。

## 8. 验收尺寸

至少验证：

| 宽度 | 代表场景 |
|---:|---|
| 320px | 极窄手机 |
| 375px | 常见 iPhone |
| 430px | 大屏手机 |
| 768px | Tablet / `md` 边界 |
| 1024px | Desktop / `lg` 边界 |
| 1440px | 常规桌面 |

重点检查：

1. 抽屉打开、关闭、Esc 和路由跳转。
2. 44×44px 点击目标。
3. 输入聚焦时是否发生 iOS 缩放。
4. 长文本、错误提示和国际化文案是否溢出。
5. Dialog、Popover、Select 和菜单是否超出视口。
6. 横竖屏切换后状态是否正确。
7. 触摸设备是否存在粘滞 hover。
8. 键盘导航和焦点环是否可见。

## 9. 开发规则

应当：

- 使用 `useMediaQuery` 或统一断点常量。
- 采用 mobile-first Tailwind 类。
- 在真实设备或触摸模拟中验证。
- 为图标按钮提供可读的 `aria-label`。
- 为抽屉和 Dialog 保留标题与焦点管理。

禁止：

- 在组件中散落自定义断点数字。
- 用固定宽度锁死主容器。
- 让关键按钮只在 hover 时出现。
- 创建小于 44×44px 的主要触摸目标。
- 以隐藏溢出代替修复布局。
- 把桌面鼠标交互直接视为触摸端可用。

## 10. 验证命令

```bash
cd frontend
npm run test
npm run build
```

自动测试不能替代浏览器 DevTools、真实触摸设备和不同方向的手工验收。

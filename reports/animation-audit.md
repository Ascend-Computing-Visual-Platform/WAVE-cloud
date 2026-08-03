# 前端动画审计报告

> 日期：2026-08-02
> 分支：feature/frontend-optimize

---

## 1. 动画技术栈

| 层 | 技术 | 说明 |
|---|---|---|
| 组件动画 | framer-motion 12.39（vendor-motion chunk，~128 KB） | 路由过渡、折叠、按压、涟漪 |
| 浮层动画 | tailwindcss-animate（`motionClasses.ts`） | Dialog/Sheet/Popover/Dropdown/Select/Tooltip 的 `data-[state=open/closed]` 动画 |
| 基础动画 | CSS `@keyframes` + M3 token | `tokens.css` 定义 `--motion-duration-{short:200ms,medium:400ms}`、`--motion-easing-standard: cubic-bezier(0.2,0,0,1)` |
| 无障碍 | `useReducedMotion()` → `useMotionEnabled()` | 系统「减少动态效果」时禁用动画 |

## 2. 现状盘点

### 2.1 已有动画（framer-motion）
- **路由过渡**：`AppLayout` → `PageTransition`（fade + y 位移 200ms M3 easing，`AnimatePresence mode="wait"`）
- **折叠**：`MotionCollapse`（height 0↔auto + opacity，200ms）用于 `VersionWizardSection`、`OpenSourceModelsSection`、`WorkflowsListPage`、`TreeViewItem`
- **按压反馈**：`MotionPressable`/`MotionPress` + `MotionRippleLayer`（涟漪）——导航项、按钮
- **列表入场**：`StaggerList`/`StaggerItem`（错落淡入）
- **浮层**：Dialog/Sheet/Popover/Select/DropdownMenu/AlertDialog/Tooltip 入场/退场（由 motionClasses 提供 tailwind 类）

### 2.2 已有动画（CSS / Tailwind）
- `@keyframes`：`conveyor-up`（Home 背景）、`tabSlideIn`、`panelSlideIn/Out`、`overlayFadeIn/Out`、`float`、`motion-ripple-expand`
- 导航栏收起按钮 chevron 旋转 180°（已有，`shell-nav-collapse-icon`）

### 2.3 缺口
- **导航栏展开/收起无动画**：`.shell-nav` 宽度 200px↔52px 硬切换，CSS 注释明确「切换时不做 width 动画」；标签 `display:none` 瞬间消失

## 3. 发现的问题

| # | 问题 | 严重度 |
|---|---|---|
| 1 | **导航栏折叠无动画**：宽度 200→52px 生硬跳变，标签瞬间消失 | 中（体验） |
| 2 | **设置页等路由自动收起导航栏**：`AppLayout` 根据 `pathnameHasSecondarySidebar` 调 `setAutoCollapsed`，进入 `/workspace-settings`、`/projects/[slug]` 自动收起，与用户手动折叠状态冲突 | 中（逻辑） |
| 3 | `pathnameHasSecondarySidebar` 只在设置页/项目页触发，其他长页面（工作流、模型）保持展开，规则不统一 | 低 |
| 4 | 冗余：framer-motion 与 tailwindcss-animate 双轨，部分动效重复 | 低（已接受，均按需使用） |

## 4. 本次优化实施

### 4.1 导航栏折叠动画（shell-nav.css）
- `.shell-nav` 宽度过渡：`width 400ms cubic-bezier(0.2,0,0,1)`（`--motion-duration-medium`）
- 标签 / 文本：收起时 `opacity:0` + `flex-basis:0` 淡出（200ms），展开时淡入（替代原 `display:none` 瞬间隐藏）
- 尾部 chevron、工作区切换器文本同理淡出
- 收起按钮 chevron 旋转动画（保留原有）

### 4.2 导航栏逻辑修改（只由按钮决定）
- **移除自动收起**：`AppLayout` 删除 `setAutoCollapsed(pathnameHasSecondarySidebar(...))` 调用
- **简化 store**：`shellNavStore` 移除 `autoCollapsed`/`userCollapsed`/`setAutoCollapsed` 状态，仅保留 `collapsed` + `setCollapsed` + `toggleCollapsed`（点击按钮触发，持久化到 localStorage）
- **删除**：`pathnameHasSecondarySidebar` 函数及其测试 `tests/shellNavPath.test.ts`（不再使用）

## 5. 验证结果（playwright 真实浏览器 + dev server）

| 场景 | 结果 |
|---|---|
| 初始宽度 | 200px（展开）✓ |
| 收起动画中间态 | 200 → 123 → 52px（平滑过渡）✓ |
| 收起态标签 opacity | 0（淡出）✓ |
| 展开动画中间态 | 52 → 142 → 200px ✓ |
| 展开态标签 opacity | 1（淡入）✓ |
| **进入设置页后宽度** | **200px（保持展开，不再自动收起）** ✓ |

其他验证：tsc ✓、ESLint ✓、vitest 226/228（2 个失败为 WIP 未完成 i18n key，与本任务无关）；顺带修复 `tests/client.test.ts` 在本地 `VITE_USE_MOCK=true`（vite.config.ts `envDir` 指向仓库根读取 `.env`）下的 mock 干扰。

## 6. 后续建议（可选）

- 导航项 active 指示条（M3 rail 的 pill 高亮）可加 150ms 过渡，与折叠动画统一节奏
- Home 背景 `conveyor-up` 动画在 `prefers-reduced-motion` 下已由 `useMotionEnabled` 覆盖；纯 CSS 动画建议补 `@media (prefers-reduced-motion: reduce)` 兜底
- 若后续移除 framer-motion，`PageTransition`/`MotionCollapse` 可用 CSS `@starting-style` + `interpolate-size` 等价实现（当前保留 framer-motion，已拆独立 vendor chunk，不阻塞首屏）

# Mobile Adaptability Guide for WAVE-Cloud

## Overview

WAVE-Cloud has been adapted for mobile and tablet devices with responsive design patterns and dedicated mobile components. This guide outlines the mobile-first architecture, key components, and responsive breakpoints used across the application.

> **Updated 2026-07-06**: Component names reflect current codebase — the shell uses `AppLayout` + `ShellNav` + `MobileNavDrawer` (not legacy MobileDrawer/MobileHeader/ResponsiveNav/ResponsiveTable).

## Architecture & Navigation

### Responsive Breakpoints

We use Tailwind CSS breakpoints to manage responsive behavior:

- **Mobile** (`<768px`): Hamburger menu with drawer navigation, stacked layouts
- **Tablet** (`768px-1023px`): Hybrid layout with drawer or collapsible options
- **Desktop** (`≥1024px`): Fixed 200px sidebar (collapsible to 52px rail) with persistent navigation

### Navigation Strategy

#### Mobile (`<768px`)

- **Header**: The `ShellNav` component conditionally renders `MobileNavDrawer` via a hamburger button
- **Navigation**: Drawer overlay slides in from left when hamburger is clicked (Radix Sheet + `shell-mobile-drawer` class)
- **Interaction**: Drawer closes automatically after navigation or on Escape key press; `SheetTitle` satisfies Radix a11y
- **Workflow pages**: `useIsMobile` hook adjusts popover `side=bottom` with `collisionPadding`; width `min(20rem, 100vw-2rem)`

#### Desktop (`≥1024px`)

- **Navigation**: `ShellNav` renders as persistent **Navigation Rail** with `data-collapsed` CSS variable
- **Collapse**: 200px expanded, 52px collapsed (`ShellNavRailUi` with tooltips)
- **Auto-collapse**: On `/projects/:slug/*` and `/workspace-settings/*` routes (secondary sidebar present) via `shellNavStore`

### Key Components (Current)

| Component | File | Purpose |
|---|---|---|
| `AppLayout` | `components/AppLayout.tsx` | Root layout: ShellNav + Outlet + PageTransition + socket connection |
| `ShellNav` | `components/shell/ShellNav.tsx` | Main navigation rail (desktop) + mobile hamburger trigger |
| `MobileNavDrawer` | `components/shell/MobileNavDrawer.tsx` | Mobile slide-in drawer using Radix Sheet |
| `ShellMenuPanel` | `components/shell/ShellMenuPanel.tsx` | Desktop dropdown panel; mobile uses `side=bottom` |
| `ShellNavRailUi` | `components/shell/ShellNavRailUi.tsx` | Collapsed/expanded rail provider + tooltips |
| `WorkspaceSwitcher` | `components/shell/WorkspaceSwitcher.tsx` | Current workspace dropdown + `WorkspaceSwitcherPanel` |
| `useMediaQuery` | `hooks/useMediaQuery.ts` | `useIsMobile`, `useIsTablet`, `useIsDesktop`, `useIsSmallScreen` |
| `AccountMenu` | `components/shell/AccountMenu.tsx` | User profile + logout + Copilot entry |
| `CreditsBar` | `components/shell/CreditsBar.tsx` | Usage display + upgrade entry (expanded/collapsed dual layout) |

### Removed Legacy Components

These components no longer exist in the codebase:
- `MobileDrawer` → replaced by `MobileNavDrawer`
- `MobileHeader` → functionality merged into `ShellNav` + `AppLayout`
- `ResponsiveNav` → replaced by `ShellNavLinks` + `ShellNavLinkItem`
- `ResponsiveTable` → replaced by `DataGrid` + `Table` components

## Responsive Patterns

### Form Layout Adaptation

**Mobile**: Stack all fields vertically, full-width inputs
```tsx
<div className="flex flex-col gap-4">
  <label className="text-sm">Input 1</label>
  {/* Full width */}
</div>
```

**Desktop**: Horizontal layout with flex wrap
```tsx
<div className="flex flex-wrap gap-3 items-end">
  <label className="text-sm">Input 1</label>
</div>
```

### Responsive Classes

Common Tailwind patterns:

```tsx
// Responsive padding
<div className="p-2 sm:p-4 md:p-6">

// Responsive gap
<div className="gap-2 sm:gap-3 md:gap-4">

// Responsive font size
<h1 className="text-lg sm:text-xl md:text-2xl">

// Full-width on mobile, auto on desktop
<button className="w-full sm:w-auto">
```

## Touch Interaction Guidelines

### Touch Targets

- **Minimum size**: 44×44px (industry standard)
- **Class**: Use `touch-target` utility class on all interactive elements
- **Buttons**: Add `touch-target` class for proper sizing

```tsx
<button className="touch-target rounded-md px-3 py-2">Click me</button>
```

### Text Input Sizing

- **Font size**: 16px minimum to prevent iOS auto-zoom on focus
- **Input class**: Applied automatically in index.css

```tsx
<input className="text-base" /> /* Prevents iOS zoom */
```

### Hover State Management

- Desktop: Full hover effects
- Touch devices: Hover effects suppressed using `@media (hover: hover)`

```css
@media (hover: hover) {
  button:not(.hover-enabled):hover {
    @apply bg-white/15;
  }
}
```

## Page-Specific Adaptations

### Universe Page（原 Datasets/Jobs 专页已移除）

**Desktop / Mobile**: 使用 `/universe` 卡片网格；数据来自 `GET /api/datasets`。详情页 `/universe/:id` 展示图片统计。

> **已移除的前端路由**：独立 Datasets、Jobs、Monitor、Annotate、GraphEditor 页面；对应 REST 仍可由 Copilot 或后续功能调用。

### Workflows / Deploy Page

**Desktop**: Full flow editor with MiniMap
**Mobile**: Reduced height (40vh), MiniMap hidden
**Buttons**: Full-width stack on mobile, row wrap on desktop

## CSS Utilities

### Responsive Padding Helper
```css
.responsive-pad-sm {
  @apply p-2 sm:p-4 md:p-6;
}
```

### Responsive Gap Helper
```css
.responsive-gap-sm {
  @apply gap-2 sm:gap-3 md:gap-4;
}
```

## Testing Mobile Responsiveness

### Using Browser DevTools

1. Open DevTools (F12)
2. Click device toggle (mobile/tablet)
3. Test at specific breakpoints:
   - 375px (iPhone SE)
   - 768px (iPad)
   - 1024px (Desktop)

### Testing Touch Interaction

1. Use Chrome DevTools "Touch Simulation"
2. Verify 44×44px tap targets
3. Test drawer open/close interaction
4. Verify responsive table card layout

## Best Practices

### Do's ✓

- Use `useMediaQuery` hook for viewport detection
- Apply `touch-target` class to all buttons and links
- Test on real devices or simulator
- Use responsive Tailwind classes (`sm:`, `md:`, etc.)
- Stack layouts vertically on mobile-first approach
- Make font size ≥16px for inputs

### Don'ts ✗

- Don't hardcode breakpoints in components
- Don't use fixed widths on container elements
- Don't create hover-only interactions
- Don't make buttons smaller than 44×44px
- Don't use `@media (hover: hover)` for critical interactions
- Don't forget to test across different screen sizes

## Future Enhancements

- [ ] Add landscape orientation support
- [ ] Implement bottom sheet drawer for actions
- [ ] Add swipe gesture support for drawer
- [ ] Consider tablet-specific optimizations (iPad split-view)
- [ ] Add accessibility improvements (voice control, etc.)
- [ ] Optimize images for mobile bandwidth

## Troubleshooting

### Drawer not closing on navigation
- Ensure `onNavigate` callback is properly passed
- Check that drawer state is properly updated in parent

### Buttons too small on mobile
- Add `touch-target` class to button
- Check Tailwind classes compile correctly

### Text input causing iOS zoom
- Ensure input has `text-base` or `text-lg` class
- Verify input font-size is ≥16px

### Responsive table showing wrong layout
- Check viewport width with DevTools
- Verify `useMediaQuery` hook returns correct value
- Check CSS media query breakpoints

## References

- Tailwind CSS Responsive Design: https://tailwindcss.com/docs/responsive-design
- MDN Media Queries: https://developer.mozilla.org/en-US/docs/Web/CSS/Media_Queries
- Web.dev Touch Targets: https://web.dev/tap-targets/
- Apple HIG Touch Targets: https://developer.apple.com/design/human-interface-guidelines/touchscreen/

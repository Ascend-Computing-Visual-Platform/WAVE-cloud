# Mobile Adaptability Guide for WAVE-Cloud

## Overview

WAVE-Cloud has been adapted for mobile and tablet devices with responsive design patterns and dedicated mobile components. This guide outlines the mobile-first architecture, key components, and responsive breakpoints used across the application.

## Architecture & Navigation

### Responsive Breakpoints

We use Tailwind CSS breakpoints to manage responsive behavior:

- **Mobile** (`<768px`): Hamburger menu with drawer navigation, stacked layouts
- **Tablet** (`768px-1023px`): Hybrid layout with drawer or collapsible options
- **Desktop** (`≥1024px`): Fixed 256px sidebar with persistent navigation

### Navigation Strategy

#### Mobile (`<768px`)

- **Header**: Compact mobile header with hamburger menu button (left), connection badge (center), logout button (right)
- **Navigation**: Drawer overlay that slides in from left when hamburger is clicked
- **Interaction**: Drawer closes automatically after navigation or on Escape key press

#### Desktop (`≥1024px`)

- **Header**: Full header with connection badge, username, and logout button (no hamburger)
- **Navigation**: Persistent 256px sidebar with navigation links
- **Interaction**: Traditional desktop navigation experience

## Key Components

### 1. **useMediaQuery Hook** (`src/hooks/useMediaQuery.ts`)

Custom hook for responsive viewport detection.

```typescript
import { useMediaQuery, useIsMobile, useIsTablet, useIsDesktop } from "@/hooks/useMediaQuery";

// Full control
const isMobile = useMediaQuery("(max-width: 767px)");

// Helper hooks
const isMobile = useIsMobile();  // <768px
const isTablet = useIsTablet();  // 768px-1023px
const isDesktop = useIsDesktop(); // ≥1024px
```

### 2. **MobileDrawer** (`src/components/MobileDrawer.tsx`)

Overlay drawer for mobile navigation.

**Features:**
- Overlay backdrop with Escape key close
- Slide-in animation from left
- Prevents body scroll when open
- Accessibility-aware with ARIA labels

**Usage:**
```typescript
<MobileDrawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)}>
  <ResponsiveNav onNavigate={() => setDrawerOpen(false)} />
</MobileDrawer>
```

### 3. **MobileHeader** (`src/components/MobileHeader.tsx`)

Compact header for mobile with hamburger menu toggle.

**Features:**
- Hamburger menu button (mobile only)
- Connection badge (all sizes)
- User menu (desktop only, simplified on mobile)
- Touch-friendly tap targets

**Usage:**
```typescript
<MobileHeader 
  username={username} 
  onMenuClick={() => setDrawerOpen(true)} 
  onLogout={handleLogout} 
/>
```

### 4. **ResponsiveNav** (`src/components/ResponsiveNav.tsx`)

Navigation component that works in both drawer and sidebar contexts.

**Features:**
- Works in both mobile drawer and desktop sidebar
- Optional callback on navigation (for drawer close)
- Compact styling option for mobile

**Usage:**
```typescript
// Desktop sidebar
<ResponsiveNav />

// Mobile drawer
<ResponsiveNav compact onNavigate={() => setDrawerOpen(false)} />
```

### 5. **ResponsiveTable** (`src/components/ResponsiveTable.tsx`)

Automatic table-to-card grid conversion for mobile.

**Features:**
- Tables on desktop/tablet
- Card grid on mobile (`<768px`)
- Customizable column renderers
- Touch-friendly action buttons

**Usage:**
```typescript
<ResponsiveTable
  columns={[
    { key: "name", label: "名称", render: (row) => row.name },
    { key: "status", label: "状态", render: (row) => row.status },
    // ...
  ]}
  data={items}
  loading={loading}
  rowKey={(row) => row.id}
  cardTitle={(row) => row.name}
/>
```

### 6. **AppLayout** (`src/components/AppLayout.tsx`)

Main layout component with responsive navigation.

**Features:**
- Mobile drawer with hamburger menu (`<768px`)
- Desktop sidebar (`≥1024px`)
- Responsive main content area
- Mobile header with compact navigation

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

### Datasets Page

**Desktop**: Horizontal form layout, table with all columns visible
**Mobile**: Vertical form layout, card grid with key info

### Jobs Page

**Desktop**: Multi-column table with all fields
**Mobile**: Card grid with essential info (task, status, actions)

### Monitor Page

**Desktop**: Charts side-by-side, logs in right column
**Mobile**: Charts stacked, logs below in scrollable container
**Chart height**: Adaptive (240px mobile, 320px desktop)

### Annotate Page

**Desktop**: Sidebar task list + main canvas layout
**Mobile**: Task list below canvas, scrollable
**Canvas**: Scales to container width, max-height responsive

### GraphEditor Page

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

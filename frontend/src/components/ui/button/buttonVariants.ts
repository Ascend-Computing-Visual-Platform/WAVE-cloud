import { cva } from "class-variance-authority"

/** State layer background colors applied via className when pressed (JS-driven, not CSS group-data). */
export const buttonPressLayerClass = {
  default: "bg-primary-foreground/12",
  outline: "bg-[var(--state-pressed)]",
  secondary: "bg-secondary-foreground/12",
  tonal: "bg-secondary-foreground/12",
  ghost: "bg-[var(--state-pressed)]",
  destructive: "bg-destructive-foreground/12",
  link: "",
} as const

/** State layer hover background colors applied via group-hover (CSS-driven). */
export const buttonStateLayerClass = {
  default:
    "group-hover/motion:bg-primary-foreground/8",
  outline:
    "group-hover/motion:bg-[var(--state-hover)]",
  secondary:
    "group-hover/motion:bg-secondary-foreground/8",
  tonal:
    "group-hover/motion:bg-secondary-foreground/8",
  ghost:
    "group-hover/motion:bg-[var(--state-hover)]",
  destructive:
    "group-hover/motion:bg-destructive-foreground/8",
  link: "",
} as const

export const buttonRippleColorClass = {
  default: "var(--primary-foreground)",
  outline: "var(--primary)",
  secondary: "var(--secondary-foreground)",
  tonal: "var(--secondary-foreground)",
  ghost: "var(--primary)",
  destructive: "var(--destructive-foreground)",
  link: "var(--primary)",
} as const

export const buttonVariants = cva(
  "group/motion isolate inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-medium tracking-wide whitespace-nowrap transition-[color,transform,opacity,box-shadow] duration-200 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-40 aria-invalid:border-destructive aria-invalid:ring-destructive/30 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-none",
        outline: "border-border bg-transparent text-primary",
        secondary: "bg-secondary text-secondary-foreground shadow-none",
        tonal: "bg-secondary text-secondary-foreground shadow-none",
        ghost: "text-primary",
        destructive: "bg-destructive text-destructive-foreground shadow-none",
        link: "!rounded-none text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 gap-2 px-6 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        xs: "h-8 gap-1 px-3 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-9 gap-1.5 px-4 text-sm has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3 [&_svg:not([class*='size-'])]:size-3.5",
        /** 工具栏 / 页面顶栏（h-9；已含 rounded-full、shadow-none） */
        toolbar:
          "h-9 gap-1.5 px-4 text-sm has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-2 px-8 text-base",
        icon: "size-10 rounded-full",
        "icon-xs": "size-8 rounded-full [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-9 rounded-full",
        "icon-lg": "size-12 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

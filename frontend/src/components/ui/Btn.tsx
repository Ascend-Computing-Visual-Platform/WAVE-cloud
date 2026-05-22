import type { ButtonHTMLAttributes, ReactNode } from "react";

type BtnVariant = "primary" | "secondary" | "ghost";
type BtnSize = "default" | "small" | "xsmall";

const base =
  "inline-flex items-center justify-center gap-1.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-45";

const variants: Record<BtnVariant, string> = {
  primary: "bg-primary text-white hover:bg-primary-hover shadow-sm",
  secondary:
    "border border-border bg-background text-foreground hover:bg-muted/50",
  ghost: "bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
};

const sizes: Record<BtnSize, string> = {
  default: "h-9 rounded-lg px-3 text-sm",
  small: "h-8 rounded-lg px-2.5 text-xs",
  xsmall: "h-6 rounded-md px-2 text-[11px]",
};

export function Btn({
  variant = "primary",
  size = "default",
  circle,
  square,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: BtnSize;
  circle?: boolean;
  square?: boolean;
  children?: ReactNode;
}) {
  const shape = circle
    ? "h-8 w-8 rounded-full p-0"
    : square
      ? "h-8 w-8 rounded-lg p-0"
      : sizes[size];
  return (
    <button
      type="button"
      className={`${base} ${variants[variant]} ${shape} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

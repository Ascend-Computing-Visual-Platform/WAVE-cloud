import type { ComponentProps, ReactNode } from "react";
import { MotionPressable, MotionStateLayer } from "@/components/ui/motion";
import { motionSurfaceStateLayerClass } from "@/components/ui/motion/motionPresets";
import { cn } from "@/lib/utils";

/** M3 elevated surface card (legacy API: optional `padding` prop). */
export function Card({
  children,
  className = "",
  padding = true,
  interactive = false,
  onClick,
  ...pressableProps
}: {
  children: ReactNode;
  className?: string;
  padding?: boolean;
  interactive?: boolean;
  onClick?: ComponentProps<"div">["onClick"];
} & Omit<ComponentProps<"div">, "children" | "className" | "onClick">) {
  const cardClassName = cn(
    "flex flex-col gap-4 rounded-[var(--radius-lg)] bg-[var(--surface-container)] text-card-foreground shadow-none",
    padding ? "px-6 py-5" : "",
    interactive && "group/motion cursor-pointer",
    className,
  );

  if (interactive) {
    return (
      <MotionPressable
        data-slot="card"
        className={cardClassName}
        onClick={onClick}
        role={onClick ? "button" : undefined}
        tabIndex={onClick ? 0 : undefined}
        {...pressableProps}
      >
        <MotionStateLayer className={motionSurfaceStateLayerClass} />
        {children}
      </MotionPressable>
    );
  }

  return (
    <div data-slot="card" className={cardClassName}>
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
  ...props
}: ComponentProps<"div">) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("text-base font-medium leading-6", className)}>
      {children}
    </div>
  );
}

export function CardDescription({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("text-sm text-muted-foreground", className)}>
      {children}
    </div>
  );
}

export function CardContent({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn(className)}>{children}</div>;
}

export function CardFooter({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex items-center", className)}>{children}</div>
  );
}

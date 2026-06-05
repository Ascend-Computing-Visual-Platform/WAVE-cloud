import type { ReactNode } from "react";
import { MotionFade } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

export function EmptyStateHero({
  icon,
  title,
  description,
  action,
  className,
  titleClassName,
  descriptionClassName,
}: {
  icon: string;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  titleClassName?: string;
  descriptionClassName?: string;
}) {
  return (
    <MotionFade
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-4 py-8 text-center",
        className,
      )}
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-[var(--surface-container-high)]">
        <i className={cn(icon, "text-xl text-muted-foreground/60")} aria-hidden />
      </div>
      <p className={titleClassName}>{title}</p>
      {description ? (
        <p className={cn("max-w-[280px]", descriptionClassName)}>{description}</p>
      ) : null}
      {action}
    </MotionFade>
  );
}

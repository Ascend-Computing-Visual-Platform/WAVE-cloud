import type { ReactNode } from "react";
import { MotionFade } from "@/components/ui/motion";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <MotionFade className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--outline-variant)] bg-muted/50 px-6 py-12 text-center">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {description && <p className="mt-2 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </MotionFade>
  );
}

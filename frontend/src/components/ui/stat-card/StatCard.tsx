import { MotionFade } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

export function StatCard({
  title,
  value,
  metadata,
  icon,
  className,
}: {
  title: string;
  value: string | number;
  metadata?: Array<{ icon: string; text: string; warning?: boolean }>;
  icon: string;
  className?: string;
}) {
  return (
    <MotionFade
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-[var(--outline-variant)] bg-card p-4",
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <i className={cn(icon, "text-sm text-primary")} aria-hidden />
        <span className="text-xs font-medium text-muted-foreground">{title}</span>
      </div>
      <div className="text-2xl font-semibold text-foreground">{value}</div>
      {metadata && metadata.length > 0 ? (
        <div className="flex flex-col gap-1">
          {metadata.map((item, i) => (
            <div key={i} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <i
                className={cn(item.icon, "text-[10px]", item.warning && "text-amber-600")}
                aria-hidden
              />
              <span className={item.warning ? "text-amber-700 dark:text-amber-500" : undefined}>
                {item.text}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </MotionFade>
  );
}

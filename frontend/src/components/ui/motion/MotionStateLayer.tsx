import { cn } from "@/lib/utils";

/** M3 state layer 叠层：配合父级 `group/motion` + `data-pressed` 使用，不拦截指针事件。 */
export function MotionStateLayer({ className }: { className?: string }) {
  return (
    <span
      data-slot="motion-state-layer"
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 z-0 rounded-[inherit] opacity-0 transition-opacity duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
        "group-hover/motion:opacity-100",
        className,
      )}
    />
  );
}

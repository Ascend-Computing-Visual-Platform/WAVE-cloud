import { cn } from "@/lib/utils";

/**
 * M3 state layer overlay. Background classes toggle between hover/press via className prop.
 * Both opacity and background-color transition smoothly.
 */
export function MotionStateLayer({
  className,
  pressed = false,
}: {
  className?: string;
  pressed?: boolean;
}) {
  return (
    <span
      data-slot="motion-state-layer"
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 z-0 rounded-[inherit]",
        "opacity-0 transition-[opacity,background-color] duration-200 ease-[cubic-bezier(0.2,0,0,1)]",
        "group-hover/motion:opacity-100",
        pressed && "opacity-100",
        className,
      )}
    />
  );
}

import { cn } from "@/lib/utils";

export function MotionRippleLayer({
  ripples,
  color,
  className,
}: {
  ripples: Array<{ id: number; x: number; y: number; size: number }>;
  color: string;
  className?: string;
}) {
  return (
    <span
      data-slot="motion-ripple"
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]", className)}
    >
      {ripples.map((ripple) => (
        <span
          key={ripple.id}
          className="motion-ripple"
          style={{
            left: ripple.x,
            top: ripple.y,
            width: ripple.size,
            height: ripple.size,
            backgroundColor: color,
          }}
        />
      ))}
    </span>
  );
}

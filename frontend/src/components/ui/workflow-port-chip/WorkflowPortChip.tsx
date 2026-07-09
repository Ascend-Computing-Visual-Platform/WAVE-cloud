import { useRef } from "react";
import { cn } from "@/lib/utils";

export function WorkflowPortChip({
  label,
  icon,
  draggable = false,
  variant = "input",
  activation = "active",
  onClick,
  onDragStart,
  className,
  dataRef,
}: {
  label: string;
  icon?: string;
  draggable?: boolean;
  variant?: "input" | "output" | "field";
  activation?: "active" | "inactive";
  onClick?: () => void;
  onDragStart?: (event: React.DragEvent) => void;
  className?: string;
  dataRef?: string;
}) {
  const suppressClickRef = useRef(false);
  const baseClass =
    variant === "output"
      ? "output-chip"
      : variant === "field"
        ? "field-chip"
        : "input-ref-chip";

  const canDrag = variant !== "output" && draggable && Boolean(onDragStart);
  const isInactiveOutput = variant === "output" && activation === "inactive";

  const handleDragStart = (event: React.DragEvent) => {
    if (!canDrag) return;
    event.stopPropagation();
    suppressClickRef.current = true;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "copy";
    }
    onDragStart?.(event);
  };

  const handleClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onClick?.();
  };

  return (
    <div
      data-draggable={canDrag ? "true" : undefined}
      data-activation={variant === "output" ? activation : undefined}
      data-input-ref={variant !== "output" ? dataRef : undefined}
      data-output-ref={variant === "output" ? dataRef : undefined}
      className={cn(
        baseClass,
        "nodrag nopan max-w-full select-none",
        canDrag && "cursor-grab active:cursor-grabbing",
        !canDrag && onClick && "cursor-pointer",
        !canDrag && !onClick && "cursor-default",
        isInactiveOutput && "opacity-50",
        className,
      )}
      draggable={canDrag}
      aria-disabled={isInactiveOutput ? true : undefined}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onDragStart={handleDragStart}
      onDragEnd={() => {
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }}
      onClick={onClick ? handleClick : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                onClick();
              }
            }
          : undefined
      }
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      {icon ? <i className={cn(icon, "text-[10px]")} aria-hidden /> : null}
      <span className="min-w-0 truncate">{label}</span>
    </div>
  );
}

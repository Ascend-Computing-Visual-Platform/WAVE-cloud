import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function AnnotateJobCardShell({
  className,
  title,
  menu,
  children,
  footer,
  onActivate,
}: {
  className?: string;
  title: string;
  menu: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  onActivate: () => void;
}) {
  return (
    <div
      className={cn(className, "min-w-0 w-full max-w-full cursor-pointer overflow-hidden")}
      aria-label={title}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onActivate();
      }}
      role="button"
      tabIndex={0}
    >
      <div className="flex min-w-0 w-full max-w-full flex-col gap-2 p-3">
        <div className="flex min-w-0 w-full max-w-full items-start justify-between gap-2">
          <span className="block min-w-0 flex-1 truncate text-sm font-normal leading-normal text-foreground">
            {title}
          </span>
          <div className="flex shrink-0 flex-row gap-1">{menu}</div>
        </div>
        {children}
      </div>
      {footer}
    </div>
  );
}

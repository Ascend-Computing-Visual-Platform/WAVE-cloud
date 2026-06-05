import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { pe } from "./projectM3Classes";

export function ProjectEmptyState({
  iconClassName,
  variant = "hero",
  title,
  description,
  actions,
  className,
}: {
  iconClassName: string;
  variant?: "hero" | "folder";
  title: ReactNode;
  description: ReactNode;
  actions: ReactNode;
  className?: string;
}) {
  const isHero = variant === "hero";

  return (
    <section
      className={cn(
        "project-empty-state flex w-full flex-col items-center justify-center gap-6 px-4 py-10 text-center",
        className,
      )}
    >
      <div
        className={cn(
          "relative grid place-items-center",
          isHero ? "size-48 md:size-56" : "size-28 md:size-32",
        )}
      >
        <div
          className={cn(
            pe.iconFrame,
            "relative z-10",
            isHero
              ? "size-48 rounded-[var(--radius-xl)] text-5xl md:size-56 md:text-6xl"
              : "size-24 rounded-[var(--radius-lg)] text-3xl md:size-28",
          )}
          aria-hidden
        >
          <i className={iconClassName} />
        </div>
      </div>

      <div className="flex max-w-md flex-col items-center gap-4">
        <div className="flex flex-col gap-2">
          <p className={cn(pe.titleSm, "text-foreground")}>{title}</p>
          <p className={cn(pe.body, "text-muted-foreground")}>{description}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div>
      </div>
    </section>
  );
}

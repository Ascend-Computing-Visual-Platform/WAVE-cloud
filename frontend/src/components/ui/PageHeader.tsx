import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  backTo,
  backLabel = "返回",
  titleSize = "lg",
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  backTo?: string;
  backLabel?: string;
  titleSize?: "lg" | "xl";
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3">
        {backTo ? (
          <Button variant="ghost" size="icon-sm" asChild>
            <Link to={backTo} aria-label={backLabel}>
              <i className="fa-regular fa-arrow-left" aria-hidden />
            </Link>
          </Button>
        ) : null}
        <div className="min-w-0">
          <h1
            className={cn(
              "font-semibold tracking-tight text-foreground",
              titleSize === "xl" ? "text-xl" : "text-2xl",
            )}
          >
            {title}
          </h1>
          {description ? (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { LineTabs, type LineTabItem } from "@/components/ui/line-tabs";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  eyebrow,
  backTo,
  backLabel = "返回",
  titleAside,
  actions,
  tabs,
  activeTab,
  onTabChange,
  children,
  className,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  backTo?: string;
  backLabel?: string;
  titleAside?: ReactNode;
  actions?: ReactNode;
  tabs?: ReadonlyArray<LineTabItem<string>>;
  activeTab?: string;
  onTabChange?: (id: string) => void;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {eyebrow ? (
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {eyebrow}
            </p>
          ) : null}
          <div className={cn("flex items-center gap-2", eyebrow && "mt-1")}>
            {backTo ? (
              <Link
                to={backTo}
                className="flex size-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--state-hover)] text-muted-foreground hover:text-foreground"
                aria-label={backLabel}
              >
                <i className="far fa-arrow-left text-xs" aria-hidden />
              </Link>
            ) : null}
            <h1 className="text-2xl font-semibold tracking-tight text-foreground truncate">
              {title}
            </h1>
            {titleAside}
          </div>
          {description ? (
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        ) : null}
      </header>

      {children ? <div>{children}</div> : null}

      {tabs && activeTab !== undefined && onTabChange ? (
        <LineTabs
          tabs={tabs}
          active={activeTab}
          onChange={onTabChange}
          variant="pill"
          className="-mb-2"
        />
      ) : null}
    </div>
  );
}

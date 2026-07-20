import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pe } from "./projectM3Classes";

export function ProjectPageHeader({
  icon,
  title,
  backTo,
  onBack,
  backLabel = "返回",
  actions,
  children,
  className,
}: {
  icon: string;
  title: string;
  backTo?: string;
  onBack?: () => void;
  backLabel?: string;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn(pe.pageHeader, className)}>
      <div className="flex min-w-0 items-center gap-3">
        {backTo ? (
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-full shadow-none" asChild>
            <Link to={backTo} aria-label={backLabel}>
              <i className="far fa-arrow-left" aria-hidden />
            </Link>
          </Button>
        ) : onBack ? (
          <Button type="button" variant="ghost" size="icon-sm" className="rounded-full shadow-none" aria-label={backLabel} onClick={onBack}>
            <i className="far fa-arrow-left" aria-hidden />
          </Button>
        ) : null}
        <div className={pe.iconFrame}>
          <i className={icon} aria-hidden />
        </div>
        <h1 className={pe.titleMd}>{title}</h1>
      </div>
      {children ? <div className="w-full">{children}</div> : null}
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

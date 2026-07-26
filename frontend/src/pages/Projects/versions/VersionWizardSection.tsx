import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MotionCollapse } from "@/components/ui/motion";
import { cn } from "@/lib/utils";
import type { VersionWizardStep } from "./versionUtils";

export function VersionWizardSection({
  step,
  number,
  title,
  done,
  collapsed,
  expandable,
  onEdit,
  onCollapse,
  children,
  isLast = false,
}: {
  step: VersionWizardStep;
  number: number;
  title: ReactNode;
  done?: boolean;
  collapsed: boolean;
  expandable?: ReactNode;
  onEdit: () => void;
  onCollapse?: () => void;
  children: ReactNode;
  isLast?: boolean;
}) {
  const { t } = useTranslation("projects");

  function handleToggle() {
    if (collapsed) {
      onEdit();
    } else {
      onCollapse?.();
    }
  }

  return (
    <div
      data-section={step}
      className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)]"
    >
      <div
        className={cn(
          "cursor-pointer px-4 pt-5 select-none sm:px-6",
          collapsed ? (isLast ? "pb-6" : "pb-5") : "pb-2",
        )}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === "Enter" || event.key === " ")
          ) {
            event.preventDefault();
            handleToggle();
          }
        }}
        onClick={handleToggle}
      >
        <div className="flex gap-3">
          <Badge
            variant={done ? "default" : "secondary"}
            className="size-9 shrink-0 rounded-full text-sm font-semibold shadow-none"
          >
            {number}
          </Badge>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-semibold text-foreground">{title}</h4>
                {collapsed && expandable ? (
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                    {expandable}
                  </div>
                ) : null}
              </div>
              {collapsed ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-7 shrink-0 gap-1 px-2 text-xs shadow-none"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEdit();
                  }}
                >
                  <i className="far fa-pen" aria-hidden />
                  {t("versionsPage.edit")}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-7 shrink-0 gap-1 px-2 text-xs shadow-none"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCollapse?.();
                  }}
                >
                  <i className="far fa-chevron-up" aria-hidden />
                  {t("versionsPage.collapse")}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
      <MotionCollapse open={!collapsed}>
        <div className={cn("px-4 pt-4 sm:px-6", isLast ? "pb-6" : "pb-5")}>
          {children}
        </div>
      </MotionCollapse>
    </div>
  );
}

/** 向导折叠态摘要行 */
export function WizardSummaryItem({
  label,
  value,
  warn,
}: {
  label: string;
  value: ReactNode;
  warn?: boolean;
}) {
  return (
    <div className={cn("flex gap-1", warn && "text-destructive")}>
      <span>{label}:</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

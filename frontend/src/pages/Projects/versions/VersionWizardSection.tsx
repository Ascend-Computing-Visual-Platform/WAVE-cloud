import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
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
  children,
}: {
  step: VersionWizardStep;
  number: number;
  title: ReactNode;
  done?: boolean;
  collapsed: boolean;
  expandable?: ReactNode;
  onEdit: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation("projects");
  return (
    <section
      data-section={step}
      className={cn(
        "m3-version-section",
        done && "done",
        collapsed && "collapsed",
      )}
    >
      <div className="m3-version-section-number">{number}</div>
      <div className="min-w-0">
        <div className="m3-version-section-head">
          <h4>{title}</h4>
          {expandable ? (
            <div className="m3-version-expandable">{expandable}</div>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="h-7 shrink-0 px-2 text-xs shadow-none"
            onClick={onEdit}
          >
            {collapsed ? t("versionsPage.edit") : t("versionsPage.collapse")}
          </Button>
        </div>
        <div className="m3-version-section-body">{children}</div>
      </div>
    </section>
  );
}

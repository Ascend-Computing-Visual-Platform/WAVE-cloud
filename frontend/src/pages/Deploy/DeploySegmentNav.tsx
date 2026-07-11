import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { DEPLOY_TABS, type DeployTab } from "./deployConfig";

export function DeploySegmentNav({
  active,
  onChange,
}: {
  active: DeployTab;
  onChange: (tab: DeployTab) => void;
}) {
  const { t } = useTranslation("deploy");
  return (
    <div className="flex flex-wrap gap-2">
      {DEPLOY_TABS.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn(
              "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors",
              selected
                ? "bg-primary text-primary-foreground"
                : "bg-[var(--surface-container)] text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground",
            )}
          >
            <i className={cn("far text-xs", tab.icon)} aria-hidden />
            {t(tab.labelKey)}
          </button>
        );
      })}
    </div>
  );
}

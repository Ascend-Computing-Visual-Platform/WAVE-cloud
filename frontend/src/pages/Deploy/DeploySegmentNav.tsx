import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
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
    <div className="flex flex-wrap gap-1">
      {DEPLOY_TABS.map((tab) => {
        const selected = tab.id === active;
        return (
          <Button
            key={tab.id}
            type="button"
            size="sm"
            variant={selected ? "tonal" : "ghost"}
            className={cn("gap-2", !selected && "text-muted-foreground")}
            onClick={() => onChange(tab.id)}
          >
            <i className={cn("far text-xs", tab.icon)} aria-hidden />
            {t(tab.labelKey)}
          </Button>
        );
      })}
    </div>
  );
}

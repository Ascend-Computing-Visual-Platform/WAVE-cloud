import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { emptyStateClass, iconFrameClass } from "@/lib/m3Classes";

export function ProjectWorkspaceEmptyPanel({ onNewProject }: { onNewProject: () => void }) {
  const { t } = useTranslation("projects");

  return (
    <div className={cn(emptyStateClass, "py-16")}>
      <span className={iconFrameClass("accent", "lg")}>
        <i className="far fa-folder-open text-xl text-primary/60" aria-hidden />
      </span>
      <div>
        <p className="text-sm font-medium text-foreground">{t("empty.title")}</p>
        <p className="mt-1 text-xs text-muted-foreground">{t("workspaceList.emptyWorkspaceHint")}</p>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onNewProject}>
          <i className="far fa-plus mr-1.5 text-xs" aria-hidden />
          {t("workspaceList.newProject")}
        </Button>
      </div>
    </div>
  );
}

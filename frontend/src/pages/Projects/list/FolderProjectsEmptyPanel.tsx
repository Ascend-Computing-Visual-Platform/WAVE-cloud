import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { emptyStateClass, iconFrameClass } from "@/lib/m3Classes";

export function FolderProjectsEmptyPanel({
  onNewProject,
  workspaceHref,
  backLabel,
}: {
  onNewProject: () => void;
  workspaceHref: string;
  backLabel?: string;
}) {
  const { t } = useTranslation("projects");

  return (
    <div className={emptyStateClass}>
      <span className={iconFrameClass("accent", "lg")}>
        <i className="far fa-folder-open text-xl text-primary/60" aria-hidden />
      </span>
      <div>
        <p className="text-sm font-medium text-foreground">{t("folder.emptyFolderTitle")}</p>
        <p className="mt-1 text-xs text-muted-foreground">{t("folder.emptyFolderDescription")}</p>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" asChild>
          <Link to={workspaceHref}>
            <i className="far fa-arrow-left mr-1.5 text-xs" aria-hidden />
            {backLabel ?? t("folder.backToAllProjects")}
          </Link>
        </Button>
        <Button size="sm" onClick={onNewProject}>
          <i className="far fa-plus mr-1.5 text-xs" aria-hidden />
          {t("workspaceList.newProject")}
        </Button>
      </div>
    </div>
  );
}

import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { pe } from "../shared/projectM3Classes";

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
    <div className="emptyWrapper w-full">
      <div className="emptyStateContent">
        <div
          className="emptyStateGlow absolute z-0 size-64 rounded-full md:size-80"
          aria-hidden
        />
        <div
          className={cn(
            pe.iconFrame,
            "emptyStateIcon relative z-10 size-24 rounded-[var(--radius-lg)] text-3xl md:size-28",
          )}
          aria-hidden
        >
          <i className="far fa-folder-open" />
        </div>
      </div>
      <div className="emptyStateCTAGroup">
        <div className="emptyStateText">
          <span className={cn(pe.titleSm, "title block text-foreground")}>
            {t("folder.emptyFolderTitle")}
          </span>
          <span className={cn(pe.body, "description block")}>{t("folder.emptyFolderDescription")}</span>
        </div>
        <div className="emptyStateButtons">
          <Button
            variant="secondary"
            size="sm"
            className="gap-2 rounded-[var(--radius-sm)] text-xs shadow-none"
            asChild
          >
            <Link to={workspaceHref}>
              <i className="far fa-arrow-left text-xs" aria-hidden />
              {backLabel ?? t("folder.backToAllProjects")}
            </Link>
          </Button>
          <Button
            size="sm"
            className="gap-2 rounded-[var(--radius-sm)] text-xs shadow-none"
            onClick={onNewProject}
          >
            <i className="far fa-plus text-xs" aria-hidden />
            {t("workspaceList.newProject")}
          </Button>
        </div>
      </div>
    </div>
  );
}

import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ProjectEmptyState } from "../shared/ProjectEmptyState";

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
    <ProjectEmptyState
      variant="folder"
      iconClassName="far fa-folder-open"
      title={t("folder.emptyFolderTitle")}
      description={t("folder.emptyFolderDescription")}
      actions={
        <>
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
        </>
      }
    />
  );
}

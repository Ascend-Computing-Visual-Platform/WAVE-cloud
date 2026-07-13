import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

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
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-white/[0.06] bg-[var(--surface-container)]/40 px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary/10">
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

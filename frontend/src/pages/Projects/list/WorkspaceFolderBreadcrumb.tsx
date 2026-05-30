import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { pe } from "../shared/projectM3Classes";

export function WorkspaceFolderBreadcrumb({
  workspaceName,
  workspaceId,
  folderName,
}: {
  workspaceName: string;
  workspaceId?: string;
  folderName?: string;
}) {
  const { t } = useTranslation("projects");
  const workspaceHref = workspaceId ? `/projects?workspace=${workspaceId}` : "/projects";

  if (!folderName) return null;

  return (
    <nav aria-label={t("folder.breadcrumbLabel")} className="m3-workspace-breadcrumb">
      <Link
        to={workspaceHref}
        className={cn(
          "m3-workspace-breadcrumb-link truncate transition-colors",
          "hover:text-foreground hover:underline",
        )}
      >
        {workspaceName}
      </Link>
      <i className="far fa-chevron-right m3-workspace-breadcrumb-sep" aria-hidden />
      <span className={cn(pe.body, "truncate text-foreground")}>{folderName}</span>
    </nav>
  );
}

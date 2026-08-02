import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { FolderPathCrumb } from "@/api/folders";
import { buildProjectsListHref } from "../shared/projectRouteQuery";
import { pe } from "../shared/projectM3Classes";

export function WorkspaceFolderBreadcrumb({
  workspaceName,
  workspaceId,
  folderPath,
}: {
  workspaceName: string;
  workspaceId?: string;
  folderPath: FolderPathCrumb[];
}) {
  const { t } = useTranslation("projects");

  if (folderPath.length === 0) return null;

  const workspaceHref = buildProjectsListHref({ workspace: workspaceId });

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
      {folderPath.map((crumb, index) => {
        const isLast = index === folderPath.length - 1;
        return (
          <span key={crumb.slug} className="inline-flex min-w-0 items-center gap-1">
            <i className="far fa-chevron-right m3-workspace-breadcrumb-sep" aria-hidden />
            {isLast ? (
              <span className={cn(pe.body, "truncate text-foreground")}>{crumb.name}</span>
            ) : (
              <Link
                to={buildProjectsListHref({ workspace: workspaceId, group: crumb.slug })}
                className={cn(
                  "m3-workspace-breadcrumb-link truncate transition-colors",
                  "hover:text-foreground hover:underline",
                )}
              >
                {crumb.name}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}

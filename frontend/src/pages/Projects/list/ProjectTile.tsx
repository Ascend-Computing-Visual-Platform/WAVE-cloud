import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { formatProjectDisplayLabel } from "../shared/projectI18nUtils";
import {
  buildProjectSegmentHref,
  projectRouteQueryFromSearch,
} from "../shared/projectRouteQuery";
import { formatRelativeTime } from "@/lib/formatRelativeTime";
import type { ProjectSummary } from "@/types/workspace";
import { PROJECT_TYPES } from "../shared/projectTypes";
import {
  getProjectImageCount,
  resolveProjectCoverDisplayUrl,
} from "../shared/projectDatasetStore";
import { useProjectDataset } from "../shared/useProjectDataset";
import { ProjectTileMenu } from "./ProjectTileMenu";

function projectTypeLabel(typeId: string): string {
  return PROJECT_TYPES.find((t) => t.id === typeId)?.label ?? typeId;
}

export function ProjectTile({
  project,
  workspaceSlug,
  folderGroupSlug,
  onProjectUpdated,
  onProjectRemoved,
}: {
  project: ProjectSummary;
  workspaceSlug?: string;
  folderGroupSlug?: string;
  onProjectUpdated?: (patch: Partial<ProjectSummary>) => void;
  onProjectRemoved?: () => void;
}) {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const routeQuery = projectRouteQueryFromSearch(search);
  if (!routeQuery.workspace && workspaceSlug) routeQuery.workspace = workspaceSlug;
  if (!routeQuery.group && folderGroupSlug) routeQuery.group = folderGroupSlug;
  useProjectDataset(project.slug);
  const coverUrl = resolveProjectCoverDisplayUrl(project.slug, project.cover_url);
  const imageCount = getProjectImageCount(project.slug);
  const visibility = project.visibility ?? "private";
  const isPublic = visibility === "public";
  const typeLabel = projectTypeLabel(project.type);

  function openProject() {
    void navigate(buildProjectSegmentHref(project.slug, "upload", routeQuery));
  }

  function handleTileActivate(e: React.MouseEvent | React.KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (
      target.closest(
        ".actions, .project-tile-menu, .headless-menu, [data-slot='dropdown-menu-content']",
      )
    ) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    openProject();
  }

  return (
    <div
      className={cn("hasContextMenu dataset tile cursor-pointer", isPublic && "public")}
      data-rapid="false"
      data-url={project.slug}
      id={`dataset_${project.id}`}
      data-id={project.id}
      tabIndex={0}
      role="link"
      aria-label={formatProjectDisplayLabel(project.name)}
      onClick={handleTileActivate}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        handleTileActivate(e);
      }}
    >
      <div className="content inline-flex w-full max-w-full flex-row items-start">
        <div
          className="icon items-center justify-center bg-[var(--surface-container-high)]"
          style={coverUrl ? { backgroundImage: `url("${coverUrl}")` } : undefined}
          aria-hidden
        >
          {!coverUrl ? (
            <i className="far fa-image text-3xl text-muted-foreground/40" aria-hidden />
          ) : null}
        </div>

        <div className="rightInfo ml-3 inline-flex min-w-0 flex-1 flex-col gap-1">
          <div className="titletitle inline-flex min-w-0 flex-row items-start justify-between">
            <div className="titleOk flex min-w-0 flex-col">
              <div className="emptySelectionIcon" aria-hidden />
              <div className="selectionIcon" aria-hidden>
                <i className="far fa-code-merge" />
              </div>
              <div className="flex items-center gap-1.5">
                <div className="chip text gray small">{typeLabel}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <i
                  className={cn(
                    "far text-xs text-muted-foreground",
                    isPublic ? "fa-globe" : "fa-lock",
                  )}
                  aria-hidden
                />
                <span className="flex min-w-0 select-none items-center gap-1.5 text-base font-semibold text-secondary md:text-foreground">
                  <span className="relative flex min-w-0 overflow-hidden">
                    <span className="block truncate">
                      {formatProjectDisplayLabel(project.name)}
                    </span>
                  </span>
                </span>
              </div>
            </div>
          </div>
          <div className="-mt-1 flex items-center gap-1 font-mono text-xs font-normal text-muted-foreground">
            <span className="truncate">
              {t("workspaceList.editedAgo", { time: formatRelativeTime(project.updated_at) })}
            </span>
          </div>
          <div className="mt-[-2px] flex flex-row items-center gap-1 text-xs font-normal text-muted-foreground/80">
            <span className="truncate">
              {isPublic ? t("visibility.public") : t("visibility.private")}
            </span>
            <span aria-hidden>•</span>
            <span className="truncate">{t("workspaceList.imageCount", { count: imageCount })}</span>
            <span aria-hidden>•</span>
            <span className="truncate">{t("workspaceList.modelCount", { count: 0 })}</span>
          </div>
        </div>

        <div
          className="actions align-end"
          role="presentation"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <div className="project-tile-menu">
            <ProjectTileMenu
              project={project}
              workspaceSlug={workspaceSlug}
              variant="tile"
              onProjectUpdated={onProjectUpdated}
              onProjectRemoved={onProjectRemoved}
            />
          </div>
          <div className="check" aria-hidden>
            <label
              htmlFor={`checkbox_${project.id}`}
              aria-label={formatProjectDisplayLabel(project.name)}
            >
              <input
                type="checkbox"
                id={`checkbox_${project.id}`}
                data-url={project.slug}
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProjectTileSkeleton() {
  return <div className="dataset tile m3-dataset-tile-skeleton" aria-hidden />;
}

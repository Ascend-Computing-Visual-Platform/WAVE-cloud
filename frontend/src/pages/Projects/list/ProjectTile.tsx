import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/formatRelativeTime";
import type { ProjectSummary } from "@/types/workspace";
import { PROJECT_TYPES } from "../shared/projectTypes";
import {
  getProjectImageCount,
  resolveProjectCoverDisplayUrl,
} from "../shared/projectDatasetStore";
import { useProjectDataset } from "../shared/useProjectDataset";
import { ProjectTileMenu } from "./ProjectTileMenu";
import "./projects-workspace.css";

function projectTypeLabel(typeId: string): string {
  return PROJECT_TYPES.find((t) => t.id === typeId)?.label ?? typeId;
}

export function ProjectTile({
  project,
  workspaceSlug,
  onProjectUpdated,
  onProjectRemoved,
}: {
  project: ProjectSummary;
  workspaceSlug?: string;
  onProjectUpdated?: (patch: Partial<ProjectSummary>) => void;
  onProjectRemoved?: () => void;
}) {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  useProjectDataset(project.slug);
  const coverUrl = resolveProjectCoverDisplayUrl(project.slug, project.cover_url);
  const imageCount = getProjectImageCount(project.slug);
  const visibility = project.visibility ?? "private";
  const isPublic = visibility === "public";
  const typeLabel = projectTypeLabel(project.type);
  const href = `/projects/${encodeURIComponent(project.slug)}/upload`;

  function openProject() {
    void navigate(href);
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
      aria-label={project.name}
      onClick={openProject}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openProject();
        }
      }}
    >
      <div className="content inline-flex w-full max-w-full flex-row items-start">
        <div
          className="icon"
          style={coverUrl ? { backgroundImage: `url("${coverUrl}")` } : undefined}
          aria-hidden
        >
          {!coverUrl ? <i className="far fa-image tile-icon-placeholder text-xl" aria-hidden /> : null}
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
                    "far tile-visibility-icon text-xs",
                    isPublic ? "fa-globe" : "fa-lock",
                  )}
                  aria-hidden
                />
                <span className="tile-name flex min-w-0 select-none items-center gap-1.5 text-base font-semibold">
                  <span className="relative flex min-w-0 overflow-hidden">
                    <span className="block truncate">{project.name}</span>
                  </span>
                </span>
              </div>
            </div>
          </div>
          <div className="tile-edited -mt-1 flex items-center gap-1 font-mono text-xs font-normal">
            <span className="truncate">
              {t("workspaceList.editedAgo", { time: formatRelativeTime(project.updated_at) })}
            </span>
          </div>
          <div className="tile-meta mt-[-2px] flex flex-row items-center gap-1 text-xs font-normal">
            <span className="truncate">
              {isPublic ? t("visibility.public") : t("visibility.private")}
            </span>
            <span aria-hidden>•</span>
            <span className="truncate">{t("workspaceList.imageCount", { count: imageCount })}</span>
            <span aria-hidden>•</span>
            <span className="truncate">{t("workspaceList.modelCount", { count: 0 })}</span>
          </div>
        </div>

        <div className="actions align-end">
          <div className="project-tile-menu">
            <ProjectTileMenu
              project={project}
              workspaceSlug={workspaceSlug}
              variant="tile"
              onProjectUpdated={onProjectUpdated}
              onProjectRemoved={onProjectRemoved}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProjectTileSkeleton() {
  return <div className="dataset tile m3-dataset-tile-skeleton" aria-hidden />;
}

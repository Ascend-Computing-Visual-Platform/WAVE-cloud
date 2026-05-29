import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { listWorkspaces } from "@/api/workspaces";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LineTabs } from "@/components/ui/LineTabs";
import { cn } from "@/lib/utils";
import { getSessionUsername } from "@/lib/sessionUser";
import { notifyComingSoon } from "@/lib/uiFeedback";
import type { ProjectSummary } from "@/types/workspace";
import { pe } from "../shared/projectM3Classes";
import { getProjectDataset, subscribeProjectDataset } from "../shared/projectDatasetStore";
import { AssetLibraryTab } from "./AssetLibraryTab";
import {
  hasSeenProjectsWorkspace,
  markProjectsWorkspaceSeen,
} from "./projectsOnboardingStorage";
import { ProjectPageEmptyState, ProjectOnboardingSkeleton } from "./ProjectPageEmptyState";
import { ProjectWorkspaceEmptyPanel } from "./ProjectWorkspaceEmptyPanel";
import { ProjectListGrid, ProjectListGridSkeleton } from "./ProjectListGrid";
import type { ProjectTypeOption } from "./ProjectTypeCard";
import "./projects-workspace.css";

type WorkspaceTab = "projects" | "asset-library";
type ProjectSort = "dateEdited" | "name";

function useWorkspaceName(workspaceId?: string): string | null {
  const [resolvedName, setResolvedName] = useState<string | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    void listWorkspaces()
      .then((list) => {
        if (cancelled) return;
        const match = list.find((w) => w.slug === workspaceId || w.id === workspaceId);
        setResolvedName(match?.name ?? workspaceId);
      })
      .catch(() => {
        if (!cancelled) setResolvedName(workspaceId);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  if (!workspaceId) return null;
  return resolvedName ?? workspaceId;
}

function sortProjects(list: ProjectSummary[], sort: ProjectSort, asc: boolean): ProjectSummary[] {
  const copy = [...list];
  copy.sort((a, b) => {
    if (sort === "name") {
      return a.name.localeCompare(b.name, "zh-CN");
    }
    return b.updated_at.localeCompare(a.updated_at);
  });
  return asc ? copy.reverse() : copy;
}

function useWorkspaceImageCount(projects: ProjectSummary[]): number {
  const slugs = projects.map((p) => p.slug);
  return useSyncExternalStore(
    subscribeProjectDataset,
    () => {
      let n = 0;
      for (const slug of slugs) n += getProjectDataset(slug).images.length;
      return n;
    },
    () => 0,
  );
}

export function ProjectsWorkspaceView({
  workspaceId,
  projects,
  loading,
  onNewProject,
  onQuickCreate,
  onProjectUpdated,
  onProjectRemoved,
}: {
  workspaceId?: string;
  projects: ProjectSummary[];
  loading: boolean;
  onNewProject: () => void;
  onQuickCreate: (option: ProjectTypeOption) => void;
  onProjectUpdated?: (projectId: string, patch: Partial<ProjectSummary>) => void;
  onProjectRemoved?: (projectId: string) => void;
}) {
  const { t } = useTranslation("projects");
  const workspaceName = useWorkspaceName(workspaceId);
  const username = getSessionUsername();
  const avatarUrl = typeof localStorage !== "undefined" ? localStorage.getItem("avatar_url") : null;

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("projects");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<ProjectSort>("dateEdited");
  const [sortAsc, setSortAsc] = useState(false);
  const [onboardingGraduated, setOnboardingGraduated] = useState(false);
  const assetImageCount = useWorkspaceImageCount(projects);

  useEffect(() => {
    if (!loading && projects.length > 0) {
      markProjectsWorkspaceSeen(workspaceId);
    }
  }, [loading, projects.length, workspaceId]);

  const workspaceSeen =
    hasSeenProjectsWorkspace(workspaceId) || projects.length > 0 || onboardingGraduated;

  function graduateFromOnboarding() {
    markProjectsWorkspaceSeen(workspaceId);
    setOnboardingGraduated(true);
  }

  function handleNewProject() {
    graduateFromOnboarding();
    onNewProject();
  }

  function handleQuickCreate(option: ProjectTypeOption) {
    graduateFromOnboarding();
    onQuickCreate(option);
  }

  const showOnboarding = !workspaceSeen && projects.length === 0;
  const isWorkspaceEmpty = projects.length === 0;

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = q
      ? projects.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.slug.toLowerCase().includes(q) ||
            p.type.toLowerCase().includes(q),
        )
      : projects;
    return sortProjects(matched, sortBy, sortAsc);
  }, [projects, searchQuery, sortBy, sortAsc]);

  const displayTitle = workspaceName
    ? t("workspaceList.workspaceTitle", { name: workspaceName })
    : t("listTitle");

  const tabs = [
    {
      id: "projects" as const,
      label: t("workspaceList.tabProjects"),
      icon: "fa-folder",
      count: projects.length,
    },
    {
      id: "asset-library" as const,
      label: t("workspaceList.tabAssetLibrary"),
      icon: "fa-images",
      count: assetImageCount,
    },
  ];

  if (showOnboarding) {
    return (
      <div className="m3-projects-workspace m3-projects-workspace--onboarding">
        <div className="m3-projects-onboarding-scroll">
          {loading ? (
            <ProjectOnboardingSkeleton />
          ) : (
            <ProjectPageEmptyState
              onNewProject={handleNewProject}
              onQuickCreate={handleQuickCreate}
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div id="workspaceContainer" className="m3-projects-workspace">
      <div className="m3-workspace-wrapper flex min-h-0 flex-1 flex-col">
        <div className="m3-workspace-bottom flex min-h-0 flex-1 flex-col gap-5">
          <div className="m3-project-wrapper flex min-h-0 flex-1 flex-col pb-4">
            <header className={cn("m3-projects-workspace-header", pe.outline)}>
        <div className="flex flex-col gap-3 px-4 pb-0 pt-5 md:px-6 md:pt-6">
          <div className="flex min-w-0 flex-row items-center justify-between gap-3">
            <div className="min-w-0">
              <p className={pe.label}>{t("listEyebrow")}</p>
              <h1 className={cn(pe.titleMd, "truncate")}>{displayTitle}</h1>
            </div>
            <div className="flex shrink-0 flex-row flex-wrap items-center justify-end gap-2">
              <div
                className={cn(pe.iconFrame, "size-9 text-sm")}
                title={username}
                aria-hidden
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="size-full rounded-full object-cover" />
                ) : (
                  <span>{username.charAt(0).toUpperCase()}</span>
                )}
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="h-9 gap-1.5 rounded-[var(--radius-full)] px-4 shadow-none"
                asChild
              >
                <Link to="/workspace-settings/members">
                  <i className="far fa-user-plus text-xs" aria-hidden />
                  <span className="hidden text-xs font-medium sm:inline">
                    {t("workspaceList.inviteTeam")}
                  </span>
                </Link>
              </Button>
            </div>
          </div>
          <LineTabs tabs={tabs} active={activeTab} onChange={setActiveTab} variant="pill" />
        </div>
      </header>

      {activeTab === "projects" ? (
        <>
          <div className="m3-projects-workspace-toolbar px-4 py-3 md:px-6">
            <div
              className={cn(
                "flex flex-row flex-wrap items-center gap-3",
                isWorkspaceEmpty ? "justify-end" : "justify-between",
              )}
            >
              {!isWorkspaceEmpty ? (
              <div className="flex min-w-0 flex-1 flex-row flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-40 lg:w-56">
                  <i
                    className="far fa-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground"
                    aria-hidden
                  />
                  <Input
                    type="search"
                    className={cn(
                      "h-9 w-full rounded-[var(--radius-full)] pl-9 text-sm shadow-none",
                      pe.outline,
                    )}
                    placeholder={t("workspaceList.searchProjects")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label={t("workspaceList.searchProjects")}
                  />
                </div>
                <button
                  type="button"
                  className={cn(
                    pe.filterChip,
                    "h-9 gap-1.5 px-3 text-xs transition-colors hover:bg-[var(--state-hover)]",
                  )}
                  onClick={() => setSortBy((s) => (s === "dateEdited" ? "name" : "dateEdited"))}
                >
                  <span className="text-muted-foreground">{t("workspaceList.sortLabel")}</span>
                  <span className="font-medium text-foreground">
                    {sortBy === "dateEdited"
                      ? t("workspaceList.sortDateEdited")
                      : t("workspaceList.sortName")}
                  </span>
                  <i className="far fa-chevron-down text-[10px] opacity-70" aria-hidden />
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="size-9 rounded-[var(--radius-sm)] shadow-none"
                  aria-label={t("workspaceList.toggleSortDirection")}
                  onClick={() => setSortAsc((v) => !v)}
                >
                  <i
                    className={cn(
                      "far text-muted-foreground",
                      sortAsc ? "fa-arrow-up-wide-short" : "fa-arrow-down-wide-short",
                    )}
                    aria-hidden
                  />
                </Button>
              </div>
              ) : null}
              <div className="flex flex-row gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-9 gap-1.5 rounded-[var(--radius-full)] px-3 text-xs shadow-none"
                  onClick={() => notifyComingSoon(t("workspaceList.newFolder"))}
                >
                  <i className="far fa-plus text-xs" aria-hidden />
                  <span className="whitespace-nowrap">
                    <span className="hidden lg:inline">{t("empty.newProjectShort")}</span>{" "}
                    {t("workspaceList.newFolder")}
                  </span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-9 gap-1.5 rounded-[var(--radius-full)] px-4 text-xs shadow-none"
                  onClick={handleNewProject}
                >
                  <i className="far fa-plus text-xs" aria-hidden />
                  <span className="whitespace-nowrap">
                    <span className="hidden lg:inline">{t("empty.newProjectShort")}</span>{" "}
                    {t("empty.projectWord")}
                  </span>
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-1 overflow-y-auto px-3 pb-0 md:px-6">
            {loading ? (
              <ProjectListGridSkeleton />
            ) : isWorkspaceEmpty ? (
              <div className="listlist grid w-full grid-cols-2 gap-4 overflow-hidden pb-4 xl:grid-cols-3">
                <ProjectWorkspaceEmptyPanel onNewProject={handleNewProject} />
              </div>
            ) : filteredProjects.length === 0 ? (
              <p className={cn(pe.body, "w-full py-12 text-center")}>{t("workspaceList.noSearchResults")}</p>
            ) : (
              <ProjectListGrid
                projects={filteredProjects}
                workspaceSlug={workspaceId}
                onProjectUpdated={onProjectUpdated}
                onProjectRemoved={onProjectRemoved}
              />
            )}
          </div>
        </>
      ) : (
        <AssetLibraryTab projects={projects} />
      )}
          </div>
        </div>
      </div>
    </div>
  );
}

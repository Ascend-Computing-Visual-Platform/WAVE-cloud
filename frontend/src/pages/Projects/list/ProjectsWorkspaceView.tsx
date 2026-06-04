import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { listWorkspaces } from "@/api/workspaces";
import { createFolder } from "@/api/folders";
import { Button } from "@/components/ui/button";
import { LineTabs } from "@/components/ui/line-tabs";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { getSessionUsername } from "@/lib/sessionUser";
import type { FolderSummary } from "@/api/folders";
import type { ProjectSummary } from "@/types/workspace";
import { pe } from "../shared/projectM3Classes";
import { getProjectDataset, subscribeProjectDataset } from "../shared/projectDatasetStore";
import { AssetLibraryTab } from "./AssetLibraryTab";
import {
  hasSeenProjectsWorkspace,
  markProjectsWorkspaceSeen,
} from "./projectOnboardingStorage";
import { ProjectPageEmptyState, ProjectOnboardingSkeleton } from "./ProjectPageEmptyState";
import { FolderProjectsEmptyPanel } from "./FolderProjectsEmptyPanel";
import { ProjectWorkspaceEmptyPanel } from "./ProjectWorkspaceEmptyPanel";
import { ProjectListGridSkeleton } from "./ProjectListGrid";
import { ProjectTile } from "./ProjectTile";
import { FolderCard } from "./FolderCard";
import { CreateFolderDialog } from "./CreateFolderDialog";
import { WorkspaceFolderBreadcrumb } from "./WorkspaceFolderBreadcrumb";
import { buildProjectsListHref } from "../shared/projectRouteQuery";
import { WorkspaceFolderToolbar } from "./WorkspaceFolderToolbar";
import { useWorkspaceFolderNav } from "./useWorkspaceFolderNav";
import type { ProjectTypeOption } from "./ProjectTypeCard";
import "./project-workspace.css";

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
  onFolderDeleted,
}: {
  workspaceId?: string;
  projects: ProjectSummary[];
  loading: boolean;
  onNewProject: () => void;
  onQuickCreate: (option: ProjectTypeOption) => void;
  onProjectUpdated?: (projectId: string, patch: Partial<ProjectSummary>) => void;
  onProjectRemoved?: (projectId: string) => void;
  onFolderDeleted?: () => void;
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
  const [createFolderOpen, setCreateFolderOpen] = useState(false);

  const {
    currentGroupId,
    folders,
    foldersLoading,
    currentFolder,
    folderPath,
    parentFolderSlug,
    handleFolderRemoved,
    updateFolder,
    appendFolder,
    refreshFolders,
  } = useWorkspaceFolderNav(workspaceId);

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

  async function handleCreateFolder(name: string) {
    const newFolder = await createFolder(name, workspaceId, currentGroupId);
    appendFolder(newFolder);
    refreshFolders();
    toast.success(t("folder.createSuccess", { name }));
  }

  function handleFolderDeleted(folder: FolderSummary) {
    handleFolderRemoved(folder);
    onFolderDeleted?.();
  }

  const displayFolders = folders;
  const showOnboarding = !workspaceSeen && projects.length === 0 && !currentGroupId && folders.length === 0;
  const isRootWorkspaceEmpty =
    !currentGroupId && projects.length === 0 && displayFolders.length === 0;
  const workspaceHref = buildProjectsListHref({ workspace: workspaceId });
  const parentFolderHref = parentFolderSlug
    ? buildProjectsListHref({ workspace: workspaceId, group: parentFolderSlug })
    : workspaceHref;
  const parentFolderName =
    folderPath.length >= 2 ? folderPath[folderPath.length - 2]?.name : null;
  const folderBackLabel = parentFolderName
    ? t("folder.backToParent", { name: parentFolderName })
    : t("folder.backToAllProjects");

  const scopedProjects = useMemo(() => {
    if (!currentGroupId) {
      return projects.filter((p) => p.folder_id == null);
    }
    // 文件夹内列表已由 API ?group= 过滤；勿再用可能滞后的 currentFolder.id 二次过滤
    return projects;
  }, [projects, currentGroupId]);

  const assetImageCount = useWorkspaceImageCount(scopedProjects);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = q
      ? scopedProjects.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.slug.toLowerCase().includes(q) ||
            p.type.toLowerCase().includes(q),
        )
      : scopedProjects;
    return sortProjects(matched, sortBy, sortAsc);
  }, [scopedProjects, searchQuery, sortBy, sortAsc]);

  const hasFolders = displayFolders.length > 0;
  const hasProjects = filteredProjects.length > 0;
  const siblingNames = useMemo(
    () => [...displayFolders.map((f) => f.name), ...scopedProjects.map((p) => p.name)],
    [displayFolders, scopedProjects],
  );
  const showFolderProjectsEmpty =
    Boolean(currentGroupId) && !hasProjects && !searchQuery.trim();
  const showNoSearchResults =
    Boolean(searchQuery.trim()) && !hasFolders && !hasProjects && !isRootWorkspaceEmpty;
  const pageTitle = currentGroupId
    ? (currentFolder?.name ?? folderPath.at(-1)?.name ?? t("listTitle"))
    : workspaceName
      ? t("workspaceList.workspaceTitle", { name: workspaceName })
      : t("listTitle");

  const tabs = [
    {
      id: "projects" as const,
      label: t("workspaceList.tabProjects"),
      icon: "fa-folder",
      count: scopedProjects.length,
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
            <header className="m3-projects-workspace-header">
              <div className="flex flex-col gap-3 px-4 pb-0 pt-5 md:px-6 md:pt-6">
                <div className="m3-workspace-title-row">
                  <div className="m3-workspace-title-block">
                    {currentGroupId ? (
                      <>
                        <WorkspaceFolderBreadcrumb
                          workspaceName={workspaceName ?? t("listTitle")}
                          workspaceId={workspaceId}
                          folderPath={folderPath}
                        />
                        <div className="flex min-w-0 items-center gap-2">
                          <Link
                            to={parentFolderHref}
                            className="m3-workspace-back-btn"
                            aria-label={
                              parentFolderName
                                ? t("folder.backToParent", { name: parentFolderName })
                                : t("folder.backToAllProjects")
                            }
                          >
                            <i className="far fa-arrow-left text-xs" aria-hidden />
                          </Link>
                          <h1 className={cn(pe.titleMd, "min-w-0 truncate")}>{pageTitle}</h1>
                        </div>
                      </>
                    ) : (
                      <h1 className={cn(pe.titleMd, "truncate")}>{pageTitle}</h1>
                    )}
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
                      size="toolbar"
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
                <LineTabs tabs={tabs} active={activeTab} onChange={(id) => setActiveTab(id)} variant="pill" />
              </div>
            </header>

            {activeTab === "projects" ? (
              <>
                <WorkspaceFolderToolbar
                  searchQuery={searchQuery}
                  onSearchQueryChange={setSearchQuery}
                  sortBy={sortBy}
                  onSortByChange={setSortBy}
                  sortAsc={sortAsc}
                  onSortAscChange={setSortAsc}
                  onCreateFolder={() => setCreateFolderOpen(true)}
                  onNewProject={handleNewProject}
                  showFilters={!isRootWorkspaceEmpty || Boolean(currentGroupId)}
                />

                <ScrollAreaFill className="flex flex-1">
                  <div className="px-3 pb-0 md:px-6">
                  {loading ? (
                    <ProjectListGridSkeleton showFolders={!currentGroupId && foldersLoading} />
                  ) : isRootWorkspaceEmpty ? (
                    <div className="listlist grid w-full grid-cols-2 gap-4 overflow-hidden pb-4 xl:grid-cols-3">
                      <div className="col-span-3">
                        <ProjectWorkspaceEmptyPanel onNewProject={handleNewProject} />
                      </div>
                    </div>
                  ) : showNoSearchResults ? (
                    <p className={cn(pe.body, "w-full py-16 text-center")}>
                      {t("workspaceList.noSearchResults")}
                    </p>
                  ) : (
                    <div className="listlist grid w-full grid-cols-2 gap-4 pb-4 xl:grid-cols-3">
                      <div className="col-span-3 inline-flex w-full flex-1 flex-col gap-6">
                        {hasFolders ? (
                          <div data-react="ProjectGroupList" data-parent={currentGroupId ?? undefined}>
                            <div className="relative">
                              <div className="groupList grid grid-cols-2 gap-6 p-1 xl:grid-cols-3">
                                {displayFolders.map((folder) => (
                                  <FolderCard
                                    key={folder.id}
                                    folder={folder}
                                    workspaceSlug={workspaceId}
                                    onFolderUpdated={(patch) => updateFolder(folder.id, patch)}
                                    onFolderRemoved={() => handleFolderDeleted(folder)}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : null}
                        {hasProjects ? (
                          <div id="projectList">
                            <div>
                              <div className="projectList mb-6 grid w-full grid-cols-2 gap-6 p-1 xl:grid-cols-3">
                                {filteredProjects.map((p) => (
                                  <ProjectTile
                                    key={p.id}
                                    project={p}
                                    workspaceSlug={workspaceId}
                                    folderGroupSlug={currentGroupId}
                                    onProjectUpdated={(patch) => onProjectUpdated?.(p.id, patch)}
                                    onProjectRemoved={() => onProjectRemoved?.(p.id)}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                        ) : showFolderProjectsEmpty ? (
                          <div className="flex w-full flex-1 flex-col items-center justify-center py-8 md:min-h-[420px] md:py-12">
                            <FolderProjectsEmptyPanel
                              onNewProject={handleNewProject}
                              workspaceHref={parentFolderHref}
                              backLabel={folderBackLabel}
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>
                  )}
                  </div>
                </ScrollAreaFill>
              </>
            ) : (
              <AssetLibraryTab projects={projects} />
            )}

            <CreateFolderDialog
              open={createFolderOpen}
              onOpenChange={setCreateFolderOpen}
              parentFolderName={currentFolder?.name}
              siblingNames={siblingNames}
              onSubmit={(name) => handleCreateFolder(name)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

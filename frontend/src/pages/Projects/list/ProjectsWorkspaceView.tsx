import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { listWorkspaces } from "@/api/workspaces";
import { createFolder } from "@/api/folders";
import { Button } from "@/components/ui/button";
import { LineTabs } from "@/components/ui/line-tabs";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { getSessionUsername } from "@/lib/sessionUser";
import type { ProjectSummary } from "@/types/workspace";
import { hydrateProjectDatasetFromServer } from "../shared/projectDatasetHydration";
import { AssetLibraryTab } from "./AssetLibraryTab";
import { useWorkspaceAssetCount } from "./assetLibraryUtils";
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
    return () => { cancelled = true; };
  }, [workspaceId]);

  if (!workspaceId) return null;
  return resolvedName ?? workspaceId;
}

function sortProjects(list: ProjectSummary[], sort: ProjectSort, asc: boolean): ProjectSummary[] {
  const copy = [...list];
  copy.sort((a, b) => sort === "name" ? a.name.localeCompare(b.name, "zh-CN") : b.updated_at.localeCompare(a.updated_at));
  return asc ? copy.reverse() : copy;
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
  const hasUser = Boolean(username);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("projects");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<ProjectSort>("dateEdited");
  const [sortAsc, setSortAsc] = useState(false);
  const [onboardingGraduated, setOnboardingGraduated] = useState(false);
  const [createFolderOpen, setCreateFolderOpen] = useState(false);

  const {
    currentGroupId, folders, foldersLoading, currentFolder, folderPath,
    parentFolderSlug, updateFolder, appendFolder, refreshFolders,
  } = useWorkspaceFolderNav(workspaceId);

  useEffect(() => {
    if (!loading && projects.length > 0) markProjectsWorkspaceSeen(workspaceId);
  }, [loading, projects.length, workspaceId]);

  const workspaceSeen = hasSeenProjectsWorkspace(workspaceId) || projects.length > 0 || onboardingGraduated;

  function graduateFromOnboarding() { markProjectsWorkspaceSeen(workspaceId); setOnboardingGraduated(true); }

  async function handleCreateFolder(name: string) {
    const newFolder = await createFolder(name, workspaceId, currentGroupId);
    appendFolder(newFolder); refreshFolders();
    toast.success(t("folder.createSuccess", { name }));
  }

  const displayFolders = folders;
  const showOnboarding = !workspaceSeen && projects.length === 0 && !currentGroupId && folders.length === 0;
  const isRootWorkspaceEmpty = !currentGroupId && projects.length === 0 && displayFolders.length === 0;
  const parentFolderHref = parentFolderSlug
    ? buildProjectsListHref({ workspace: workspaceId, group: parentFolderSlug })
    : buildProjectsListHref({ workspace: workspaceId });
  const parentFolderName = folderPath.length >= 2 ? folderPath[folderPath.length - 2]?.name : null;
  const folderBackLabel = parentFolderName
    ? t("folder.backToParent", { name: parentFolderName }) : t("folder.backToAllProjects");

  const scopedProjects = useMemo(() => {
    if (!currentGroupId) return projects.filter((p) => p.folder_id == null);
    return projects;
  }, [projects, currentGroupId]);

  const assetImageCount = useWorkspaceAssetCount(projects);

  useEffect(() => {
    for (const project of projects) {
      void hydrateProjectDatasetFromServer(project.slug, project.id, project.name).catch(() => {});
    }
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = q
      ? scopedProjects.filter((p) => p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q) || p.type.toLowerCase().includes(q))
      : scopedProjects;
    return sortProjects(matched, sortBy, sortAsc);
  }, [scopedProjects, searchQuery, sortBy, sortAsc]);

  const hasFolders = displayFolders.length > 0;
  const hasProjects = filteredProjects.length > 0;
  const siblingNames = useMemo(
    () => [...displayFolders.map((f) => f.name), ...scopedProjects.map((p) => p.name)],
    [displayFolders, scopedProjects],
  );
  const showFolderProjectsEmpty = Boolean(currentGroupId) && !hasProjects && !searchQuery.trim();
  const showNoSearchResults = Boolean(searchQuery.trim()) && !hasFolders && !hasProjects && !isRootWorkspaceEmpty;
  const pageTitle = currentGroupId
    ? (currentFolder?.name ?? folderPath.at(-1)?.name ?? t("listTitle"))
    : workspaceName ? t("workspaceList.workspaceTitle", { name: workspaceName }) : t("listTitle");

  const tabs = [
    { id: "projects" as const, label: t("workspaceList.tabProjects"), icon: "fa-folder", count: projects.length },
    { id: "asset-library" as const, label: t("workspaceList.tabAssetLibrary"), icon: "fa-images", count: assetImageCount },
  ];

  if (showOnboarding) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <ScrollAreaFill className="min-h-0 flex-1">
          <div className="mx-auto flex w-full max-w-7xl flex-col px-4 py-6 md:px-8">
            {loading ? <ProjectOnboardingSkeleton /> : (
              <ProjectPageEmptyState onNewProject={() => { graduateFromOnboarding(); onNewProject(); }} onQuickCreate={(o) => { graduateFromOnboarding(); onQuickCreate(o); }} />
            )}
          </div>
        </ScrollAreaFill>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <ScrollAreaFill className="min-h-0 flex-1">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-6 md:px-8">
          {/* Header */}
          <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              {currentGroupId && folderPath.length > 0 && (
                <WorkspaceFolderBreadcrumb
                  workspaceName={workspaceName ?? t("listTitle")}
                  workspaceId={workspaceId}
                  folderPath={folderPath}
                />
              )}
              <div className="flex items-center gap-2">
                {currentGroupId && (
                  <Link to={parentFolderHref} className="flex size-9 items-center justify-center rounded-full transition-colors hover:bg-[var(--state-hover)] text-muted-foreground hover:text-foreground" aria-label={folderBackLabel}>
                    <i className="far fa-arrow-left text-xs" aria-hidden />
                  </Link>
                )}
                <h1 className="text-2xl font-semibold tracking-tight text-foreground truncate">{pageTitle}</h1>
              </div>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                {currentGroupId ? folderBackLabel : t("workspaceList.subtitle", "")}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="relative">
                <i className="far fa-search absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none" aria-hidden />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("workspaceList.searchProjects")}
                  className="h-9 w-44 rounded-[var(--radius-full)] border border-[var(--outline-variant)] bg-[var(--surface-container)] pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
                />
              </div>
              {hasUser && (
                <Button variant="secondary" size="toolbar" asChild>
                  <Link to="/workspace-settings/members">
                    <i className="far fa-user-plus text-xs" aria-hidden />
                    <span className="hidden text-xs font-medium sm:inline">{t("workspaceList.inviteTeam")}</span>
                  </Link>
                </Button>
              )}
            </div>
          </header>

          {/* Tab pills */}
          <LineTabs tabs={tabs} active={activeTab} onChange={(id) => setActiveTab(id)} variant="pill" />

          {activeTab === "projects" ? (
            <>
              <WorkspaceFolderToolbar
                sortBy={sortBy} onSortByChange={setSortBy}
                sortAsc={sortAsc} onSortAscChange={setSortAsc}
                onCreateFolder={() => setCreateFolderOpen(true)}
                onNewProject={() => { graduateFromOnboarding(); onNewProject(); }}
                showFilters={!isRootWorkspaceEmpty || Boolean(currentGroupId)}
              />

              {loading ? (
                <ProjectListGridSkeleton showFolders={!currentGroupId && foldersLoading} />
              ) : isRootWorkspaceEmpty ? (
                <ProjectWorkspaceEmptyPanel onNewProject={() => { graduateFromOnboarding(); onNewProject(); }} />
              ) : showNoSearchResults ? (
                <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-white/[0.06] bg-[var(--surface-container)]/40 px-6 py-12 text-center">
                  <span className="flex size-12 items-center justify-center rounded-full bg-primary/10">
                    <i className="far fa-search text-xl text-primary/60" aria-hidden />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-foreground">{t("workspaceList.noSearchResults")}</p>
                    <p className="mt-1 text-xs text-muted-foreground">试试其他关键词</p>
                  </div>
                  <Button variant="outline" size="sm" className="mt-2" onClick={() => setSearchQuery("")}>
                    清除搜索
                  </Button>
                </div>
              ) : showFolderProjectsEmpty ? (
                <FolderProjectsEmptyPanel
                  onNewProject={() => { graduateFromOnboarding(); onNewProject(); }}
                  workspaceHref={parentFolderHref}
                  backLabel={folderBackLabel}
                />
              ) : (
                <div className="flex flex-col gap-6">
                  {hasFolders && (
                    <section>
                      <h2 className="mb-3 text-base font-semibold text-foreground">文件夹</h2>
                      <div className="groupList grid grid-cols-2 gap-6 xl:grid-cols-3">
                        {displayFolders.map((folder) => (
                          <FolderCard key={folder.id} folder={folder} workspaceSlug={workspaceId}
                            onFolderUpdated={(patch) => updateFolder(folder.id, patch)}
                            onFolderRemoved={() => onFolderDeleted?.()} />
                        ))}
                      </div>
                    </section>
                  )}
                  {hasProjects && (
                    <section>
                      <h2 className="mb-3 text-base font-semibold text-foreground">项目</h2>
                      <div className="projectList grid w-full grid-cols-2 gap-6 xl:grid-cols-3">
                        {filteredProjects.map((p) => (
                          <ProjectTile key={p.id} project={p} workspaceSlug={workspaceId} folderGroupSlug={currentGroupId}
                            onProjectUpdated={(patch) => onProjectUpdated?.(p.id, patch)}
                            onProjectRemoved={() => onProjectRemoved?.(p.id)} />
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}
            </>
          ) : (
            <AssetLibraryTab projects={projects} />
          )}

          <CreateFolderDialog
            open={createFolderOpen} onOpenChange={setCreateFolderOpen}
            parentFolderName={currentFolder?.name}
            siblingNames={siblingNames}
            onSubmit={(name) => handleCreateFolder(name)}
          />
        </div>
      </ScrollAreaFill>
    </div>
  );
}

import { Link, useParams, useSearchParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { listWorkspaces } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Chip } from "@/components/ui/chip";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";
import { PROJECT_TYPES, type ProjectTypeId } from "./projectTypes";
import { pe } from "./projectM3Classes";
import { ProjectSidebarTitleRow } from "./ProjectSidebarTitleRow";
import { useProjectDataset } from "./useProjectDataset";
import { resolveProjectCoverDisplayUrl } from "./projectDatasetStore";
import { useHydrateProjectDataset } from "./useHydrateProjectDataset";
import {
  buildProjectSegmentHref,
  buildProjectsListHref,
  projectRouteQueryFromSearch,
} from "./projectRouteQuery";
import { useFolderBackContext } from "./useFolderBackContext";

export type ProjectNavId =
  | "upload"
  | "annotate"
  | "dataset"
  | "versions"
  | "analytics"
  | "classes"
  | "train"
  | "models"
  | "nas"
  | "test"
  | "deploy";

type NavItem = { id: ProjectNavId; icon: string; href: string };

const DATA_NAV: NavItem[] = [
  { id: "upload", icon: "fa-arrow-up", href: "upload" },
  { id: "annotate", icon: "fa-object-group", href: "annotate" },
  { id: "dataset", icon: "fa-images", href: "dataset" },
  { id: "versions", icon: "fa-code-branch", href: "versions" },
  { id: "analytics", icon: "fa-heartbeat", href: "analytics" },
  { id: "classes", icon: "fa-list-ol", href: "classes" },
];

const MODEL_NAV: NavItem[] = [
  { id: "train", icon: "fa-circle-nodes", href: "train" },
  { id: "models", icon: "fa-diagram-project", href: "models" },
  { id: "nas", icon: "fa-wand-magic-sparkles", href: "nas" },
  { id: "test", icon: "fa-chart-bar", href: "test" },
];

const DEPLOY_NAV: NavItem[] = [
  { id: "deploy", icon: "fa-rocket", href: "deploy" },
];

function NavSection({
  title,
  items,
  active,
  projectSlug,
  routeQuery,
  datasetImageCount,
}: {
  title: string;
  items: NavItem[];
  active: ProjectNavId;
  projectSlug: string;
  routeQuery: { workspace?: string; group?: string };
  datasetImageCount: number;
}) {
  const { t } = useTranslation("projects");

  return (
    <div className="flex flex-col gap-0.5">
      <span className={pe.sidebarSectionLabel}>{title}</span>
      {items.map((item) => {
        const selected = active === item.id;
        const path = buildProjectSegmentHref(projectSlug, item.href, routeQuery);
        return (
          <Link
            key={item.id}
            to={path}
            className={cn(
              pe.sidebarNavItem,
              selected ? pe.sidebarNavActive : pe.sidebarNavIdle,
            )}
            aria-current={selected ? "page" : undefined}
          >
            <span
              className={cn(
                pe.sidebarNavIcon,
                selected ? pe.sidebarNavIconActive : pe.sidebarNavIconIdle,
              )}
              aria-hidden
            >
              <i className={cn("far", item.icon)} />
            </span>
            <span className="min-w-0 flex-1 truncate">{t(`sidebar.nav.${item.id}`)}</span>
            {item.id === "dataset" && datasetImageCount > 0 ? (
              <span className={pe.sidebarBadge}>{datasetImageCount}</span>
            ) : null}
          </Link>
        );
      })}
    </div>
  );
}

function formatWorkspaceFallbackName(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function useWorkspaceDisplayName(workspaceSlug?: string): string | null {
  const resolvedSlug = workspaceSlug ?? getActiveWorkspaceId() ?? undefined;
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    if (!resolvedSlug) return;

    let cancelled = false;
    void listWorkspaces()
      .then((list) => {
        if (cancelled) return;
        const match = list.find((w) => w.slug === resolvedSlug || w.id === resolvedSlug);
        setName(match?.name ?? formatWorkspaceFallbackName(resolvedSlug));
      })
      .catch(() => {
        if (!cancelled) setName(formatWorkspaceFallbackName(resolvedSlug));
      });

    return () => {
      cancelled = true;
    };
  }, [resolvedSlug]);

  if (!resolvedSlug) return null;
  return name;
}

export function ProjectSidebar({
  projectName,
  projectId,
  projectType,
  visibility,
  active,
  workspaceSlug,
  folderGroupSlug,
  updatedAt,
  onMetaChange,
}: {
  projectName: string;
  projectId?: string;
  projectType: ProjectTypeId;
  visibility: "public" | "private";
  active: ProjectNavId;
  workspaceSlug?: string;
  folderGroupSlug?: string;
  updatedAt?: string;
  onMetaChange?: (patch: { name?: string; visibility?: "public" | "private" }) => void;
}) {
  const { t } = useTranslation("projects");
  const { projectSlug = "" } = useParams<{ projectSlug: string }>();
  const [search] = useSearchParams();
  const hydrateProject = useMemo(
    () => (projectId ? ({ id: projectId, name: projectName } as const) : null),
    [projectId, projectName],
  );
  useHydrateProjectDataset(projectSlug, hydrateProject);
  const dataset = useProjectDataset(projectSlug);
  const datasetImageCount = dataset.serverImageTotal ?? dataset.images.length;
  const coverUrl = resolveProjectCoverDisplayUrl(projectSlug);
  const typeDef = PROJECT_TYPES.find((t) => t.id === projectType) ?? PROJECT_TYPES[0];
  const resolvedWorkspaceSlug = workspaceSlug ?? getActiveWorkspaceId() ?? undefined;
  const workspaceDisplayName = useWorkspaceDisplayName(resolvedWorkspaceSlug);
  const routeQuery = projectRouteQueryFromSearch(search);
  if (!routeQuery.workspace && resolvedWorkspaceSlug) routeQuery.workspace = resolvedWorkspaceSlug;
  const activeFolderSlug = routeQuery.group ?? folderGroupSlug;
  if (!routeQuery.group && folderGroupSlug) routeQuery.group = folderGroupSlug;
  const folderBack = useFolderBackContext(activeFolderSlug, resolvedWorkspaceSlug);
  const backHref = activeFolderSlug
    ? folderBack.listHref
    : buildProjectsListHref({ workspace: resolvedWorkspaceSlug });
  const backLabel = activeFolderSlug
    ? (folderBack.folderName ?? t("folder.currentFolder"))
    : (workspaceDisplayName ?? t("backToProjects"));
  const resolvedProjectId = projectId ?? projectSlug;
  const isMobile = useIsMobile();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const sidebarContent = (
    <>
      <header className={pe.sidebarHeader}>
        <Link id="projectBackLink" to={backHref} className={pe.sidebarWorkspaceBack}>
          <span className={cn(pe.sidebarNavIcon, pe.sidebarNavIconIdle)} aria-hidden>
            <i className="far fa-arrow-left" />
          </span>
          <span className="line-clamp-2 min-w-0 flex-1 text-left">{backLabel}</span>
        </Link>

        {coverUrl ? (
          <div
            className={pe.sidebarCover}
            style={{ backgroundImage: `url("${coverUrl}")` }}
            role="img"
            aria-label=""
          />
        ) : (
          <div className={pe.sidebarCoverEmpty} aria-hidden>
            <i className="far fa-image text-2xl" />
          </div>
        )}

        <Chip color="muted" className="w-fit gap-1.5 px-2.5 py-1 text-xs">
          <i
            className={cn("far", visibility === "public" ? "fa-globe" : "fa-lock")}
            aria-hidden
          />
          {typeDef!.label}
        </Chip>

        <ProjectSidebarTitleRow
          projectName={projectName}
          projectId={resolvedProjectId}
          projectSlug={projectSlug}
          projectType={projectType}
          visibility={visibility}
          workspaceSlug={resolvedWorkspaceSlug}
          updatedAt={updatedAt}
          onMetaChange={onMetaChange}
        />
      </header>

      <ScrollAreaFill className={cn(pe.sidebarNav, "p-2.5 md:p-3")}>
        <nav className="flex flex-col gap-4">
          <NavSection
            title={t("sidebar.sections.data")}
            items={DATA_NAV}
            active={active}
            projectSlug={projectSlug}
            routeQuery={routeQuery}
            datasetImageCount={datasetImageCount}
          />
          <NavSection
            title={t("sidebar.sections.model")}
            items={MODEL_NAV}
            active={active}
            projectSlug={projectSlug}
            routeQuery={routeQuery}
            datasetImageCount={datasetImageCount}
          />
          <NavSection
            title={t("sidebar.sections.deploy")}
            items={DEPLOY_NAV}
            active={active}
            projectSlug={projectSlug}
            routeQuery={routeQuery}
            datasetImageCount={datasetImageCount}
          />
        </nav>
      </ScrollAreaFill>
    </>
  );

  if (isMobile) {
    return (
      <>
        <button
          type="button"
          className="flex w-full items-center gap-2 bg-[var(--surface-container-low)] px-4 py-3 text-sm font-medium text-foreground md:hidden"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label={t("sidebar.openSidebar")}
        >
          <i className="far fa-bars text-base text-muted-foreground" aria-hidden />
          <span className="truncate">{projectName}</span>
        </button>
        <Sheet open={mobileDrawerOpen} onOpenChange={setMobileDrawerOpen}>
          <SheetContent
            side="left"
            variant="drawer"
            showCloseButton={false}
            className="w-[min(300px,85vw)] p-0 gap-0"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>{projectName}</SheetTitle>
            </SheetHeader>
            {sidebarContent}
          </SheetContent>
        </Sheet>
      </>
    );
  }

  return <aside className={pe.sidebarAside}>{sidebarContent}</aside>;
}

import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listWorkspaces } from "@/api/workspaces";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import {
  ShellMenuAction,
  ShellMenuDivider,
  ShellMenuPanel,
} from "@/components/shell/ShellMenuPanel";
import { rowMenuPanelClass } from "@/components/shell/rowMenuPanelClass";
import { shellListItemClass, shellMenuIcon, shellMenuIconClass } from "@/components/shell/shellNavLinkClass";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { PROJECT_TYPES, type ProjectTypeId } from "./projectTypes";
import { pe } from "./projectM3Classes";
import { useProjectDataset } from "./useProjectDataset";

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

type NavItem = { id: ProjectNavId; label: string; icon: string; href: string };

const DATA_NAV: NavItem[] = [
  { id: "upload", label: "上传数据", icon: "fa-arrow-up", href: "upload" },
  { id: "annotate", label: "标注", icon: "fa-object-group", href: "annotate" },
  { id: "dataset", label: "数据集", icon: "fa-images", href: "dataset" },
  { id: "versions", label: "版本", icon: "fa-rectangle-vertical-history", href: "versions" },
  { id: "analytics", label: "分析", icon: "fa-heartbeat", href: "analytics" },
  { id: "classes", label: "类别与标签", icon: "fa-list-ol", href: "classes" },
];

const MODEL_NAV: NavItem[] = [
  { id: "train", label: "训练", icon: "fa-circle-nodes", href: "train" },
  { id: "models", label: "模型", icon: "fa-chart-network", href: "models" },
  { id: "nas", label: "NAS", icon: "fa-wand-magic-sparkles", href: "nas" },
  { id: "test", label: "测试", icon: "fa-chart-bar", href: "test" },
];

const DEPLOY_NAV: NavItem[] = [
  { id: "deploy", label: "部署", icon: "fa-rocket", href: "deploy" },
];

function NavSection({
  title,
  items,
  active,
  projectSlug,
  workspaceSlug,
  datasetImageCount,
}: {
  title: string;
  items: NavItem[];
  active: ProjectNavId;
  projectSlug: string;
  workspaceSlug?: string;
  datasetImageCount: number;
}) {
  const ws = workspaceSlug ? `?workspace=${encodeURIComponent(workspaceSlug)}` : "";

  return (
    <div className="flex flex-col gap-0.5">
      <span className={pe.sidebarSectionLabel}>{title}</span>
      {items.map((item) => {
        const selected = active === item.id;
        const path =
          item.id === "upload"
            ? `/projects/${projectSlug}/upload${ws}`
            : `/projects/${projectSlug}/${item.href}${ws}`;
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
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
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

function ProjectSidebarTitleRow({
  projectName,
  projectId,
  visibility,
}: {
  projectName: string;
  projectId: string;
  visibility: "public" | "private";
}) {
  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`已复制${label}`);
    } catch {
      toast.error("复制失败");
    }
  }

  return (
    <div className={pe.sidebarProjectRow}>
      <span
        role="button"
        tabIndex={0}
        className={pe.sidebarProjectTitle}
        title={projectName}
        onClick={() => void copyText(projectName, "项目名称")}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") void copyText(projectName, "项目名称");
        }}
      >
        {projectName}
      </span>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-full text-muted-foreground shadow-none hover:bg-[var(--state-hover)] active:bg-[var(--state-pressed)] data-[state=open]:bg-[var(--menu-list-item-active-bg)] data-[state=open]:text-[var(--menu-list-item-active-fg)]"
            aria-label="打开项目菜单"
          >
            <i className="far fa-ellipsis-v fa-fw text-sm" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <ShellMenuPanel
          anchor="bottom end"
          variant="compact"
          className={cn(rowMenuPanelClass, "!min-w-[12rem] !gap-0")}
        >
            <ShellListMenuItem
              icon="fa-copy"
              label="复制项目 ID"
              onClick={() => void copyText(projectId, "项目 ID")}
            />
            <ShellMenuDivider />
            <ShellListMenuItem
              icon="fa-pencil"
              label="重命名项目"
              onClick={() => notifyComingSoon("重命名项目")}
            />
            <ShellMenuAction
              onSelect={() =>
                notifyComingSoon(visibility === "public" ? "设为私密" : "设为公开")
              }
            >
              <button
                type="button"
                role="menuitem"
                className={shellListItemClass({ className: "gap-2 px-3 py-1.5 font-normal" })}
              >
                <i className={cn(shellMenuIcon("fa-lock"), shellMenuIconClass())} aria-hidden />
                <span className="min-w-0 flex-1 truncate pt-0.5">
                  {visibility === "public" ? "设为私密" : "设为公开"}
                </span>
                {visibility === "public" ? (
                  <span className="pointer-events-none ml-1 inline-flex size-5 shrink-0 items-center justify-center rounded-[var(--radius-xs)] bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-400">
                    <i className="fas fa-lock text-[10px]" aria-hidden />
                  </span>
                ) : null}
              </button>
            </ShellMenuAction>
            <ShellListMenuItem
              icon="fa-book-open"
              label="项目概览"
              onClick={() => notifyComingSoon("项目概览")}
            />
            <ShellMenuDivider />
            <ShellListMenuItem
              icon="fa-trash-alt"
              label="移至回收站"
              danger
              onClick={() => notifyComingSoon("移至回收站")}
            />
          </ShellMenuPanel>
        </DropdownMenu>
    </div>
  );
}

export function ProjectSidebar({
  projectName,
  projectId,
  projectType,
  visibility,
  active,
  workspaceSlug,
}: {
  projectName: string;
  projectId?: string;
  projectType: ProjectTypeId;
  visibility: "public" | "private";
  active: ProjectNavId;
  workspaceSlug?: string;
}) {
  const { projectSlug = "" } = useParams<{ projectSlug: string }>();
  const dataset = useProjectDataset(projectSlug);
  const coverUrl = dataset.coverUrl ?? dataset.images[0]?.previewUrl ?? null;
  const typeDef = PROJECT_TYPES.find((t) => t.id === projectType) ?? PROJECT_TYPES[0];
  const resolvedWorkspaceSlug = workspaceSlug ?? getActiveWorkspaceId() ?? undefined;
  const workspaceDisplayName = useWorkspaceDisplayName(resolvedWorkspaceSlug);
  const backHref = resolvedWorkspaceSlug
    ? `/projects?workspace=${encodeURIComponent(resolvedWorkspaceSlug)}`
    : "/projects";
  const backLabel = workspaceDisplayName ?? "返回项目列表";
  const resolvedProjectId = projectId ?? projectSlug;

  return (
    <aside className={pe.sidebarAside}>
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

        <span className={cn(pe.filterChip, "w-fit gap-1.5 px-2.5 py-1 text-xs")}>
          <i
            className={cn("far", visibility === "public" ? "fa-globe" : "fa-lock")}
            aria-hidden
          />
          {typeDef.label}
        </span>

        <ProjectSidebarTitleRow
          projectName={projectName}
          projectId={resolvedProjectId}
          visibility={visibility}
        />
      </header>

      <nav className={pe.sidebarNav}>
        <NavSection
          title="数据"
          items={DATA_NAV}
          active={active}
          projectSlug={projectSlug}
          workspaceSlug={workspaceSlug}
          datasetImageCount={dataset.images.length}
        />
        <NavSection
          title="模型"
          items={MODEL_NAV}
          active={active}
          projectSlug={projectSlug}
          workspaceSlug={workspaceSlug}
          datasetImageCount={dataset.images.length}
        />
        <NavSection
          title="部署"
          items={DEPLOY_NAV}
          active={active}
          projectSlug={projectSlug}
          workspaceSlug={workspaceSlug}
          datasetImageCount={dataset.images.length}
        />
      </nav>
    </aside>
  );
}

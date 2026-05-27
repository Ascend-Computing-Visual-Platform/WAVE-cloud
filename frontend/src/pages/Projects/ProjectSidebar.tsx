import { Link, useParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { PROJECT_TYPES, type ProjectTypeId } from "./projectTypes";
import { pe } from "./projectM3Classes";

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
}: {
  title: string;
  items: NavItem[];
  active: ProjectNavId;
  projectSlug: string;
  workspaceSlug?: string;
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
            {item.id === "dataset" ? (
              <span className={pe.sidebarBadge}>0</span>
            ) : null}
          </Link>
        );
      })}
    </div>
  );
}

export function ProjectSidebar({
  projectName,
  projectType,
  visibility,
  active,
  workspaceSlug,
}: {
  projectName: string;
  projectType: ProjectTypeId;
  visibility: "public" | "private";
  active: ProjectNavId;
  workspaceSlug?: string;
}) {
  const { projectSlug = "" } = useParams<{ projectSlug: string }>();
  const typeDef = PROJECT_TYPES.find((t) => t.id === projectType) ?? PROJECT_TYPES[0];
  const backHref = workspaceSlug
    ? `/projects?workspace=${encodeURIComponent(workspaceSlug)}`
    : "/projects";

  return (
    <aside className={pe.sidebarAside}>
      <div className={pe.sidebarHeader}>
        <Link to={backHref} className={pe.sidebarBack}>
          <i className="far fa-arrow-left text-sm" aria-hidden />
          返回项目列表
        </Link>

        <div className="flex flex-col gap-3">
          <span className={pe.sidebarTypeChip}>
            <i
              className={visibility === "public" ? "far fa-globe" : "far fa-lock"}
              aria-hidden
            />
            {typeDef.label}
          </span>

          <div className={pe.sidebarCover}>
            <div
              className="absolute inset-0 opacity-90"
              style={{ background: typeDef.gradient }}
              aria-hidden
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[var(--surface-container-high)] via-transparent to-transparent"
              aria-hidden
            />
            <i className="far fa-image relative z-10 text-3xl text-white/90" aria-hidden />
          </div>

          <p className={cn("truncate px-1", pe.titleSm)} title={projectName}>
            {projectName}
          </p>
        </div>
      </div>

      <nav className={pe.sidebarNav}>
        <NavSection
          title="数据"
          items={DATA_NAV}
          active={active}
          projectSlug={projectSlug}
          workspaceSlug={workspaceSlug}
        />
        <NavSection
          title="模型"
          items={MODEL_NAV}
          active={active}
          projectSlug={projectSlug}
          workspaceSlug={workspaceSlug}
        />
        <NavSection
          title="部署"
          items={DEPLOY_NAV}
          active={active}
          projectSlug={projectSlug}
          workspaceSlug={workspaceSlug}
        />
      </nav>
    </aside>
  );
}

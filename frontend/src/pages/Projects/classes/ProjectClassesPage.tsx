import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useResolveProject } from "../shared/useResolveProject";
import { useProjectDataset } from "../shared/useProjectDataset";
import { ProjectSidebar } from "../shared/ProjectSidebar";
import { buildProjectSegmentHref, buildProjectsListHref } from "../shared/projectRouteQuery";
import type { ProjectSummary } from "@/types/workspace";
import type { ProjectTypeId } from "../shared/projectTypes";

type SortMode = "alpha" | "count";

interface ClassEntry {
  name: string;
  count: number;
  color: string;
}

const CLASS_COLORS = [
  "#FF6B6B", "#4ECDC4", "#45B7D1", "#96CEB4", "#FFEAA7",
  "#DDA0DD", "#98D8C8", "#F7DC6F", "#BB8FCE", "#85C1E9",
  "#F8C471", "#82E0AA", "#F1948A", "#AED6F1", "#D7BDE2",
  "#A3E4D7", "#FAD7A0", "#ABEBC6", "#F5B7B1", "#D2B4DE",
];

function classColor(index: number): string {
  return CLASS_COLORS[index % CLASS_COLORS.length]!;
}

export function ProjectClassesPage() {
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const { t } = useTranslation("projects");
  const { project, loading, routeQuery, workspaceSlug } = useResolveProject(projectSlug);
  const dataset = useProjectDataset(projectSlug);
  const [metaPatch, setMetaPatch] = useState<Partial<ProjectSummary>>({});
  const [selectedClasses, setSelectedClasses] = useState<Set<string>>(new Set());
  const [sortMode, setSortMode] = useState<SortMode>("alpha");

  const resolvedProject = project ? { ...project, ...metaPatch } : null;
  const projectType = (project?.type ?? "object-detection") as ProjectTypeId;
  const visibility = project?.visibility ?? "private";

  function handleProjectMetaChange(patch: { name?: string; visibility?: "public" | "private" }) {
    setMetaPatch((prev) => ({ ...prev, ...patch }));
  }

  const uploadHref = projectSlug
    ? buildProjectSegmentHref(projectSlug, "upload", routeQuery)
    : buildProjectsListHref(routeQuery);

  // Extract classes from annotation data
  const classes: ClassEntry[] = useMemo(() => {
    const map = new Map<string, { count: number }>();
    const annotations = dataset.annotationsByImageId ?? {};

    for (const [, annData] of Object.entries(annotations)) {
      if (!annData) continue;
      const items = Array.isArray(annData) ? annData : [annData];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const label = (item as Record<string, unknown>).label ?? (item as Record<string, unknown>).class;
        if (typeof label === "string" && label.trim()) {
          const name = label.trim();
          const entry = map.get(name) ?? { count: 0 };
          entry.count++;
          map.set(name, entry);
        }
      }
    }

    // Also check annotation payloads for polygon labels
    for (const [, annData] of Object.entries(annotations)) {
      if (!annData || typeof annData !== "object") continue;
      const payload = (annData as Record<string, unknown>).annotationPayload ?? (annData as Record<string, unknown>).result;
      if (!payload) continue;
      const results = Array.isArray(payload) ? payload : [payload];
      for (const r of results) {
        if (!r || typeof r !== "object") continue;
        const value = r as Record<string, unknown>;
        const polyLabels = value.value as Record<string, unknown> | undefined;
        const labels = polyLabels?.polygonlabels as string[] | undefined;
        if (labels) {
          for (const l of labels) {
            const name = l.trim();
            if (name) {
              const entry = map.get(name) ?? { count: 0 };
              entry.count++;
              map.set(name, entry);
            }
          }
        }
      }
    }

    return Array.from(map.entries())
      .map(([name, { count }], i) => ({ name, count, color: classColor(i) }))
      .sort((a, b) =>
        sortMode === "alpha"
          ? a.name.localeCompare(b.name, "zh-CN")
          : b.count - a.count || a.name.localeCompare(b.name, "zh-CN"),
      );
  }, [dataset.annotationsByImageId, sortMode]);

  const allSelected = classes.length > 0 && classes.every((c) => selectedClasses.has(c.name));
  const someSelected = selectedClasses.size > 0;

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedClasses(new Set());
    } else {
      setSelectedClasses(new Set(classes.map((c) => c.name)));
    }
  }

  function toggleClass(name: string) {
    setSelectedClasses((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  if (!projectSlug) {
    return <Navigate to={buildProjectsListHref(routeQuery)} replace />;
  }

  if (loading) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center p-8">
        <Skeleton className="h-64 w-full max-w-3xl" />
      </div>
    );
  }

  if (!resolvedProject) {
    return <Navigate to={buildProjectsListHref(routeQuery)} replace />;
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background md:flex-row">
      <ProjectSidebar
        projectName={resolvedProject.name}
        projectId={resolvedProject.id}
        projectType={projectType}
        visibility={visibility}
        active="classes"
        workspaceSlug={workspaceSlug}
        folderGroupSlug={routeQuery.group}
        updatedAt={resolvedProject.updated_at}
        onMetaChange={handleProjectMetaChange}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 border-b border-[var(--divider)] px-6 py-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <i className="far fa-list-ol text-xl text-foreground" aria-hidden />
              <div>
                <h1 className="text-xl font-semibold text-foreground">{t("classesPage.title")}</h1>
                <p className="text-sm text-muted-foreground">{t("classesPage.description")}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="gap-1.5">
                    <i className="far fa-arrow-down-wide-short text-xs" />
                    <span>{t("classesPage.sortBy")}</span>
                    <span className="font-medium text-foreground">
                      {sortMode === "alpha" ? t("classesPage.sortAlpha") : t("classesPage.sortCount")}
                    </span>
                    <i className="far fa-chevron-down text-[10px] opacity-50" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44 rounded-[var(--radius-lg)] bg-[var(--surface-container-highest)] p-1.5">
                  <button
                    type="button"
                    className={cn(
                      "flex w-full items-center rounded-[var(--radius-md)] px-3 py-2 text-left text-sm transition-colors",
                      sortMode === "alpha"
                        ? "bg-secondary text-foreground font-medium"
                        : "text-foreground hover:bg-[var(--state-hover)]",
                    )}
                    onClick={() => setSortMode("alpha")}
                  >
                    {t("classesPage.sortAlpha")}
                  </button>
                  <button
                    type="button"
                    className={cn(
                      "flex w-full items-center rounded-[var(--radius-md)] px-3 py-2 text-left text-sm transition-colors",
                      sortMode === "count"
                        ? "bg-secondary text-foreground font-medium"
                        : "text-foreground hover:bg-[var(--state-hover)]",
                    )}
                    onClick={() => setSortMode("count")}
                  >
                    {t("classesPage.sortCount")}
                  </button>
                </DropdownMenuContent>
              </DropdownMenu>

              {someSelected ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setSelectedClasses(new Set())}
                >
                  <i className="far fa-trash-can text-xs" />
                  {t("classesPage.deleteSelected")}
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Table */}
        <ScrollAreaFill className="min-h-0 flex-1">
          <div className="p-6">
            {classes.length > 0 ? (
              <div className="overflow-hidden rounded-[var(--radius-lg)] bg-[var(--surface-container)]">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-[var(--divider)] bg-muted/50">
                      <th className="w-16 px-4 py-3 text-left">
                        <span className="text-xs font-medium text-muted-foreground">{t("classesPage.color")}</span>
                      </th>
                      <th className="px-4 py-3 text-left">
                        <span className="text-xs font-medium text-muted-foreground">{t("classesPage.className")}</span>
                      </th>
                      <th className="w-24 px-4 py-3 text-right">
                        <span className="text-xs font-medium text-muted-foreground">{t("classesPage.count")}</span>
                      </th>
                      <th className="w-24 px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <span className="text-xs font-medium text-muted-foreground">{t("classesPage.modify")}</span>
                          <Checkbox
                            checked={allSelected}
                            onCheckedChange={toggleSelectAll}
                            aria-label={t("classesPage.selectAll")}
                          />
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {classes.map((cls) => (
                      <tr
                        key={cls.name}
                        className="border-b border-[var(--divider)] transition-colors hover:bg-[var(--state-hover)] last:border-b-0"
                      >
                        <td className="px-4 py-3">
                          <div
                            className="h-4 w-4 rounded-full ring-1 ring-border"
                            style={{ backgroundColor: cls.color }}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm font-medium text-foreground">{cls.name}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                            {t("classesPage.countLabel", { count: cls.count })}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Checkbox
                            checked={selectedClasses.has(cls.name)}
                            onCheckedChange={() => toggleClass(cls.name)}
                            aria-label={`${t("classesPage.modify")}: ${cls.name}`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-[var(--outline-variant)] bg-[var(--surface-container)]/50 px-6 py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                  <i className="far fa-list-ol text-xl text-muted-foreground/60" aria-hidden />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-foreground">{t("classesPage.noClasses")}</h3>
                <p className="mt-2 max-w-sm text-sm text-muted-foreground">{t("classesPage.noClassesHint")}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4 gap-1.5"
                  asChild
                >
                  <a href={uploadHref}>
                    <i className="far fa-upload text-xs" />
                    {t("classesPage.addClass")}
                  </a>
                </Button>
              </div>
            )}
          </div>
        </ScrollAreaFill>
      </div>
    </div>
  );
}

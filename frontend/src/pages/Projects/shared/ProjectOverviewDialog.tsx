import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getProject } from "@/api/projects";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ProjectSummary } from "@/types/workspace";
import { PROJECT_TYPES, type ProjectTypeId } from "./projectTypes";

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function OverviewRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <span className="shrink-0 text-sm text-muted-foreground">{label}</span>
      <span className="min-w-0 text-sm font-medium text-foreground sm:text-right">{value}</span>
    </div>
  );
}

export function ProjectOverviewDialog({
  open,
  onOpenChange,
  workspaceSlug,
  projectSlug,
  projectType,
  fallbackName,
  fallbackId,
  fallbackVisibility,
  fallbackUpdatedAt,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceSlug?: string;
  projectSlug: string;
  projectType: ProjectTypeId;
  fallbackName: string;
  fallbackId: string;
  fallbackVisibility: "public" | "private";
  fallbackUpdatedAt?: string;
}) {
  const { t } = useTranslation("projects");
  const { t: tc } = useTranslation("common");
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<ProjectSummary | null>(null);

  const typeDef = PROJECT_TYPES.find((p) => p.id === projectType) ?? PROJECT_TYPES[0]!;
  const typeLabel = t(`types.${projectType}`, { defaultValue: typeDef.label });
  const name = detail?.name ?? fallbackName;
  const projectId = detail?.id ?? fallbackId;
  const visibility = detail?.visibility ?? fallbackVisibility;
  const description = detail?.description ?? null;
  const updatedAt = detail?.updated_at ?? fallbackUpdatedAt;
  const createdAt = detail?.created_at;

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const project = await getProject(projectSlug, workspaceSlug);
        if (!cancelled) setDetail(project);
      } catch {
        if (!cancelled) setDetail(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, projectSlug, workspaceSlug]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setDetail(null);
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "gap-0 overflow-hidden p-0 sm:max-w-lg",
          "rounded-[var(--radius-lg)] border-[var(--outline-variant)] bg-card shadow-xl",
        )}
      >
        <div className="flex items-center justify-between gap-3 px-6 py-5">
          <DialogTitle className="m-0 flex flex-1 items-center gap-3 pr-6 text-lg font-semibold text-foreground">
            <i className="far fa-book-open text-muted-foreground" aria-hidden />
            <span className="flex-1">{t("overviewDialog.title")}</span>
          </DialogTitle>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="size-6 shrink-0 rounded-full text-muted-foreground shadow-none hover:bg-red-500/10 hover:text-red-500 dark:hover:bg-red-400/20 dark:hover:text-red-300"
            aria-label={tc("close")}
            onClick={() => handleOpenChange(false)}
          >
            <i className="fal fa-times" aria-hidden />
          </Button>
        </div>

        <div className="flex flex-col gap-4 p-6">
          {loading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-5 w-full" />
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-5 w-3/5" />
            </div>
          ) : (
            <>
              <OverviewRow label={t("overviewDialog.projectName")} value={name} />
              <OverviewRow label={t("overviewDialog.projectId")} value={projectId} />
              <OverviewRow label={t("overviewDialog.slug")} value={projectSlug} />
              <OverviewRow label={t("overviewDialog.type")} value={typeLabel} />
              <OverviewRow
                label={t("overviewDialog.visibility")}
                value={
                  visibility === "public" ? t("visibility.public") : t("visibility.private")
                }
              />
              {description ? (
                <OverviewRow label={t("overviewDialog.description")} value={description} />
              ) : null}
              <OverviewRow label={t("overviewDialog.createdAt")} value={formatDate(createdAt)} />
              <OverviewRow label={t("overviewDialog.updatedAt")} value={formatDate(updatedAt)} />
            </>
          )}
        </div>

        <div className="flex justify-end border-t border-[var(--outline-variant)] px-6 py-4">
          <Button
            type="button"
            size="sm"
            className="rounded-[var(--radius-sm)] px-6 shadow-none"
            onClick={() => handleOpenChange(false)}
          >
            {tc("close")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

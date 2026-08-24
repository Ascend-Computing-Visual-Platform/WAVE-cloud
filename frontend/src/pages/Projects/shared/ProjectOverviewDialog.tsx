import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { getProject } from "@/api/projects";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProjectSummary } from "@/types/workspace";
import {
  M3DialogBody,
  M3DialogFooter,
  M3DialogFrame,
  M3DialogHeader,
} from "@/components/dialogs/M3DialogShell";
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
    <M3DialogFrame open={open} onOpenChange={handleOpenChange}>
      <M3DialogHeader
        title={t("overviewDialog.title")}
        icon="far fa-book-open"
        onClose={() => handleOpenChange(false)}
        closeLabel={tc("close")}
      />

      <M3DialogBody>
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
      </M3DialogBody>

      <M3DialogFooter
        cancelLabel={tc("close")}
        confirmLabel={tc("close")}
        onCancel={() => handleOpenChange(false)}
        onConfirm={() => handleOpenChange(false)}
        singleButton
      />
    </M3DialogFrame>
  );
}

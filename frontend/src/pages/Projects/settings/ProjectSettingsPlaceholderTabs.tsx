import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";

export function CollaboratorsTab() {
  const { t } = useTranslation("projects");
  return (
    <EmptyState
      title={t("settings.collaboratorsTitle")}
      description={t("settings.collaboratorsDesc")}
    />
  );
}

export function DangerZoneTab() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  return (
    <div className="rounded-[var(--radius-md)] border border-red-200 bg-red-50 p-4 dark:border-red-800/40 dark:bg-red-950/30">
      <h2 className="text-lg font-medium text-red-800 dark:text-red-300">{t("settings.dangerZoneTitle")}</h2>
      <p className="mt-2 text-sm text-red-700 dark:text-red-400">
        {t("settings.dangerZoneDesc", { project: projectSlug ?? "" })}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled
          className="gap-1.5"
        >
          <i className="far fa-box-archive text-xs" aria-hidden />
          {t("settings.archiveProject")}
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled
          className="gap-1.5"
        >
          <i className="far fa-trash-alt text-xs" aria-hidden />
          {t("settings.deleteProject")}
        </Button>
      </div>
    </div>
  );
}

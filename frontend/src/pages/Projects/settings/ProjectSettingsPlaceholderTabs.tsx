import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { dangerZoneCardClass } from "@/lib/m3Classes";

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
    <div className={dangerZoneCardClass}>
      <h2 className="text-base font-semibold text-destructive">{t("settings.dangerZoneTitle")}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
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

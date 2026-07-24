import { useTranslation } from "react-i18next";

export function DeployBatchPanel() {
  const { t } = useTranslation("deploy");

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-medium text-foreground">
          <i className="far fa-layer-group text-muted-foreground" aria-hidden />
          {t("batch.title")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("batch.description")}
        </p>
      </div>

      <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none flex flex-col items-center justify-center gap-3 py-16">
        <i className="far fa-layer-group text-4xl text-muted-foreground/30" aria-hidden />
        <p className="text-sm text-muted-foreground">{t("batch.comingSoon")}</p>
        <p className="max-w-md text-center text-xs text-muted-foreground/70">
          {t("batch.comingSoonDesc")}
        </p>
      </div>
    </div>
  );
}

import { useTranslation } from "react-i18next";
import { Card } from "@/components/ui/card";

export function DeployEdgePanel() {
  const { t } = useTranslation("deploy");

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-medium text-foreground">
          <i className="far fa-microchip text-muted-foreground" aria-hidden />
          {t("edge.title")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("edge.description")}
        </p>
      </div>

      <Card className="flex flex-col items-center justify-center gap-3 py-16">
        <i className="far fa-microchip text-4xl text-muted-foreground/30" aria-hidden />
        <p className="text-sm text-muted-foreground">{t("edge.comingSoon")}</p>
        <p className="max-w-md text-center text-xs text-muted-foreground/70">
          {t("edge.comingSoonDesc")}
        </p>
      </Card>
    </div>
  );
}

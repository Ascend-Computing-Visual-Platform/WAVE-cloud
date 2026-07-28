import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { useResolveProject } from "../shared/useResolveProject";
import { ProjectPageHeader } from "../shared/ProjectPageHeader";

const DEPLOY_CARDS = [
  {
    icon: "fa-rocket",
    titleKey: "deployApi",
    descKey: "deployApiDesc",
    actionKey: "deployApi",
    variant: "default" as const,
  },
  {
    icon: "fa-microchip",
    titleKey: "deployEdge",
    descKey: "deployEdgeDesc",
    actionKey: "deployEdge",
    variant: "secondary" as const,
  },
  {
    icon: "fa-layer-group",
    titleKey: "deployBatch",
    descKey: "deployBatchDesc",
    actionKey: "deployBatch",
    variant: "secondary" as const,
  },
];

export function ProjectDeployPage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const { project } = useResolveProject(projectSlug);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ProjectPageHeader icon="far fa-rocket" title={t("deploy.title")} />
      <ScrollAreaFill>
        <div className="flex flex-col gap-6 p-4 md:p-6">
          <p className="text-sm text-muted-foreground">
            {t("deploy.description", { name: project?.name ?? projectSlug })}
          </p>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {DEPLOY_CARDS.map((card) => (
              <div
                key={card.titleKey}
                className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none transition-colors hover:border-white/[0.12]"
              >
                <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <i className={`far ${card.icon}`} />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-foreground">{t(`deploy.${card.titleKey}`)}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{t(`deploy.${card.descKey}`)}</p>
                <Button
                  variant={card.variant}
                  size="sm"
                  className="mt-4 gap-1.5"
                  onClick={() => toast.info(t("deploy.comingSoon"))}
                >
                  <i className={`far ${card.icon} text-xs`} />
                  {t(`deploy.${card.actionKey}`)}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </ScrollAreaFill>
    </div>
  );
}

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
    desc: "Get a production-ready inference endpoint for your trained model.",
    action: "Deploy API",
    variant: "default" as const,
  },
  {
    icon: "fa-microchip",
    titleKey: "deployEdge",
    desc: "Export your model to run on edge devices (Jetson, Raspberry Pi, etc.).",
    action: "Export Model",
    variant: "secondary" as const,
  },
  {
    icon: "fa-layer-group",
    titleKey: "deployBatch",
    desc: "Run inference on a large set of images in batch mode.",
    action: "Start Batch Job",
    variant: "secondary" as const,
  },
];

export function ProjectDeployPage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();
  const { project } = useResolveProject(projectSlug);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ProjectPageHeader icon="far fa-rocket" title="部署" />
      <ScrollAreaFill>
        <div className="flex flex-col gap-6 p-4 md:p-6">
          <p className="text-sm text-muted-foreground">
            部署 {project?.name ?? projectSlug} 为 API、边缘设备或批量推理。
          </p>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {DEPLOY_CARDS.map((card) => (
              <div
                key={card.titleKey}
                className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-5 shadow-none transition-all hover:border-white/[0.12] hover:bg-[var(--state-hover)]"
              >
                <div className="flex items-start justify-between">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <i className={`far ${card.icon}`} />
                  </div>
                  <i className="far fa-arrow-right text-sm text-muted-foreground mt-1" aria-hidden />
                </div>
                <h3 className="mt-4 text-sm font-semibold text-foreground">{card.titleKey}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{card.desc}</p>
                <Button
                  variant={card.variant}
                  size="sm"
                  className="mt-4 gap-1.5"
                  onClick={() => toast.info("部署功能开发中")}
                >
                  <i className={`far ${card.icon} text-xs`} />
                  {card.action}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </ScrollAreaFill>
    </div>
  );
}

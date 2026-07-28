import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { useResolveProject } from "../shared/useResolveProject";
import { ProjectPageHeader } from "../shared/ProjectPageHeader";

export function ProjectDeployPage() {
  const { t } = useTranslation("projects");
  const { projectSlug } = useParams<{ projectSlug: string }>();

  const { project } = useResolveProject(projectSlug);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ProjectPageHeader icon="far fa-rocket" title={t("sidebar.nav.deploy")} />
      <div className="min-h-0 flex-1 overflow-hidden">
        <ScrollAreaFill>
          <div className="mx-auto flex max-w-3xl flex-col gap-6 p-6">
            <p className="text-sm text-muted-foreground">
              Deploy {project?.name ?? projectSlug} as an API, to edge devices, or in batch.
            </p>

            <div className="rounded-lg border border-[var(--outline-variant)] bg-card p-6">
              <h3 className="text-lg font-medium">Deploy as API</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Get a production-ready inference endpoint for your trained model.
              </p>
              <Button className="mt-4 gap-2" size="toolbar">
                <i className="far fa-rocket" />
                Deploy API
              </Button>
            </div>

            <div className="rounded-lg border border-[var(--outline-variant)] bg-card p-6">
              <h3 className="text-lg font-medium">Deploy to Edge</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Export your model to run on edge devices (Jetson, Raspberry Pi, etc.).
              </p>
              <Button variant="secondary" className="mt-4 gap-2" size="toolbar">
                <i className="far fa-microchip" />
                Export Model
              </Button>
            </div>

            <div className="rounded-lg border border-[var(--outline-variant)] bg-card p-6">
              <h3 className="text-lg font-medium">Batch Inference</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Run inference on a large set of images in batch mode.
              </p>
              <Button variant="secondary" className="mt-4 gap-2" size="toolbar">
                <i className="far fa-layer-group" />
                Start Batch Job
              </Button>
            </div>
          </div>
        </ScrollAreaFill>
      </div>
    </div>
  );
}

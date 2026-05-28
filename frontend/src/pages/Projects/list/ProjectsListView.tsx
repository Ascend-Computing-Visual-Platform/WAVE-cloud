import { Button } from "@/components/ui/button";
import { StaggerItem, StaggerList } from "@/components/motion/StaggerList";
import { useTranslation } from "react-i18next";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectCard } from "./ProjectCard";

export function ProjectsListView({
  projects,
  onNewProject,
}: {
  projects: ProjectSummary[];
  onNewProject: () => void;
}) {
  const { t } = useTranslation("projects");

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 md:px-8 md:py-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium tracking-wide text-primary uppercase">{t("listEyebrow")}</p>
          <h1 className="mt-1 text-2xl font-normal leading-8 text-foreground">{t("listTitle")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("listSubtitle")}</p>
        </div>
        <Button onClick={onNewProject} className="rounded-[var(--radius-full)]">
          <i className="far fa-plus mr-1.5" aria-hidden />
          {t("newProject")}
        </Button>
      </div>
      <StaggerList
        enabled={projects.length > 0}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      >
        {projects.map((p) => (
          <StaggerItem key={p.id}>
            <ProjectCard project={p} />
          </StaggerItem>
        ))}
      </StaggerList>
    </div>
  );
}

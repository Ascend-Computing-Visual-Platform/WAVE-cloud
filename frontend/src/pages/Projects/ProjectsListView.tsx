import { Button } from "@/components/ui/button";
import { StaggerItem, StaggerList } from "@/components/motion/StaggerList";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectCard } from "./ProjectCard";

export function ProjectsListView({
  projects,
  onNewProject,
}: {
  projects: ProjectSummary[];
  onNewProject: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 md:px-8 md:py-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium tracking-wide text-primary uppercase">项目</p>
          <h1 className="mt-1 text-2xl font-normal leading-8 text-foreground">你的项目</h1>
          <p className="mt-2 text-sm text-muted-foreground">管理数据集与训练任务</p>
        </div>
        <Button onClick={onNewProject} className="rounded-[var(--radius-full)]">
          <i className="far fa-plus mr-1.5" aria-hidden />
          新建项目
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

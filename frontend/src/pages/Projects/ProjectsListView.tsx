import { Btn } from "@/components/ui/Btn";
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
          <h1 className="text-base font-semibold text-primary">Projects</h1>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">你的项目</h2>
          <p className="mt-2 text-sm text-muted-foreground">管理数据集与训练任务</p>
        </div>
        <Btn onClick={onNewProject}>
          <i className="far fa-plus mr-1.5" aria-hidden />
          新建项目
        </Btn>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {projects.map((p) => (
          <ProjectCard key={p.id} project={p} />
        ))}
      </div>
    </div>
  );
}

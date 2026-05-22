import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { createProject, listProjects } from "@/api/projects";
import { Btn } from "@/components/ui/Btn";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";
import { Skeleton } from "@/components/ui/Skeleton";
import type { ProjectSummary } from "@/types/workspace";
import { ProjectCard } from "./ProjectCard";

export function ProjectsHomePage() {
  const [search] = useSearchParams();
  const workspaceId = search.get("workspace") ?? undefined;
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const data = await listProjects(workspaceId);
        if (!cancelled) setProjects(data);
      } catch (e) {
        if (!cancelled) toast.error(e instanceof Error ? e.message : "加载失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  async function onCreate() {
    if (!name.trim()) return;
    try {
      const p = await createProject(name.trim(), workspaceId);
      setProjects((prev) => [p, ...prev]);
      setName("");
      toast.success("项目已创建");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建失败");
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="项目"
        description="计算机视觉项目与数据集"
        actions={
          <div className="flex gap-2">
            <input
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="项目名称"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Btn onClick={() => void onCreate()}>新建项目</Btn>
          </div>
        }
      />
      {loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {projects.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>
      )}
    </PageContainer>
  );
}

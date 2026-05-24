import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { createWorkspace, listWorkspaces } from "@/api/workspaces";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";
import { StaggerItem, StaggerList } from "@/components/motion/StaggerList";
import { Skeleton } from "@/components/ui/Skeleton";
import type { WorkspaceSummary } from "@/types/workspace";

export function WorkspacesPage() {
  const [list, setList] = useState<WorkspaceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");

  const refresh = async () => {
    setLoading(true);
    try {
      setList(await listWorkspaces());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const data = await listWorkspaces();
        if (!cancelled) setList(data);
      } catch (e) {
        if (!cancelled) toast.error(e instanceof Error ? e.message : "加载失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onCreate() {
    if (!name.trim()) return;
    try {
      await createWorkspace(name.trim());
      setName("");
      await refresh();
      toast.success("工作区已创建");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建失败");
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="工作区"
        description="管理你的团队与项目空间"
        actions={
          <div className="flex gap-2">
            <input
              className="rounded-lg border border-border px-3 py-2 text-sm"
              placeholder="新工作区名称"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Button onClick={() => void onCreate()}>创建工作区</Button>
          </div>
        }
      />
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : (
        <StaggerList
          enabled={list.length > 0}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {list.map((w) => (
            <StaggerItem key={w.id}>
              <Link to={`/projects?workspace=${w.slug}`}>
                <Card className="transition-colors hover:bg-[var(--state-hover)]">
                  <h3 className="font-semibold text-foreground">{w.name}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {w.plan} · {w.member_count} 成员
                  </p>
                </Card>
              </Link>
            </StaggerItem>
          ))}
        </StaggerList>
      )}
    </PageContainer>
  );
}

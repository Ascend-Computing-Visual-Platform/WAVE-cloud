<<<<<<< Updated upstream
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { createWorkspace, listWorkspaces } from "@/api/workspaces";
import { Btn } from "@/components/ui/Btn";
import { Card } from "@/components/ui/Card";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/ui/PageHeader";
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
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="新工作区名称"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Btn onClick={() => void onCreate()}>创建工作区</Btn>
          </div>
        }
      />
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((w) => (
            <Link key={w.id} to={`/projects?workspace=${w.id}`}>
              <Card className="transition-shadow hover:shadow-md">
                <h3 className="font-semibold text-gray-900">{w.name}</h3>
                <p className="mt-1 text-xs text-gray-500">
                  {w.plan} · {w.member_count} 成员
                </p>
              </Card>
=======
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/Skeleton";
import { createWorkspace, listWorkspaces } from "@/api/workspaces";
import type { WorkspaceItem } from "@/types/workspace";

export function WorkspacesPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<WorkspaceItem[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listWorkspaces());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onCreate() {
    if (!name.trim()) return;
    const ws = await createWorkspace(name.trim());
    navigate(`/workspaces/${ws.slug}/projects`);
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <p className="mt-1 text-sm text-[var(--color-text-muted)]">管理工作区与项目</p>
      <div className="mt-6 flex gap-2">
        <input
          className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="新工作区名称"
        />
        <button
          type="button"
          className="rounded-[var(--radius-sm)] bg-[var(--color-brand)] px-4 py-2 text-sm text-white"
          onClick={() => void onCreate()}
        >
          创建工作区
        </button>
      </div>
      {loading ? (
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((w) => (
            <Link
              key={w.id}
              to={`/workspaces/${w.slug}/projects`}
              className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-white p-5 shadow-sm hover:border-[var(--color-brand)]"
            >
              <div className="font-medium">{w.display_name}</div>
              <p className="mt-2 text-xs text-[var(--color-text-muted)]">
                {w.project_count ?? 0} 项目 · {w.member_count ?? 0} 成员
              </p>
>>>>>>> Stashed changes
            </Link>
          ))}
        </div>
      )}
<<<<<<< Updated upstream
    </PageContainer>
=======
    </div>
>>>>>>> Stashed changes
  );
}

import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { getSessionUsername } from "@/lib/sessionUser";
import { createWorkflow, deleteWorkflow, listWorkflows } from "@/api/workflows";
import { getActiveWorkspaceId } from "@/components/shell/workspaceActiveStorage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/Skeleton";
import type { WorkflowSummary } from "@/api/workflows";
import { WorkflowListCard } from "./WorkflowListCard";
import { WorkflowListTable, WorkflowListTableSkeleton } from "./WorkflowListTable";

type ViewMode = "grid" | "list";

/** 带文案的 M3 按钮统一最小宽度，避免长短不一 */
const TOOLBAR_LABEL_BTN =
  "min-w-[7.25rem] justify-center gap-1.5 px-4 [&>span]:max-w-[5.5rem] [&>span]:truncate";

export function WorkflowsListPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const legacySlug = searchParams.get("workflowUrl");
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<ViewMode>("grid");
  const [creating, setCreating] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const username = getSessionUsername();
  const avatarUrl = localStorage.getItem("avatar_url");
  const workspaceId = getActiveWorkspaceId();

  useEffect(() => {
    if (legacySlug) {
      navigate(`/workflows/${encodeURIComponent(legacySlug)}`, { replace: true });
    }
  }, [legacySlug, navigate]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const data = await listWorkflows(workspaceId);
        if (!cancelled) setWorkflows(data);
      } catch (e) {
        if (!cancelled) toast.error(e instanceof Error ? e.message : "加载工作流失败");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return workflows;
    return workflows.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.url_slug.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q),
    );
  }, [workflows, query]);

  const selectedCount = selectedIds.size;

  function toggleWorkflowSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  async function handleBatchDelete() {
    const targets = workflows.filter((w) => selectedIds.has(w.id));
    if (!targets.length) return;
    if (!window.confirm(`确定删除已选的 ${targets.length} 个工作流？`)) return;
    try {
      await Promise.all(targets.map((w) => deleteWorkflow(w.url_slug)));
      setWorkflows((prev) => prev.filter((w) => !selectedIds.has(w.id)));
      clearSelection();
      toast.success(`已删除 ${targets.length} 个工作流`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "批量删除失败");
    }
  }

  async function handleCreate() {
    setCreating(true);
    try {
      const w = await createWorkflow("Custom Workflow", workspaceId);
      navigate(`/workflows/${encodeURIComponent(w.url_slug)}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建工作流失败");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex h-full w-full flex-col gap-2 overflow-y-auto bg-background px-6 md:px-8">
      <div className="sticky top-0 z-30 flex flex-col gap-4 bg-background pb-4 pt-5 md:pt-8">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex w-full flex-row items-center gap-1">
            <h1 className="!m-0 text-xl font-medium text-foreground">工作流</h1>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground"
              aria-label="工作流帮助"
              title="工作流帮助"
              onClick={() =>
                toast.info("工作流：用自然语言生成步骤，在 Preview 试运行，在 Editor 编辑并保存。")
              }
            >
              <i className="far fa-question-circle" aria-hidden />
            </Button>
          </div>
          <div className="flex flex-1 flex-row flex-wrap items-center justify-end gap-2">
            <div
              className="flex size-9 items-center justify-center overflow-hidden rounded-full bg-muted ring-1 ring-border"
              title={username}
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="size-full object-cover" />
              ) : (
                <span className="text-xs font-semibold text-muted-foreground">
                  {username.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <Button variant="outline" size="sm" className="gap-1.5" asChild>
              <Link to="/workspace-settings/members">
                <i className="far fa-user-plus text-[10px]" aria-hidden />
                <span className="hidden max-w-[4.5rem] truncate text-xs font-medium sm:inline">
                  邀请成员
                </span>
              </Link>
            </Button>
          </div>
        </div>

        <div className="z-30 flex flex-wrap items-center gap-2">
          <label className="relative flex items-center">
            <i
              className="far fa-search pointer-events-none absolute left-3 text-sm text-muted-foreground"
              aria-hidden
            />
            <Input
              className="h-10 w-full rounded-full pl-9 sm:w-80"
              placeholder="按名称、ID 或 URL 搜索"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0"
            aria-label="新建文件夹"
            title="新建文件夹"
            onClick={() => notifyComingSoon("工作流文件夹")}
          >
            <i className="far fa-folder-plus text-sm" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={TOOLBAR_LABEL_BTN}
            onClick={() => notifyComingSoon("模板库")}
          >
            <i className="far fa-network-wired shrink-0" aria-hidden />
            <span>探索模板</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className={TOOLBAR_LABEL_BTN}
            disabled={creating}
            onClick={() => void handleCreate()}
          >
            <i className="far fa-plus shrink-0" aria-hidden />
            <span>{creating ? "创建中…" : "创建工作流"}</span>
          </Button>
          <div className="ml-auto flex items-center gap-3">
            <div
              className="inline-flex rounded-full border border-border bg-muted/40 p-0.5"
              role="group"
              aria-label="视图切换"
            >
              <Button
                type="button"
                variant={view === "list" ? "tonal" : "ghost"}
                size="icon-sm"
                className="rounded-full"
                aria-label="列表视图"
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
              >
                <i className="far fa-list-ul" aria-hidden />
              </Button>
              <Button
                type="button"
                variant={view === "grid" ? "tonal" : "ghost"}
                size="icon-sm"
                className="rounded-full"
                aria-label="网格视图"
                aria-pressed={view === "grid"}
                onClick={() => setView("grid")}
              >
                <i className="far fa-th" aria-hidden />
              </Button>
            </div>
          </div>
        </div>

        {selectedCount > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
            <span className="text-sm font-medium text-foreground">
              已选 {selectedCount} 项
            </span>
            <Button type="button" variant="outline" size="sm" onClick={clearSelection}>
              取消选择
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="gap-1.5"
              onClick={() => void handleBatchDelete()}
            >
              <i className="far fa-trash text-xs" aria-hidden />
              删除所选
            </Button>
          </div>
        ) : null}
      </div>

      {loading ? (
        view === "list" ? (
          <WorkflowListTableSkeleton />
        ) : (
          <div className="grid grid-cols-1 gap-6 pb-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[217px] w-full rounded-md" />
            ))}
          </div>
        )
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
          <p className="text-sm text-muted-foreground">
            {query ? "没有匹配的工作流" : "还没有工作流"}
          </p>
          {!query && (
            <Button size="default" disabled={creating} onClick={() => void handleCreate()}>
              <i className="far fa-plus" aria-hidden />
              创建工作流
            </Button>
          )}
        </div>
      ) : view === "grid" ? (
        <div className="relative grid w-full grid-cols-1 gap-6 pb-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((w) => (
            <WorkflowListCard
              key={w.id}
              workflow={w}
              selected={selectedIds.has(w.id)}
              onToggleSelect={toggleWorkflowSelect}
              onDeleted={(id) => {
                setWorkflows((prev) => prev.filter((x) => x.id !== id));
                setSelectedIds((prev) => {
                  if (!prev.has(id)) return prev;
                  const next = new Set(prev);
                  next.delete(id);
                  return next;
                });
              }}
            />
          ))}
        </div>
      ) : (
        <WorkflowListTable workflows={filtered} />
      )}
    </div>
  );
}

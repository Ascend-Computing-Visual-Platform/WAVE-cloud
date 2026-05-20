import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { createWorkflow, listWorkflows } from "@/api/workflows";
import { getActiveWorkspaceId } from "@/components/shell/WorkspaceSwitcher";
import { Skeleton } from "@/components/ui/Skeleton";
import type { WorkflowSummary } from "@/api/workflows";
import { WorkflowListCard } from "./WorkflowListCard";

type ViewMode = "grid" | "list";

export function WorkflowsListPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const legacySlug = searchParams.get("workflowUrl");
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<ViewMode>("grid");
  const [creating, setCreating] = useState(false);

  const username = localStorage.getItem("username") ?? "用户";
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
    <div className="flex h-full w-full flex-col gap-2 overflow-y-auto bg-white px-6 md:px-8">
      <div className="sticky top-0 z-30 flex flex-col gap-4 bg-white pb-4 pt-5 md:pt-8">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex w-full flex-row items-center gap-1">
            <h1 className="!m-0 text-xl font-medium text-gray-900">工作流</h1>
            <button
              type="button"
              className="btn2 xsmall ghost circle relative text-gray-500"
              aria-label="工作流帮助"
              title="工作流帮助"
            >
              <i className="far fa-question-circle" />
            </button>
          </div>
          <div className="flex flex-1 flex-row flex-wrap items-center justify-end gap-2">
            <div className="flex flex-row-reverse items-center gap-2">
              <div
                className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-gray-200 ring-1 ring-gray-300"
                title={username}
              >
                {avatarUrl ? (
                  <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-xs font-semibold text-gray-600">
                    {username.charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
            </div>
            <Link to="/workspace-settings/members" className="btn2 secondary medium">
              <i className="far fa-user-plus text-[10px]" />
              <span className="hidden text-xs font-medium text-gray-700 sm:inline">邀请成员</span>
            </Link>
          </div>
        </div>

        <div className="z-30 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-3">
            <label className="relative flex items-center">
              <i className="far fa-search pointer-events-none absolute left-3 text-sm text-gray-400" />
              <input
                className="h-10 w-full rounded-md border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand sm:w-80"
                placeholder="按名称、ID 或 URL 搜索"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>
          <button
            type="button"
            className="btn2 large secondary relative text-xs"
            aria-label="新建文件夹"
            title="即将推出"
          >
            <i className="far fa-folder-plus text-xs" />
          </button>
          <button
            type="button"
            className="btn2 large secondary relative text-xs"
            onClick={() => toast.info("模板库即将推出")}
          >
            <i className="far fa-network-wired" />
            探索模板
          </button>
          <button
            type="button"
            className="btn2 large primary relative text-xs"
            disabled={creating}
            onClick={() => void handleCreate()}
          >
            <i className="far fa-plus" />
            <span>创建工作流</span>
          </button>
          <div className="ml-auto flex items-center gap-3">
            <div className="flex text-xs">
              <button
                type="button"
                aria-label="列表视图"
                className={`flex h-9 w-9 items-center justify-center rounded-l-md border pt-0.5 transition duration-200 focus:outline-none ${
                  view === "list"
                    ? "z-10 border-brand bg-brand-muted text-brand"
                    : "z-0 border-gray-300 bg-white text-gray-500 hover:border-gray-400 hover:bg-gray-100"
                }`}
                onClick={() => setView("list")}
              >
                <i className="far fa-list-ul" />
              </button>
              <button
                type="button"
                aria-label="网格视图"
                className={`-ml-px flex h-9 w-9 items-center justify-center rounded-r-md border pt-0.5 transition duration-200 focus:outline-none ${
                  view === "grid"
                    ? "z-10 border-brand bg-brand-muted text-brand"
                    : "z-0 border-gray-300 bg-white text-gray-500 hover:border-gray-400 hover:bg-gray-100"
                }`}
                onClick={() => setView("grid")}
              >
                <i className="far fa-th" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-6 pb-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[217px] w-full rounded-md" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
          <p className="text-sm text-gray-600">
            {query ? "没有匹配的工作流" : "还没有工作流"}
          </p>
          {!query && (
            <button
              type="button"
              className="btn2 large primary"
              disabled={creating}
              onClick={() => void handleCreate()}
            >
              <i className="far fa-plus" />
              创建工作流
            </button>
          )}
        </div>
      ) : view === "grid" ? (
        <div className="relative grid w-full grid-cols-1 gap-6 pb-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((w) => (
            <WorkflowListCard key={w.id} workflow={w} />
          ))}
        </div>
      ) : (
        <ul className="flex w-full flex-col gap-2 pb-4">
          {filtered.map((w) => (
            <li key={w.id}>
              <Link
                to={`/workflows/${encodeURIComponent(w.url_slug)}`}
                className="flex items-center justify-between rounded-md border border-gray-300 bg-white px-4 py-3 text-sm transition hover:border-gray-400 hover:bg-gray-50"
              >
                <span className="font-medium text-gray-900">{w.name}</span>
                <span className="font-mono text-xs text-gray-500">{w.url_slug}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

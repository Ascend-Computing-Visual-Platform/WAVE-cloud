import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { createDeployKey, listDeployKeys } from "@/api/deploy";
import { listWorkflows, type WorkflowSummary } from "@/api/workflows";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { DeployTab } from "./deployConfig";

const DEPLOY_TYPE_CARDS: Array<{
  tab: DeployTab;
  icon: string;
  title: string;
  description: string;
}> = [
  {
    tab: "overview",
    icon: "fa-bolt",
    title: "Serverless API",
    description: "GPU 推理，一次 API 调用即可运行所有模型与工作流。",
  },
  {
    tab: "dedicated",
    icon: "fa-server",
    title: "专属部署",
    description: "为你的工作负载提供私有云服务器。",
  },
  {
    tab: "batch",
    icon: "fa-layer-group",
    title: "批处理",
    description: "通过应用、CLI 或代码处理大批量数据。",
  },
];

function formatEditedAt(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  if (days < 1) return "今天";
  if (days === 1) return "约 1 天前";
  return `约 ${days} 天前`;
}

export function DeployOverviewPanel({ onNavigateTab }: { onNavigateTab: (tab: DeployTab) => void }) {
  const navigate = useNavigate();
  const [listTab, setListTab] = useState<"deployed" | "pending">("pending");
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [keyCount, setKeyCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all([listWorkflows(), listDeployKeys()])
      .then(([wfs, keys]) => {
        if (cancelled) return;
        setWorkflows(wfs);
        setKeyCount(keys.length);
      })
      .catch((e) => {
        if (!cancelled) {
          toast.error(e instanceof Error ? e.message : "加载部署数据失败");
          setWorkflows([]);
          setKeyCount(0);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function onCreateKey() {
    try {
      const k = await createDeployKey();
      await navigator.clipboard.writeText(k.key);
      toast.success("API Key 已创建并复制到剪贴板");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "创建 Key 失败");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card padding={false} className="overflow-hidden">
        <div className="relative flex flex-col">
          <div className="absolute right-4 top-4 flex items-center gap-2 text-xs text-muted-foreground">
            <span>每小时更新</span>
            <i className="far fa-circle-info" aria-hidden />
          </div>
          <div className="flex flex-col items-center gap-3 pb-6 pt-14">
            <div className="flex items-center gap-2">
              <div className="flex h-12 min-w-12 items-center justify-center rounded-md border border-primary/20 bg-card px-3 text-4xl font-bold text-primary">
                0
              </div>
              <div className="flex h-12 min-w-12 items-center justify-center rounded-md border border-primary/20 bg-card px-3 text-primary">
                <i className="fas fa-bolt text-3xl" aria-hidden />
              </div>
            </div>
            <span className="text-base text-muted-foreground">成功运行次数</span>
          </div>
          <div className="flex h-28 items-center justify-center border-t border-border bg-muted/20 p-4">
            <span className="text-xs text-muted-foreground">暂无数据</span>
          </div>
        </div>
      </Card>

      <Card className="deploy-help-banner relative overflow-hidden border-primary/10 bg-card">
        <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-between">
          <span className="text-sm font-medium text-muted-foreground">
            不确定该选哪种部署方式？
          </span>
          <Button variant="outline" size="sm" className="gap-2" asChild>
            <Link to="/home">
              <i className="far fa-sparkles text-xs" aria-hidden />
              询问 WAVE Agent
            </Link>
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {DEPLOY_TYPE_CARDS.map((item) => (
          <button
            key={item.title}
            type="button"
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/40 hover:bg-[var(--state-hover)]"
            onClick={() => onNavigateTab(item.tab)}
          >
            <div className="flex size-10 shrink-0 items-center justify-center rounded-md border border-border bg-muted/50 text-muted-foreground">
              <i className={`far ${item.icon}`} aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-foreground">{item.title}</div>
              <p className="text-xs text-muted-foreground">{item.description}</p>
            </div>
            <i className="far fa-arrow-right shrink-0 text-sm text-muted-foreground" aria-hidden />
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex border-b border-border" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={listTab === "deployed"}
              className={cn(
                "flex items-center gap-2 border-b-2 px-4 py-2 text-sm transition-colors",
                listTab === "deployed"
                  ? "border-primary font-medium text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setListTab("deployed")}
            >
              <i className="far fa-rocket" aria-hidden />
              已部署
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={listTab === "pending"}
              className={cn(
                "flex items-center gap-2 border-b-2 px-4 py-2 text-sm transition-colors",
                listTab === "pending"
                  ? "border-primary font-medium text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setListTab("pending")}
            >
              <i className="far fa-pause" aria-hidden />
              尚未部署
            </button>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="gap-2" asChild>
              <a href="https://docs.roboflow.com" target="_blank" rel="noopener noreferrer">
                <i className="far fa-book text-xs" aria-hidden />
                文档
              </a>
            </Button>
            <Button variant="outline" size="sm" className="gap-2" onClick={() => void onCreateKey()}>
              API Key{keyCount > 0 ? ` (${keyCount})` : ""}
              <i className="far fa-copy text-xs" aria-hidden />
            </Button>
            <Button size="icon-sm" variant="outline" aria-label="新建部署" onClick={() => { void navigate("/workflows"); }}>
              <i className="far fa-plus" aria-hidden />
            </Button>
          </div>
        </div>

        {listTab === "pending" ? (
          loading ? (
            <p className="py-12 text-center text-sm text-muted-foreground">加载中…</p>
          ) : workflows.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">暂无工作流，请先创建工作流</p>
          ) : (
            <Card padding={false} className="overflow-hidden">
              <table className="w-full border-collapse text-sm">
                <thead className="border-b border-border bg-muted/30 text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">名称</th>
                    <th className="w-32 px-4 py-3 font-medium">编辑时间</th>
                    <th className="w-20 px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {workflows.map((row) => (
                    <tr key={row.id} className="border-t border-border hover:bg-[var(--state-hover)]">
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          className="group flex min-w-0 items-center gap-3 text-left"
                          onClick={() => { void navigate(`/workflows/${row.url_slug}`); }}
                        >
                          <i className="far fa-network-wired shrink-0 text-muted-foreground" aria-hidden />
                          <span className="truncate font-medium text-foreground group-hover:underline">
                            {row.name}
                          </span>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {formatEditedAt(row.updated_at)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          <Button
                            size="icon-sm"
                            variant="tonal"
                            aria-label="部署"
                            onClick={() => { void navigate(`/workflows/${row.url_slug}`); }}
                          >
                            <i className="far fa-rocket" aria-hidden />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )
        ) : (
          <p className="py-12 text-center text-sm text-muted-foreground">
            暂无已部署项目（后端尚未记录部署状态）
          </p>
        )}
      </div>
    </div>
  );
}

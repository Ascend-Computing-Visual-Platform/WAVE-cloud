import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { cleanupLogs, fetchLogs, fetchLogStats, type LogEntry, type LogStatsData } from "@/api/logs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { settingsPageClass } from "./planBillingConstants";

const LEVEL_OPTIONS = [
  { value: "all", label: "全部级别" },
  { value: "DEBUG", label: "DEBUG" },
  { value: "INFO", label: "INFO" },
  { value: "WARNING", label: "WARNING" },
  { value: "ERROR", label: "ERROR" },
];

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

function LevelBadge({ level }: { level: string }) {
  const color =
    level === "ERROR"
      ? "bg-destructive/10 text-destructive"
      : level === "WARNING"
        ? "bg-amber-500/15 text-amber-400"
        : level === "DEBUG"
          ? "bg-blue-500/15 text-blue-400"
          : "bg-primary/10 text-primary";
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${color}`}>{level}</span>;
}

export function WorkspaceLogsTab() {
  const [items, setItems] = useState<LogEntry[]>([]);
  const [stats, setStats] = useState<LogStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [level, setLevel] = useState("all");
  const [source, setSource] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [cleaning, setCleaning] = useState(false);
  const pageSize = 50;

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [list, stat] = await Promise.all([
        fetchLogs({
          level: level === "all" ? undefined : level,
          source: source === "all" ? undefined : source,
          q: q || undefined,
          page,
          page_size: pageSize,
        }),
        fetchLogStats(),
      ]);
      setItems(list.items);
      setTotal(list.total);
      setStats(stat);
    } catch {
      setItems([]);
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, [level, source, q, page]);

  useEffect(() => {
    let cancelled = false;
    void fetchLogs({
      level: level === "all" ? undefined : level,
      source: source === "all" ? undefined : source,
      q: q || undefined,
      page,
      page_size: pageSize,
    })
      .then((list) => { if (!cancelled) { setItems(list.items); setTotal(list.total); } })
      .catch(() => { if (!cancelled) { setItems([]); setTotal(0); } });
    void fetchLogStats()
      .then((stat) => { if (!cancelled) setStats(stat); })
      .catch(() => { if (!cancelled) setStats(null); });
    return () => { cancelled = true; };
  }, [level, source, q, page]);

  async function handleCleanup() {
    if (!window.confirm("确定清理 90 天前的日志？此操作不可撤销。")) return;
    setCleaning(true);
    try {
      const res = await cleanupLogs(90);
      toast.success(`已清理 ${res.deleted} 条日志`);
      await refresh();
    } catch {
      toast.error("清理日志失败");
    } finally {
      setCleaning(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className={settingsPageClass}>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-4 shadow-none">
          <p className="text-xs font-medium text-muted-foreground">日志总数</p>
          <p className="mt-1 text-2xl font-semibold text-foreground">{stats?.total ?? 0}</p>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-4 shadow-none">
          <p className="text-xs font-medium text-muted-foreground">24h 错误数</p>
          <p className="mt-1 text-2xl font-semibold text-foreground">{stats?.recent_error_count_24h ?? 0}</p>
        </div>
        <div className="rounded-xl border border-white/[0.06] bg-[var(--surface-container)] p-4 shadow-none">
          <p className="text-xs font-medium text-muted-foreground">来源数</p>
          <p className="mt-1 text-2xl font-semibold text-foreground">
            {stats?.by_source ? Object.keys(stats.by_source).length : 0}
          </p>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          placeholder="搜索日志消息…"
          className="h-9 w-56"
        />
        <M3Select
          value={level}
          onValueChange={(v) => { setLevel(v); setPage(1); }}
          options={LEVEL_OPTIONS}
          triggerClassName="h-9 min-w-[7rem]"
        />
        <M3Select
          value={source}
          onValueChange={(v) => { setSource(v); setPage(1); }}
          options={[
            { value: "all", label: "全部来源" },
            { value: "backend", label: "backend" },
            { value: "frontend", label: "frontend" },
            { value: "agent", label: "agent" },
          ]}
          triggerClassName="h-9 min-w-[7rem]"
        />
        <div className="ml-auto flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={cleaning} onClick={() => void handleCleanup()}>
            <i className="far fa-broom text-xs" aria-hidden />
            清理过期日志
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => void refresh()}>
            <i className="far fa-rotate text-xs" aria-hidden />
            刷新
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[var(--surface-container)] shadow-none">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--divider)] bg-[var(--surface-container-high)]">
              <th className="px-4 py-2.5 text-left font-medium text-foreground">级别</th>
              <th className="px-4 py-2.5 text-left font-medium text-foreground">时间</th>
              <th className="px-4 py-2.5 text-left font-medium text-foreground">来源</th>
              <th className="px-4 py-2.5 text-left font-medium text-foreground">事件</th>
              <th className="px-4 py-2.5 text-left font-medium text-foreground">消息</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} className="border-b border-[var(--divider)] last:border-0">
                  <td colSpan={5} className="px-4 py-2">
                    <Skeleton className="h-4 w-full" />
                  </td>
                </tr>
              ))
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-sm text-muted-foreground">
                  暂无日志
                </td>
              </tr>
            ) : (
              items.map((entry) => (
                <tr key={entry.id} className="border-b border-[var(--divider)] last:border-0">
                  <td className="px-4 py-2"><LevelBadge level={entry.level} /></td>
                  <td className="whitespace-nowrap px-4 py-2 text-muted-foreground">{formatDate(entry.created_at)}</td>
                  <td className="px-4 py-2 text-muted-foreground">{entry.source}</td>
                  <td className="max-w-[180px] truncate px-4 py-2 text-foreground">{entry.event}</td>
                  <td className="max-w-[280px] truncate px-4 py-2 text-muted-foreground">{entry.message}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <span>
          第 {page} / {totalPages} 页 · 共 {total} 条
        </span>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            上一页
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            下一页
          </Button>
        </div>
      </div>
    </div>
  );
}

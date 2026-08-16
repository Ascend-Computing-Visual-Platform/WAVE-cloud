import { startTransition, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { cleanupLogs, fetchLogs, fetchLogStats, type LogEntry, type LogStatsData } from "@/api/logs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { DataTable, TablePagination } from "@/components/ui/table";
import { statusBadgeClass } from "@/lib/m3Classes";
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
  const tone =
    level === "ERROR"
      ? "destructive"
      : level === "WARNING"
        ? "amber"
        : level === "DEBUG"
          ? "blue"
          : "primary";
  return <span className={statusBadgeClass(tone)}>{level}</span>;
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
    startTransition(() => setLoading(true));
    void fetchLogs({
      level: level === "all" ? undefined : level,
      source: source === "all" ? undefined : source,
      q: q || undefined,
      page,
      page_size: pageSize,
    })
      .then((list) => {
        if (!cancelled) {
          setItems(list.items);
          setTotal(list.total);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
          setTotal(0);
        }
      });
    void fetchLogStats()
      .then((stat) => { if (!cancelled) setStats(stat); })
      .catch(() => { if (!cancelled) setStats(null); })
      .finally(() => { if (!cancelled) startTransition(() => setLoading(false)); });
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

      <DataTable
        rows={items}
        columns={[
          { key: "level", header: "级别", render: (e) => <LevelBadge level={e.level} /> },
          {
            key: "created_at",
            header: "时间",
            render: (e) => <span className="whitespace-nowrap text-muted-foreground">{formatDate(e.created_at)}</span>,
          },
          { key: "source", header: "来源", render: (e) => <span className="text-muted-foreground">{e.source}</span> },
          {
            key: "event",
            header: "事件",
            render: (e) => <span className="max-w-[180px] truncate text-foreground">{e.event}</span>,
          },
          {
            key: "message",
            header: "消息",
            render: (e) => <span className="max-w-[280px] truncate text-muted-foreground">{e.message}</span>,
          },
        ]}
        getRowId={(e) => String(e.id)}
        loading={loading}
        emptyTitle="暂无日志"
      />

      <TablePagination
        page={page}
        totalPages={totalPages}
        total={total}
        onPageChange={setPage}
        className="mt-4"
      />
    </div>
  );
}

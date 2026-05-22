import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { listActivity, type ActivityItem } from "@/api/activity";
import { shellNavLinkClass } from "./NavLinkItem";
import { cn } from "@/lib/utils";

export function ActivityPanel({ compact }: { compact?: boolean }) {
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = await listActivity(8);
        if (!cancelled) setItems(list);
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const panelClass =
    "z-50 w-72 rounded-[var(--radius-md)] border border-border bg-popover p-3 text-popover-foreground shadow-[var(--elevation-2)]";

  if (compact) {
    return (
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--state-hover)]"
            aria-label="活动"
          >
            <i className="far fa-bell text-sm" />
          </button>
        </PopoverTrigger>
        <PopoverContent side="bottom" align="end" className={panelClass}>
          <ActivityList items={items} loading={loading} />
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <div className="w-full px-2">
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(shellNavLinkClass(false), "w-full")}
            aria-label="活动"
          >
            <i className="far fa-bell fa-fw w-5 text-center text-base" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-left">活动</span>
          </button>
        </PopoverTrigger>
        <PopoverContent side="right" align="start" className={cn(panelClass, "ml-2")}>
          <ActivityList items={items} loading={loading} />
        </PopoverContent>
      </Popover>
    </div>
  );
}

function ActivityList({
  items,
  loading,
}: {
  items: ActivityItem[];
  loading: boolean;
}) {
  return (
    <>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        最近动态
      </p>
      {loading && <p className="text-xs text-muted-foreground">加载中…</p>}
      {!loading && items.length === 0 && (
        <p className="text-xs text-muted-foreground">暂无任务或 Copilot 会话</p>
      )}
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={`${item.type}-${item.id}`}>
            <Link
              to={item.href}
              className="flex items-center gap-2 rounded-full px-2 py-1.5 text-xs text-foreground hover:bg-[var(--state-hover)]"
            >
              <i
                className={`far fa-fw shrink-0 text-muted-foreground ${
                  item.type === "copilot" ? "fa-sparkles" : "fa-list-check"
                }`}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{item.title}</span>
                <span className="ml-2 text-muted-foreground">{item.status}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        to="/jobs"
        className="mt-2 block text-center text-xs text-primary hover:underline"
      >
        查看全部 →
      </Link>
    </>
  );
}

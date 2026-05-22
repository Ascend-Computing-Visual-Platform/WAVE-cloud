import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { listActivity, type ActivityItem } from "@/api/activity";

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

  if (compact) {
    return (
      <Popover className="relative">
        <PopoverButton
          className="flex h-8 w-8 items-center justify-center rounded text-gray-200 hover:bg-nav-item-hover"
          aria-label="活动"
        >
          <i className="far fa-bell text-sm" />
        </PopoverButton>
        <PopoverPanel
          anchor="bottom end"
          className="z-50 w-72 rounded-lg border border-gray-700 bg-gray-900 p-3 shadow-xl"
        >
          <ActivityList items={items} loading={loading} />
        </PopoverPanel>
      </Popover>
    );
  }

  return (
    <div className="w-full">
      <Popover className="relative w-full">
        <PopoverButton
          tabIndex={0}
          data-activity-center-trigger="true"
          className="navLink desktop bottom buttonItem group relative w-full"
          aria-label="活动"
        >
          <div className="linkLabel">
            <i className="far fa-fw linkIcon fa-bell relative translate-y-0 scale-100 transition-all duration-200">
              <i className="linkIconHover fas fa-bell absolute left-0 top-0 opacity-0 transition duration-200 group-hover:opacity-100" />
            </i>
            <span className="linkText">活动</span>
          </div>
        </PopoverButton>
        <PopoverPanel
          anchor="right start"
          className="z-50 ml-2 w-72 rounded-lg border border-gray-700 bg-gray-900 p-3 shadow-xl"
        >
          <ActivityList items={items} loading={loading} />
        </PopoverPanel>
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
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
        最近动态
      </p>
      {loading && <p className="text-xs text-gray-500">加载中…</p>}
      {!loading && items.length === 0 && (
        <p className="text-xs text-gray-500">暂无任务或 Copilot 会话</p>
      )}
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={`${item.type}-${item.id}`}>
            <Link
              to={item.href}
              className="flex items-center gap-2 rounded px-2 py-1.5 text-xs text-gray-200 hover:bg-nav-item-hover"
            >
              <i
                className={`far fa-fw shrink-0 text-gray-400 ${
                  item.type === "copilot" ? "fa-sparkles" : "fa-list-check"
                }`}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{item.title}</span>
                <span className="ml-2 text-gray-500">{item.status}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        to="/jobs"
        className="mt-2 block text-center text-xs text-violet-300 hover:text-violet-200"
      >
        查看全部 →
      </Link>
    </>
  );
}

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

  return (
    <Popover className="relative w-full">
      <PopoverButton
        className={`group relative flex w-full items-center gap-2 rounded-lg text-sm text-gray-300 transition-colors hover:bg-nav-item-hover hover:text-white ${
          compact ? "h-8 w-8 justify-center px-0" : "px-3 py-2"
        }`}
        aria-label="活动"
      >
        <span className="relative flex w-4 justify-center">
          <i className="far fa-bell text-xs" />
          <i className="fas fa-bell absolute left-0 top-0 text-xs opacity-0 transition-opacity group-hover:opacity-100" />
        </span>
        {!compact && <span>活动</span>}
      </PopoverButton>
      <PopoverPanel
        anchor={compact ? "bottom end" : "right start"}
        className="z-50 w-72 rounded-lg border border-gray-700 bg-gray-900 p-3 shadow-xl"
      >
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">最近动态</p>
        {loading && <p className="text-xs text-gray-500">加载中…</p>}
        {!loading && items.length === 0 && (
          <p className="text-xs text-gray-500">暂无任务或 Copilot 会话</p>
        )}
        <ul className="flex flex-col gap-1">
          {items.map((item) => (
            <li key={`${item.type}-${item.id}`}>
              <Link
                to={item.href}
                className="block rounded px-2 py-1.5 text-xs text-gray-200 hover:bg-nav-item-hover"
              >
                <span className="font-medium">{item.title}</span>
                <span className="ml-2 text-gray-500">{item.status}</span>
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
      </PopoverPanel>
    </Popover>
  );
}

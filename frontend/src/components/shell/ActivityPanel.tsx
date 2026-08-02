import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { listActivity, type ActivityItem } from "@/api/activity";
import { ShellNavTooltip } from "./ShellNavRailUi";
import { shellNavItemIconClass, shellNavItemLabelClass, shellNavLinkClass } from "./shellNavLinkClass";
import { cn, truncateChars } from "@/lib/utils";

const ACTIVITY_TITLE_MAX = 36;
const ACTIVITY_STATUS_MAX = 10;

export function ActivityPanel({ compact }: { compact?: boolean }) {
  const { t } = useTranslation("common");
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void listActivity(8)
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const panelClass =
    "z-50 w-72 rounded-[var(--radius-md)] bg-[var(--surface-container-highest)] p-3 text-popover-foreground ";

  if (compact) {
    return (
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:bg-[var(--state-hover)]"
            aria-label={t("tips.activity")}
          >
            <i className="far fa-bell text-sm" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="bottom" align="end" className={panelClass}>
            <ActivityList items={items} loading={loading} t={t} />
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <div className="shell-nav-activity-wrap w-full">
      <Popover>
        <ShellNavTooltip label={t("tips.activity")}>
          <PopoverTrigger asChild>
            <button
              type="button"
              className={shellNavLinkClass(false, "hover:bg-[var(--state-hover)]")}
              aria-label={t("tips.activity")}
            >
              <i className={shellNavItemIconClass("fa-bell")} aria-hidden />
              <span className={shellNavItemLabelClass}>{t("tips.activity")}</span>
            </button>
          </PopoverTrigger>
        </ShellNavTooltip>
        <PopoverContent side="right" align="start" className={cn(panelClass, "ml-2")}>
            <ActivityList items={items} loading={loading} t={t} />
        </PopoverContent>
      </Popover>
    </div>
  );
}

function ActivityList({
  items,
  loading,
  t,
}: {
  items: ActivityItem[];
  loading: boolean;
  t: (key: string, options?: Record<string, unknown>) => string;
}) {
  return (
    <>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t("activity.title")}
      </p>
      {loading && <p className="text-xs text-muted-foreground">{t("activity.loading")}</p>}
      {!loading && items.length === 0 && (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <i className="far fa-bell text-2xl text-muted-foreground/30" aria-hidden />
          <p className="text-xs text-muted-foreground">{t("activity.noItems")}</p>
          <p className="max-w-[16rem] text-[11px] leading-relaxed text-muted-foreground/60">
            {t("activity.noItemsHint")}
          </p>
        </div>
      )}
      <ul className="flex flex-col gap-1">
        {items.map((item) => (
          <li key={`${item.type}-${item.id}`}>
            <Link
              to={item.href}
              className="flex h-9 min-h-9 items-center gap-2 rounded-full px-2 py-1.5 text-xs text-foreground hover:bg-[var(--state-hover)]"
              title={item.title}
            >
              <i
                className={cn(
                  "far fa-fw size-4 shrink-0 text-muted-foreground",
                  item.type === "copilot" ? "fa-wand-magic" : "fa-list-check",
                )}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate font-medium">
                {truncateChars(item.title, ACTIVITY_TITLE_MAX)}
              </span>
              <span className="w-14 shrink-0 truncate text-right text-muted-foreground capitalize">
                {truncateChars(item.status, ACTIVITY_STATUS_MAX)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Button variant="link" size="xs" className="mt-2 h-auto w-full p-0" asChild>
        <Link to="/projects">{t("activity.viewAll")}</Link>
      </Button>
    </>
  );
}

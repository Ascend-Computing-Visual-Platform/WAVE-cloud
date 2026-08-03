import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function inRange(d: Date, min?: Date, max?: Date) {
  if (min && d < new Date(min.getFullYear(), min.getMonth(), min.getDate())) return false;
  if (max && d > new Date(max.getFullYear(), max.getMonth(), max.getDate())) return false;
  return true;
}

export function Calendar({
  selected,
  onSelect,
  minDate,
  maxDate,
}: {
  selected: Date | null;
  onSelect: (d: Date) => void;
  minDate?: Date;
  maxDate?: Date;
}) {
  const { t } = useTranslation("common");
  const [view, setView] = useState(() => selected ?? new Date());

  const { year, month, cells } = useMemo(() => {
    const y = view.getFullYear();
    const m = view.getMonth();
    const first = new Date(y, m, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells: Array<Date | null> = [];
    for (let i = 0; i < startPad; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(y, m, d));
    return { year: y, month: m, cells };
  }, [view]);

  return (
    <div className="w-[280px] p-2">
      <div className="mb-2 flex items-center justify-between">
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={t("calendar.prevMonth")}
          onClick={() => setView(new Date(year, month - 1, 1))}
        >
          <i className="far fa-chevron-left" aria-hidden />
        </Button>
        <span className="text-sm font-medium text-foreground">
          {t("calendar.yearMonth", { year, month: month + 1 })}
        </span>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label={t("calendar.nextMonth")}
          onClick={() => setView(new Date(year, month + 1, 1))}
        >
          <i className="far fa-chevron-right" aria-hidden />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-xs text-muted-foreground">
        {(t("calendar.weekdays", { returnObjects: true }) as string[]).map((w: string) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((day, i) =>
          day ? (
            <button
              key={day.toISOString()}
              type="button"
              disabled={!inRange(day, minDate, maxDate)}
              className={cn(
                "h-9 rounded-full text-sm transition-colors",
                selected && sameDay(day, selected)
                  ? "bg-primary text-primary-foreground"
                  : "text-foreground hover:bg-[var(--state-hover)]",
                !inRange(day, minDate, maxDate) && "opacity-38",
              )}
              onClick={() => onSelect(day)}
            >
              {day.getDate()}
            </button>
          ) : (
            <span key={`empty-${i}`} />
          ),
        )}
      </div>
    </div>
  );
}

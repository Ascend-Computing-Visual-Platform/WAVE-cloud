import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Calendar } from "./Calendar";
import type { DateRangePickerProps } from "./types";

function formatRange(start: Date | null, end: Date | null): string {
  const fmt = (d: Date) =>
    d.toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
  if (!start && !end) return "";
  if (start && !end) return `${fmt(start)} –`;
  if (!start && end) return `– ${fmt(end)}`;
  return `${fmt(start!)} – ${fmt(end!)}`;
}

export function DateRangePicker({
  value,
  onChange,
  label,
  disabled,
  className,
}: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [pickingEnd, setPickingEnd] = useState(false);

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label ? <Label>{label}</Label> : null}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" disabled={disabled} className="w-full text-left">
            <Input
              readOnly
              variant="outlined"
              value={formatRange(value.start, value.end)}
              placeholder="选择日期范围"
              className="cursor-pointer"
              disabled={disabled}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0 shadow-none">
          <Calendar
            selected={pickingEnd ? value.end : value.start}
            onSelect={(d) => {
              if (!pickingEnd) {
                onChange({ start: d, end: null });
                setPickingEnd(true);
              } else {
                const start = value.start;
                if (start && d < start) {
                  onChange({ start: d, end: start });
                } else {
                  onChange({ start, end: d });
                }
                setPickingEnd(false);
                setOpen(false);
              }
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

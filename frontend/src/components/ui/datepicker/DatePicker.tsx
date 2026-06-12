import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Calendar } from "./Calendar";
import type { DatePickerProps } from "./types";

function formatDate(d: Date | null): string {
  if (!d) return "";
  return d.toLocaleDateString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

export function DatePicker({
  value,
  onChange,
  label,
  disabled,
  minDate,
  maxDate,
  className,
  placeholder = "选择日期",
}: DatePickerProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label ? <Label>{label}</Label> : null}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className="w-full text-left"
          >
            <Input
              readOnly
              variant="outlined"
              value={formatDate(value)}
              placeholder={placeholder}
              className="cursor-pointer"
              disabled={disabled}
            />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0 shadow-none">
          <Calendar
            selected={value}
            minDate={minDate}
            maxDate={maxDate}
            onSelect={(d) => {
              onChange(d);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

import type { ReactNode } from "react";

import {
  m3SegmentedItemActiveClassName,
  m3SegmentedItemClassName,
  m3SegmentedTrackClassName,
} from "@/lib/m3SegmentedClasses";
import { cn } from "@/lib/utils";

export type SegmentedControlItem<T extends string> = {
  value: T;
  label?: ReactNode;
  icon?: ReactNode;
  ariaLabel: string;
  disabled?: boolean;
};

export type SegmentedControlProps<T extends string> = {
  items: readonly SegmentedControlItem<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  /** `icon`：仅图标（如列表/网格切换）；`default`：文字分段 Tab */
  size?: "default" | "icon";
  role?: "tablist" | "group";
};

export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
  className,
  size = "default",
  role = "group",
}: SegmentedControlProps<T>) {
  const isTablist = role === "tablist";

  return (
    <div
      className={cn(m3SegmentedTrackClassName, size === "icon" && "p-0.5", className)}
      role={role}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role={isTablist ? "tab" : undefined}
            aria-label={item.ariaLabel}
            aria-selected={isTablist ? active : undefined}
            aria-pressed={!isTablist ? active : undefined}
            disabled={item.disabled}
            className={cn(
              m3SegmentedItemClassName,
              active && m3SegmentedItemActiveClassName,
              size === "icon" && "inline-flex size-8 items-center justify-center px-0",
            )}
            onClick={() => onChange(item.value)}
          >
            {item.icon}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

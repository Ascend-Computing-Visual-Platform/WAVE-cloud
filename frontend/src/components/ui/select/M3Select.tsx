import type { ReactNode } from "react";
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./Select";
import {
  m3SelectContentClassName,
  m3SelectItemClassName,
  m3SelectTriggerClassName,
  m3SelectTriggerCompactClassName,
} from "@/lib/m3Classes";
import { cn } from "@/lib/utils";

export type M3SelectOption = { value: string; label: ReactNode; disabled?: boolean };

export type M3SelectProps = {
  value: string;
  onValueChange?: (value: string) => void;
  options: readonly M3SelectOption[];
  /** Muted label shown before the selected value (e.g. 「排序：」). */
  prefix?: ReactNode;
  "aria-label"?: string;
  triggerClassName?: string;
  contentClassName?: string;
  itemClassName?: string;
  /** Scale portaled menu content with transformed surfaces such as the workflow canvas. */
  contentScale?: number;
  className?: string;
  position?: "popper" | "item-aligned";
  sideOffset?: number;
  size?: "sm" | "default";
  /** Compact toolbar trigger (`h-7`, `text-xs`). */
  compact?: boolean;
  placeholder?: ReactNode;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export function M3Select({
  value,
  onValueChange,
  options,
  prefix,
  "aria-label": ariaLabel,
  triggerClassName,
  contentClassName,
  itemClassName,
  contentScale = 1,
  className,
  position = "popper",
  sideOffset = 4,
  size = "sm",
  compact = false,
  disabled,
  open,
  onOpenChange,
  placeholder,
}: M3SelectProps) {
  const resolvedContentScale = Math.min(1, Math.max(0.4, contentScale));

  return (
    <Select
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      open={open}
      onOpenChange={onOpenChange}
    >
      <SelectTrigger
        size={size}
        aria-label={ariaLabel}
        className={cn(
          m3SelectTriggerClassName,
          compact && m3SelectTriggerCompactClassName,
          className,
          triggerClassName,
        )}
      >
        {prefix}
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        className={cn(m3SelectContentClassName, contentClassName)}
        position={position}
        sideOffset={sideOffset}
        style={
          resolvedContentScale < 1
            ? {
                transform: `scale(${resolvedContentScale})`,
                transformOrigin: "var(--radix-select-content-transform-origin)",
              }
            : undefined
        }
      >
        {options.map((opt) => (
          <SelectItem
            key={opt.value}
            value={opt.value}
            disabled={opt.disabled}
            className={cn(m3SelectItemClassName, itemClassName)}
          >
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Static M3 select trigger for filters not yet wired to data. */
export function M3PlaceholderSelect({
  label,
  value,
  "aria-label": ariaLabel,
  className,
  onOpenChange,
}: {
  label: ReactNode;
  value?: string;
  "aria-label"?: string;
  className?: string;
  /** When set, opening the trigger invokes this callback instead of showing a menu. */
  onOpenChange?: (open: boolean) => void;
}) {
  const resolvedValue = value ?? "_";
  const [open, setOpen] = useState(false);

  return (
    <M3Select
      value={resolvedValue}
      options={[{ value: resolvedValue, label }]}
      aria-label={ariaLabel}
      className={className}
      open={onOpenChange ? open : undefined}
      onOpenChange={(next) => {
        if (onOpenChange) {
          if (next) onOpenChange(true);
          setOpen(false);
          return;
        }
        setOpen(next);
      }}
      disabled={!onOpenChange}
    />
  );
}

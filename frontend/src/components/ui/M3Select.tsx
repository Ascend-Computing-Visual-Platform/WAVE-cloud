import type { ReactNode } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  m3SelectChevronClassName,
  m3SelectContentClassName,
  m3SelectItemClassName,
  m3SelectTriggerClassName,
} from "@/lib/m3SelectClasses";
import { cn } from "@/lib/utils";

export type M3SelectOption = { value: string; label: ReactNode };

export type M3SelectProps = {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly M3SelectOption[];
  "aria-label"?: string;
  triggerClassName?: string;
  contentClassName?: string;
  itemClassName?: string;
  className?: string;
  position?: "popper" | "item-aligned";
  sideOffset?: number;
  size?: "sm" | "default";
  disabled?: boolean;
};

export function M3Select({
  value,
  onValueChange,
  options,
  "aria-label": ariaLabel,
  triggerClassName,
  contentClassName,
  itemClassName,
  className,
  position = "popper",
  sideOffset = 4,
  size = "sm",
  disabled,
}: M3SelectProps) {
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger
        size={size}
        aria-label={ariaLabel}
        className={cn(m3SelectTriggerClassName, className, triggerClassName)}
      >
        <SelectValue />
        <i className={m3SelectChevronClassName} aria-hidden />
      </SelectTrigger>
      <SelectContent
        className={cn(m3SelectContentClassName, contentClassName)}
        position={position}
        sideOffset={sideOffset}
      >
        {options.map((opt) => (
          <SelectItem
            key={opt.value}
            value={opt.value}
            className={cn(m3SelectItemClassName, itemClassName)}
          >
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

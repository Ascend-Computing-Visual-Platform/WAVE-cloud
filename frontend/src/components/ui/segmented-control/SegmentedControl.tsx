import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { MotionStateLayer } from "@/components/ui/motion/MotionStateLayer";
import { motionEasingClass } from "@/components/ui/motion/motionPresets";
import { useMotionEnabled } from "@/components/ui/motion/useMotionEnabled";
import {
  m3SegmentedItemClassName,
  m3SegmentedTrackClassName,
} from "@/lib/m3Classes";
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
  /** `icon`：仅图标（如列表/网格切换）；`default`：文字和图标 Tab */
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
  const motionEnabled = useMotionEnabled();
  const trackRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<T, HTMLButtonElement>());

  const [indicatorStyle, setIndicatorStyle] = useState<{
    left: number;
    width: number;
  }>({ left: 0, width: 0 });

  const updateIndicator = useCallback(() => {
    const activeEl = itemRefs.current.get(value);
    const track = trackRef.current;
    if (!activeEl || !track) return;

    const trackRect = track.getBoundingClientRect();
    const itemRect = activeEl.getBoundingClientRect();
    setIndicatorStyle({
      left: itemRect.left - trackRect.left,
      width: itemRect.width,
    });
  }, [value]);

  useEffect(() => {
    updateIndicator();
  }, [updateIndicator]);

  // Re-measure on resize
  useEffect(() => {
    if (!motionEnabled) return;
    const track = trackRef.current;
    if (!track) return;

    const observer = new ResizeObserver(updateIndicator);
    observer.observe(track);
    return () => observer.disconnect();
  }, [motionEnabled, updateIndicator]);

  const setItemRef = useCallback(
    (el: HTMLButtonElement | null, itemValue: T) => {
      if (el) {
        itemRefs.current.set(itemValue, el);
      } else {
        itemRefs.current.delete(itemValue);
      }
    },
    [],
  );

  return (
    <div
      ref={trackRef}
      className={cn(
        m3SegmentedTrackClassName,
        size === "icon" && "p-0.5",
        "relative",
        className,
      )}
      role={role}
    >
      {/* Sliding indicator */}
      {motionEnabled && (
        <span
          aria-hidden
          className={cn(
            "absolute top-0.5 bottom-0.5 rounded-(--radius-full) bg-secondary",
            "transition-[left,width] duration-200",
            motionEasingClass,
          )}
          style={{
            left: indicatorStyle.left,
            width: indicatorStyle.width,
          }}
        />
      )}
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => setItemRef(el, item.value)}
            type="button"
            role={isTablist ? "tab" : undefined}
            aria-label={item.ariaLabel}
            aria-selected={isTablist ? active : undefined}
            aria-pressed={!isTablist ? active : undefined}
            disabled={item.disabled}
            className={cn(
              "relative z-1",
              m3SegmentedItemClassName,
              active && !motionEnabled && "bg-secondary text-secondary-foreground",
              active && "text-secondary-foreground",
              !active && "text-(--menu-list-item-fg)",
              size === "icon" && "inline-flex size-8 items-center justify-center px-0",
            )}
            onClick={() => onChange(item.value)}
          >
            <MotionStateLayer className="rounded-(--radius-full)" />
            {item.icon}
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

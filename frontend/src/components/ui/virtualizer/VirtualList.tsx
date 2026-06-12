import { useCallback, useRef, useState, type UIEvent } from "react";
import { cn } from "@/lib/utils";
import type { VirtualListProps } from "./types";

export function VirtualList<T>({
  items,
  estimateSize,
  overscan = 3,
  getItemKey,
  renderItem,
  className,
  height = 400,
}: VirtualListProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);

  const onScroll = useCallback((e: UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  const totalHeight = items.length * estimateSize;
  const startIndex = Math.max(0, Math.floor(scrollTop / estimateSize) - overscan);
  const visibleCount = Math.ceil(height / estimateSize) + overscan * 2;
  const endIndex = Math.min(items.length, startIndex + visibleCount);
  const offsetY = startIndex * estimateSize;

  return (
    <div
      ref={scrollRef}
      className={cn("overflow-auto", className)}
      style={{ height }}
      onScroll={onScroll}
      role="list"
    >
      <div style={{ height: totalHeight, position: "relative" }}>
        <div
          style={{
            transform: `translateY(${offsetY}px)`,
          }}
        >
          {items.slice(startIndex, endIndex).map((item, i) => {
            const index = startIndex + i;
            const key = getItemKey ? getItemKey(item, index) : index;
            return (
              <div
                key={key}
                role="listitem"
                style={{ height: estimateSize }}
              >
                {renderItem(item, index)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

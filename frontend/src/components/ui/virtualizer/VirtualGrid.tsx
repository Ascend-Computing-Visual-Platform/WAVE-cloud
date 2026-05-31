import { useCallback, useRef, useState, type UIEvent } from "react";
import { cn } from "@/lib/utils";
import type { VirtualGridProps } from "./types";

export function VirtualGrid<T>({
  items,
  columnCount,
  estimateRowHeight,
  gap = 8,
  getItemKey,
  renderItem,
  className,
  height = 400,
}: VirtualGridProps<T>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);

  const onScroll = useCallback((e: UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  const rowCount = Math.ceil(items.length / columnCount);
  const totalHeight = rowCount * (estimateRowHeight + gap);
  const overscan = 2;
  const startRow = Math.max(0, Math.floor(scrollTop / (estimateRowHeight + gap)) - overscan);
  const visibleRows =
    Math.ceil(height / (estimateRowHeight + gap)) + overscan * 2;
  const endRow = Math.min(rowCount, startRow + visibleRows);
  const offsetY = startRow * (estimateRowHeight + gap);

  const rows: T[][] = [];
  for (let r = startRow; r < endRow; r++) {
    const slice = items.slice(r * columnCount, (r + 1) * columnCount);
    rows.push(slice);
  }

  return (
    <div
      ref={scrollRef}
      className={cn("overflow-auto", className)}
      style={{ height }}
      onScroll={onScroll}
    >
      <div style={{ height: totalHeight, position: "relative" }}>
        <div style={{ transform: `translateY(${offsetY}px)` }}>
          {rows.map((rowItems, ri) => {
            const rowIndex = startRow + ri;
            return (
              <div
                key={rowIndex}
                className="grid"
                style={{
                  gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
                  gap,
                  height: estimateRowHeight,
                }}
              >
                {rowItems.map((item, ci) => {
                  const index = rowIndex * columnCount + ci;
                  const key = getItemKey ? getItemKey(item, index) : index;
                  return <div key={key}>{renderItem(item, index)}</div>;
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

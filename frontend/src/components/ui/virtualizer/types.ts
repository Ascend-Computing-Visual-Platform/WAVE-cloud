import type { ReactNode } from "react";

/** 对齐 MUI X 虚拟滚动列表核心 props */
export type VirtualListProps<T> = {
  items: readonly T[];
  estimateSize: number;
  overscan?: number;
  getItemKey?: (item: T, index: number) => string | number;
  renderItem: (item: T, index: number) => ReactNode;
  className?: string;
  /** 列表可视区域高度（px） */
  height?: number;
};

export type VirtualGridProps<T> = {
  items: readonly T[];
  columnCount: number;
  estimateRowHeight: number;
  gap?: number;
  getItemKey?: (item: T, index: number) => string | number;
  renderItem: (item: T, index: number) => ReactNode;
  className?: string;
  height?: number;
};

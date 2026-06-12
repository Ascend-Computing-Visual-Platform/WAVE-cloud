import type { ReactNode } from "react";

/** 对齐 @mui/x-tree-view `TreeViewBaseItem` */
export type TreeViewBaseItem<T extends object = object> = {
  id: string;
  label: string;
  children?: TreeViewBaseItem<T>[];
  disabled?: boolean;
} & T;

export type TreeViewProps<T extends object = object> = {
  items: TreeViewBaseItem<T>[];
  defaultExpandedItems?: string[];
  expandedItems?: string[];
  onExpandedItemsChange?: (ids: string[]) => void;
  selectedItems?: string | null;
  onSelectedItemsChange?: (id: string | null) => void;
  multiSelect?: boolean;
  disabledItemsFocusable?: boolean;
  className?: string;
  /** 自定义节点标签渲染 */
  renderItemLabel?: (item: TreeViewBaseItem<T>) => ReactNode;
};

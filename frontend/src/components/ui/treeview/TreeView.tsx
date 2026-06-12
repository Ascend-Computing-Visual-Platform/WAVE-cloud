import { useCallback, useState } from "react";
import { cn } from "@/lib/utils";
import { TreeViewItem } from "./TreeViewItem";
import type { TreeViewProps } from "./types";

export function TreeView<T extends object = object>({
  items,
  defaultExpandedItems = [],
  expandedItems: expandedControlled,
  onExpandedItemsChange,
  selectedItems: selectedControlled,
  onSelectedItemsChange,
  className,
  renderItemLabel,
}: TreeViewProps<T>) {
  const [expandedInternal, setExpandedInternal] = useState<string[]>(defaultExpandedItems);
  const [selectedInternal, setSelectedInternal] = useState<string | null>(null);

  const expanded = expandedControlled ?? expandedInternal;
  const setExpanded = onExpandedItemsChange ?? setExpandedInternal;
  const selectedId = selectedControlled ?? selectedInternal;
  const setSelectedId = onSelectedItemsChange ?? setSelectedInternal;

  const expandedSet = new Set(expanded);

  const toggle = useCallback(
    (id: string) => {
      const next = new Set(expanded);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setExpanded([...next]);
    },
    [expanded, setExpanded],
  );

  return (
    <ul role="tree" className={cn("flex flex-col gap-0.5 p-1", className)}>
      {items.map((item) => (
        <TreeViewItem
          key={item.id}
          item={item}
          depth={0}
          expandedSet={expandedSet}
          onToggle={toggle}
          selectedId={selectedId}
          onSelect={setSelectedId}
          renderItemLabel={renderItemLabel}
        />
      ))}
    </ul>
  );
}

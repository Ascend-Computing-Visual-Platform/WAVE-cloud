import type { ReactNode } from "react";
import { MotionCollapse } from "@/components/ui/motion/MotionCollapse";
import { cn } from "@/lib/utils";
import type { TreeViewBaseItem } from "./types";

export function TreeViewItem<T extends object = object>({
  item,
  depth,
  expandedSet,
  onToggle,
  selectedId,
  onSelect,
  renderItemLabel,
}: {
  item: TreeViewBaseItem<T>;
  depth: number;
  expandedSet: Set<string>;
  onToggle: (id: string) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  renderItemLabel?: (item: TreeViewBaseItem<T>) => ReactNode;
}) {
  const hasChildren = Boolean(item.children?.length);
  const expanded = expandedSet.has(item.id);
  const selected = selectedId === item.id;

  return (
    <li role="treeitem" aria-expanded={hasChildren ? expanded : undefined} aria-selected={selected}>
      <button
        type="button"
        disabled={item.disabled}
        className={cn(
          "flex w-full items-center gap-2 rounded-full px-3 py-1.5 text-left text-sm transition-colors",
          selected
            ? "bg-(--menu-list-item-active-bg) text-(--menu-list-item-active-fg)"
            : "text-(--menu-list-item-fg) hover:bg-(--menu-list-item-hover-bg) hover:text-(--menu-list-item-hover-fg)",
          item.disabled && "pointer-events-none opacity-38",
        )}
        style={{ paddingLeft: `${12 + depth * 16}px` }}
        onClick={() => {
          if (hasChildren) onToggle(item.id);
          onSelect(item.id);
        }}
      >
        {hasChildren ? (
          <i
            className={cn(
              "far fa-chevron-right w-3 shrink-0 text-[10px] transition-transform",
              expanded && "rotate-90",
            )}
            aria-hidden
          />
        ) : (
          <span className="w-3 shrink-0" aria-hidden />
        )}
        <span className="min-w-0 flex-1 truncate">
          {renderItemLabel ? renderItemLabel(item) : item.label}
        </span>
      </button>
      {hasChildren && (
        <MotionCollapse open={expanded}>
          <ul role="group" className="flex flex-col gap-0.5">
            {item.children!.map((child) => (
              <TreeViewItem
                key={child.id}
                item={child}
                depth={depth + 1}
                expandedSet={expandedSet}
                onToggle={onToggle}
                selectedId={selectedId}
                onSelect={onSelect}
                renderItemLabel={renderItemLabel}
              />
            ))}
          </ul>
        </MotionCollapse>
      )}
    </li>
  );
}

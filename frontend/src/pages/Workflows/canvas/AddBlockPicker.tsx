import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import {
  getWorkflowBlockSections,
  type WorkflowBlockItem,
  type WorkflowBlockSection,
} from "./workflowBlockCatalog";

type Tab = "all" | "custom";

export function AddBlockPicker({
  onSelect,
  onClose,
  className,
}: {
  onSelect: (block: WorkflowBlockItem) => void;
  onClose: () => void;
  className?: string;
}) {
  const { t, i18n } = useTranslation("workflows");
  const { t: tc } = useTranslation("common");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return getWorkflowBlockSections().map((section) => {
      let items = section.items;
      if (tab === "custom") {
        items = items.filter((i) => i.custom);
      }
      if (q) {
        items = items.filter(
          (i) =>
            i.label.toLowerCase().includes(q) ||
            i.type.toLowerCase().includes(q) ||
            section.title.toLowerCase().includes(q),
        );
      }
      return { ...section, items };
    }).filter((s) => s.items.length > 0 || (!q && tab === "all"));
  }, [query, tab, i18n.language]);

  return (
    <div
      className={cn(
        "flex h-[min(500px,70vh)] w-96 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-none",
        className,
      )}
    >
      <div className="sticky top-0 z-10 shrink-0 border-b border-border bg-card p-4">
        <div className="ghost-node-drag-handle flex cursor-grab flex-row items-center justify-between gap-1 active:cursor-grabbing">
          <h3 className="m-0 text-base font-medium text-foreground">{t("addBlock")}</h3>
          <button
            type="button"
            className="nodrag flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--state-hover)] hover:text-foreground"
            aria-label={tc("close")}
            onClick={onClose}
          >
            <i className="far fa-times text-sm" aria-hidden />
          </button>
        </div>
        <div className="nodrag pt-2">
          <input
            id="add-block-searchbar"
            type="text"
            placeholder={t("searchBlocks")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="nodrag w-full rounded border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>
        <div className="nodrag mt-2 flex gap-1">
          <button
            type="button"
            className={cn(
              "rounded px-2 py-1 text-xs transition-colors",
              tab === "all"
                ? "bg-blue-100 text-blue-700"
                : "bg-muted text-muted-foreground hover:bg-[var(--state-hover)]",
            )}
            onClick={() => setTab("all")}
          >
            {t("allBlocks")}
          </button>
          <button
            type="button"
            className={cn(
              "rounded px-2 py-1 text-xs transition-colors",
              tab === "custom"
                ? "bg-blue-100 text-blue-700"
                : "bg-muted text-muted-foreground hover:bg-[var(--state-hover)]",
            )}
            onClick={() => setTab("custom")}
          >
            {t("customBlocks")}
          </button>
        </div>
      </div>

      <div className="nodrag nowheel scrollbar-hidden min-h-0 flex-1 overflow-y-auto bg-card px-2 py-1">
        <div className="pb-12">
          {sections.map((section) => (
            <BlockSectionRow
              key={section.id}
              section={section}
              expanded={expanded === section.id}
              onToggle={() =>
                setExpanded((id) => (id === section.id ? null : section.id))
              }
              onSelect={onSelect}
            />
          ))}
          {sections.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t("noMatchingBlocks")}</p>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        className="nodrag shrink-0 border-t border-border bg-card p-3 text-center text-sm font-medium text-muted-foreground transition-colors hover:bg-[var(--state-hover)]"
        onClick={onClose}
      >
        {t("viewAllBlocks")}
      </button>
    </div>
  );
}

function BlockPickerItem({
  item,
  sectionIcon,
  onSelect,
}: {
  item: WorkflowBlockItem;
  sectionIcon: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className="flex w-full items-start justify-between border-b border-border p-3 text-left transition-colors last:border-b-0 hover:bg-[var(--state-hover)]"
      onClick={onSelect}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-muted">
          <i className={cn(sectionIcon, "text-lg text-muted-foreground")} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-foreground">{item.label}</div>
          <div className="truncate text-[10px] text-muted-foreground">{item.type}</div>
        </div>
      </div>
      <span
        className="relative flex h-5 w-5 shrink-0 cursor-help items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground"
        onClick={(e) => e.stopPropagation()}
        role="presentation"
      >
        <i className="far fa-question-circle text-xs" aria-hidden />
      </span>
    </button>
  );
}

function BlockSectionRow({
  section,
  expanded,
  onToggle,
  onSelect,
}: {
  section: WorkflowBlockSection & { items: WorkflowBlockItem[] };
  expanded: boolean;
  onToggle: () => void;
  onSelect: (block: WorkflowBlockItem) => void;
}) {
  return (
    <div className="blockSection mb-1">
      <button
        type="button"
        className={cn(
          "blockSectionHeader flex w-full cursor-pointer flex-row gap-1.5 rounded-lg text-left transition-colors hover:bg-[var(--state-hover)]",
          section.colorClass,
        )}
        onClick={onToggle}
      >
        <div className="flex h-full w-full flex-row gap-1.5">
          <div className="flex flex-row items-center gap-2 px-2 py-1">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <i className={section.icon} aria-hidden />
            </div>
            <div className="flex flex-col">
              <h3 className="text-sm font-medium text-foreground">{section.title}</h3>
              <p className="text-xs text-muted-foreground">{section.description}</p>
            </div>
          </div>
          <div className="ml-auto flex items-center pr-2">
            <i
              className={cn(
                "far text-xs text-muted-foreground transition-transform",
                expanded ? "fa-chevron-down" : "fa-chevron-right",
              )}
              aria-hidden
            />
          </div>
        </div>
      </button>
      {expanded ? (
        <ul className="mb-2 ml-2 border-l border-border pl-2">
          {section.items.map((item) => (
            <li key={item.type}>
              <BlockPickerItem
                item={item}
                sectionIcon={section.icon}
                onSelect={() => onSelect(item)}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

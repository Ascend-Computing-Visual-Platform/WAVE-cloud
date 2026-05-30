import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import {
  getWorkflowBlockSections,
  type WorkflowBlockItem,
  type WorkflowBlockSection,
} from "./workflowBlockCatalog";
import type { BlockItemTag } from "../registry";
import "./add-block-picker.css";

type Tab = "all" | "custom";

type SectionView = WorkflowBlockSection & { items: WorkflowBlockItem[] };

function filterSectionItems(section: SectionView, tab: Tab, query: string): WorkflowBlockItem[] {
  const q = query.trim().toLowerCase();
  let items = section.items;
  if (tab === "custom") {
    items = items.filter((i) => i.custom);
  }
  if (q) {
    items = items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.type.toLowerCase().includes(q),
    );
  }
  return items;
}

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
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);

  const sections = useMemo(() => getWorkflowBlockSections(), [i18n.language]);

  const listSections = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sections
      .map((section) => ({
        ...section,
        items: filterSectionItems(section, tab, query),
      }))
      .filter((s) => s.items.length > 0 || (!q && tab === "all"));
  }, [sections, query, tab]);

  const activeSection = useMemo(
    () => (activeSectionId ? sections.find((s) => s.id === activeSectionId) : undefined),
    [sections, activeSectionId],
  );

  const activeItems = useMemo(() => {
    if (!activeSection) return [];
    return filterSectionItems(activeSection, tab, query);
  }, [activeSection, tab, query]);

  const showFooter = !activeSectionId;

  return (
    <div
      className={cn(
        "add-block-picker flex h-[500px] w-96 flex-col overflow-hidden rounded-xl bg-card shadow-none",
        className,
      )}
    >
      <div className="sticky top-0 z-10 shrink-0 bg-card p-4">
        <div className="ghost-node-drag-handle flex cursor-grab flex-row items-center justify-between gap-1 active:cursor-grabbing">
          <div className="flex flex-1 flex-row items-center justify-start gap-2">
            {activeSection ? (
              <>
                <div className={cn("blockIcon", activeSection.colorClass)}>
                  <i className={activeSection.icon} aria-hidden />
                </div>
                <h3 className="m-0 text-base font-medium text-foreground">{activeSection.title}</h3>
              </>
            ) : (
              <h3 className="m-0 text-base font-medium text-foreground">{t("addBlock")}</h3>
            )}
          </div>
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
                ? "bg-blue-100 text-blue-700 dark:bg-primary/15 dark:text-primary"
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
                ? "bg-blue-100 text-blue-700 dark:bg-primary/15 dark:text-primary"
                : "bg-muted text-muted-foreground hover:bg-[var(--state-hover)]",
            )}
            onClick={() => setTab("custom")}
          >
            {t("customBlocks")}
          </button>
        </div>
      </div>

      {activeSection ? (
        <div className="add-block-picker-back nodrag shrink-0 px-4 py-2">
          <button
            type="button"
            className="flex w-full cursor-pointer rounded-lg px-2 py-1.5 text-sm text-foreground transition-colors duration-200"
            onClick={() => {
              setActiveSectionId(null);
              setQuery("");
            }}
          >
            <span className="flex items-center gap-1.5">
              <i className="far fa-fw fa-chevron-left" aria-hidden />
              {tc("back")}
            </span>
          </button>
        </div>
      ) : null}

      <div
        className={cn(
          "add-block-picker-scroll nodrag nowheel flex h-auto min-h-0 flex-1 flex-col gap-1 overflow-y-auto bg-card px-2 py-1",
        )}
      >
        {activeSection ? (
          <div className="flex flex-col gap-4 pb-2">
            <div className="space-y-1">
              {activeItems.map((item) => (
                <BlockListItem
                  key={item.type}
                  item={item}
                  colorClass={activeSection.colorClass}
                  onSelect={() => onSelect(item)}
                />
              ))}
              {activeItems.length === 0 ? (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t("noMatchingBlocks")}</p>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="pb-12">
            {listSections.map((section) => (
              <BlockSectionRow
                key={section.id}
                section={section}
                onOpen={() => {
                  if (section.items.length > 0) {
                    setActiveSectionId(section.id);
                    setQuery("");
                  }
                }}
              />
            ))}
            {listSections.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">{t("noMatchingBlocks")}</p>
            ) : null}
          </div>
        )}
      </div>

      {showFooter ? (
        <div
          role="button"
          tabIndex={0}
          className="nodrag absolute bottom-0 left-0 right-0 flex cursor-pointer justify-center bg-card p-3 transition-colors duration-200 hover:bg-[var(--state-hover)]"
          onClick={onClose}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") onClose();
          }}
        >
          <span className="text-sm font-medium text-muted-foreground">{t("viewAllBlocks")}</span>
        </div>
      ) : null}
    </div>
  );
}

function BlockTag({ tag }: { tag: BlockItemTag }) {
  const { t } = useTranslation("workflows");
  const config = {
    popular: { icon: "fal fa-star", label: t("blocks.tags.popular") },
    gpu: { icon: "fal fa-microchip", label: t("blocks.tags.gpu") },
    inDevelopment: { icon: "fal fa-hammer", label: t("blocks.tags.inDevelopment") },
  }[tag];

  return (
    <div className="blockTag">
      <i className={config.icon} aria-hidden />
      {config.label}
    </div>
  );
}

function BlockListItem({
  item,
  colorClass,
  onSelect,
}: {
  item: WorkflowBlockItem;
  colorClass: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={cn("blockListItem group", colorClass)}
      data-block-type={item.type}
      title={item.description}
      onClick={onSelect}
    >
      <div className={cn("blockIcon", colorClass)}>
        <i className={item.icon} aria-hidden />
      </div>
      <div className="blockInfo min-w-0 flex-1">
        <div className="blockTitle">
          <h3>{item.label}</h3>
          {item.tags.length > 0 ? (
            <div className="blockTags">
              {item.tags.map((tag) => (
                <BlockTag key={tag} tag={tag} />
              ))}
            </div>
          ) : null}
        </div>
        {item.description ? <p className="blockDescription">{item.description}</p> : null}
      </div>
    </button>
  );
}

function BlockSectionRow({
  section,
  onOpen,
}: {
  section: SectionView;
  onOpen: () => void;
}) {
  const hasItems = section.items.length > 0;

  return (
    <div className="blockSection">
      <div
        role="button"
        tabIndex={0}
        data-walkthrough={`section-${section.id}`}
        className={cn("blockSectionHeader flex cursor-pointer", section.colorClass, !hasItems && "opacity-60")}
        onClick={() => {
          if (hasItems) onOpen();
        }}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && hasItems) onOpen();
        }}
      >
        <div className="flex h-full w-full flex-row gap-1.5">
          <div className="flex flex-row items-center gap-2 px-2 py-1">
            <div className="blockIcon">
              <i className={section.icon} aria-hidden />
            </div>
            <div className="flex flex-col">
              <h3 className="text-sm font-medium text-foreground">{section.title}</h3>
              <p className="text-xs text-muted-foreground opacity-75">{section.description}</p>
            </div>
          </div>
          <div className="ml-auto flex items-center pr-2">
            <i className="far fa-chevron-right text-xs text-muted-foreground" aria-hidden />
          </div>
        </div>
      </div>
    </div>
  );
}

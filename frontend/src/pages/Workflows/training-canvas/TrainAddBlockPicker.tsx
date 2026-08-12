import { useState } from "react";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { emptyStateClass } from "@/lib/m3Classes";
import { Input } from "@/components/ui/input";
import type { TrainBlockCategory } from "@/types/trainPipeline";
import { getCategoryList, getTrainBlocksByCategory } from "./trainBlockRegistry";

type PickerView = "categories" | "section";

export function TrainAddBlockPicker({
  onSelect,
  onClose,
  className,
}: {
  onSelect: (blockType: string) => void;
  onClose: () => void;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [pickerView, setPickerView] = useState<PickerView>("categories");
  const [activeCategory, setActiveCategory] = useState<TrainBlockCategory | null>(null);

  const blocksByCategory = getTrainBlocksByCategory();
  const categories = getCategoryList();

  const q = query.trim().toLowerCase();

  // Filter blocks within a section
  function filterSectionBlocks(cat: TrainBlockCategory) {
    const blocks = blocksByCategory[cat] ?? [];
    if (!q) return blocks;
    return blocks.filter(
      (b) =>
        b.label.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q) ||
        b.type.toLowerCase().includes(q),
    );
  }

  const activeBlocks = activeCategory ? filterSectionBlocks(activeCategory) : [];

  function goBackToCategories() {
    setPickerView("categories");
    setActiveCategory(null);
    setQuery("");
  }

  return (
    <div
      className={cn(
        "relative flex h-[500px] w-80 flex-col overflow-hidden rounded-xl bg-[var(--surface-container)] shadow-xl",
        className,
      )}
    >
      {/* Header */}
      <div className="sticky top-0 z-10 shrink-0 bg-[var(--surface-container)] p-4">
        <div className="flex flex-row items-center justify-between gap-1">
          <div className="flex flex-1 flex-row items-center gap-2">
            {pickerView === "section" && activeCategory ? (
              <>
                <div
                  className={cn(
                    "flex size-6 items-center justify-center rounded text-white text-xs",
                    categories.find((c) => c.id === activeCategory)?.colorClass === "teal" && "bg-teal-500",
                    categories.find((c) => c.id === activeCategory)?.colorClass === "purple" && "bg-purple-500",
                    categories.find((c) => c.id === activeCategory)?.colorClass === "orange" && "bg-orange-500",
                    categories.find((c) => c.id === activeCategory)?.colorClass === "blue" && "bg-blue-500",
                    categories.find((c) => c.id === activeCategory)?.colorClass === "green" && "bg-green-500",
                  )}
                >
                  <i className={categories.find((c) => c.id === activeCategory)?.icon} aria-hidden />
                </div>
                <h3 className="m-0 text-base font-medium text-foreground">
                  {categories.find((c) => c.id === activeCategory)?.title}
                </h3>
              </>
            ) : (
              <h3 className="m-0 text-base font-medium text-foreground">Add Training Block</h3>
            )}
          </div>
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--state-hover)] hover:text-foreground"
            aria-label="Close"
            onClick={onClose}
          >
            <i className="far fa-times text-sm" aria-hidden />
          </button>
        </div>
        <div className="pt-2">
          <Input
            type="text"
            placeholder="Search blocks..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 text-sm"
          />
        </div>
      </div>

      {/* Back button when viewing a section */}
      {pickerView === "section" ? (
        <div className="shrink-0 px-4 pb-2">
          <button
            type="button"
            className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-muted-foreground hover:bg-[var(--state-hover)] hover:text-foreground transition-colors"
            onClick={goBackToCategories}
          >
            <i className="far fa-arrow-left text-xs" aria-hidden />
            All Categories
          </button>
        </div>
      ) : null}

      <ScrollAreaFill className="flex-1 px-4">
        <div className="flex flex-col gap-1 pb-2">
          {pickerView === "section" && activeCategory ? (
            <>
              {activeBlocks.map((block) => (
                <button
                  key={block.type}
                  type="button"
                  className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-[var(--state-hover)] transition-colors"
                  onClick={() => onSelect(block.type)}
                >
                  <div
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded text-white text-[10px]",
                      categories.find((c) => c.id === activeCategory)?.colorClass === "teal" && "bg-teal-500",
                      categories.find((c) => c.id === activeCategory)?.colorClass === "purple" && "bg-purple-500",
                      categories.find((c) => c.id === activeCategory)?.colorClass === "orange" && "bg-orange-500",
                      categories.find((c) => c.id === activeCategory)?.colorClass === "blue" && "bg-blue-500",
                      categories.find((c) => c.id === activeCategory)?.colorClass === "green" && "bg-green-500",
                    )}
                  >
                    <i className={block.icon} aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-foreground">{block.label}</div>
                    <div className="truncate text-[11px] text-muted-foreground">{block.description}</div>
                  </div>
                </button>
              ))}
              {activeBlocks.length === 0 ? (
                <div className={emptyStateClass}>
              <p className="text-sm text-muted-foreground">No matching blocks</p>
            </div>
              ) : null}
            </>
          ) : (
            categories.map((cat) => {
              const blocks = filterSectionBlocks(cat.id);
              if (q && blocks.length === 0) return null;
              return (
                <button
                  key={cat.id}
                  type="button"
                  className="flex items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-[var(--state-hover)] transition-colors"
                  onClick={() => {
                    if (blocks.length > 0) {
                      setActiveCategory(cat.id);
                      setPickerView("section");
                      setQuery("");
                    }
                  }}
                  disabled={!q && blocks.length === 0}
                >
                  <div
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-lg text-white text-sm",
                      cat.colorClass === "teal" && "bg-teal-500",
                      cat.colorClass === "purple" && "bg-purple-500",
                      cat.colorClass === "orange" && "bg-orange-500",
                      cat.colorClass === "blue" && "bg-blue-500",
                      cat.colorClass === "green" && "bg-green-500",
                    )}
                  >
                    <i className={cat.icon} aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-foreground">{cat.title}</div>
                    <div className="text-xs text-muted-foreground">{cat.description}</div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px]">{blocks.length}</span>
                    <i className="far fa-chevron-right text-[10px]" aria-hidden />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </ScrollAreaFill>
    </div>
  );
}

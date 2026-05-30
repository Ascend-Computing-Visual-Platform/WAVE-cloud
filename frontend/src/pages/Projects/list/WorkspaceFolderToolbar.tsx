import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { pe } from "../shared/projectM3Classes";

export function WorkspaceFolderToolbar({
  searchQuery,
  onSearchQueryChange,
  sortBy,
  onSortByChange,
  sortAsc,
  onSortAscChange,
  onCreateFolder,
  onNewProject,
  showFilters,
}: {
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  sortBy: "dateEdited" | "name";
  onSortByChange: (value: "dateEdited" | "name") => void;
  sortAsc: boolean;
  onSortAscChange: (value: boolean) => void;
  onCreateFolder: () => void;
  onNewProject: () => void;
  showFilters: boolean;
}) {
  const { t } = useTranslation("projects");

  return (
    <div className="m3-projects-workspace-toolbar px-4 py-3 md:px-6">
      <div
        className={cn(
          "flex flex-row flex-wrap items-center gap-3",
          showFilters ? "justify-between" : "justify-end",
        )}
      >
        {showFilters ? (
          <div className="flex min-w-0 flex-1 flex-row flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-40 lg:w-56">
              <i
                className="far fa-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground"
                aria-hidden
              />
              <Input
                type="search"
                className={cn(
                  "h-9 w-full rounded-[var(--radius-full)] pl-9 text-sm shadow-none",
                  pe.outline,
                )}
                placeholder={t("workspaceList.searchProjects")}
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                aria-label={t("workspaceList.searchProjects")}
              />
            </div>
            <button
              type="button"
              className={cn(
                pe.filterChip,
                "h-9 gap-1.5 px-3 text-xs transition-colors hover:bg-[var(--state-hover)]",
              )}
              onClick={() =>
                onSortByChange(sortBy === "dateEdited" ? "name" : "dateEdited")
              }
            >
              <span className="text-muted-foreground">{t("workspaceList.sortLabel")}</span>
              <span className="font-medium text-foreground">
                {sortBy === "dateEdited"
                  ? t("workspaceList.sortDateEdited")
                  : t("workspaceList.sortName")}
              </span>
              <i className="far fa-chevron-down text-[10px] opacity-70" aria-hidden />
            </button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="size-9 rounded-[var(--radius-sm)] shadow-none"
              aria-label={t("workspaceList.toggleSortDirection")}
              onClick={() => onSortAscChange(!sortAsc)}
            >
              <i
                className={cn(
                  "far text-muted-foreground",
                  sortAsc ? "fa-arrow-up-wide-short" : "fa-arrow-down-wide-short",
                )}
                aria-hidden
              />
            </Button>
          </div>
        ) : null}
        <div className="flex flex-row gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-9 gap-1.5 rounded-[var(--radius-full)] px-3 text-xs shadow-none"
            onClick={onCreateFolder}
          >
            <i className="far fa-plus text-xs" aria-hidden />
            <span className="whitespace-nowrap">{t("workspaceList.newFolder")}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-9 gap-1.5 rounded-[var(--radius-full)] px-4 text-xs shadow-none"
            onClick={onNewProject}
          >
            <i className="far fa-plus text-xs" aria-hidden />
            <span className="whitespace-nowrap">{t("workspaceList.newProject")}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

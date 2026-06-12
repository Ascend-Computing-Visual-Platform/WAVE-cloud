import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/input";
import { M3Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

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
            <SearchInput
              containerClassName="w-full sm:w-40 lg:w-56"
              placeholder={t("workspaceList.searchProjects")}
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              aria-label={t("workspaceList.searchProjects")}
            />
            <M3Select
              value={sortBy}
              onValueChange={(v) => onSortByChange(v as "dateEdited" | "name")}
              aria-label={t("workspaceList.sortLabel")}
              prefix={<span className="text-muted-foreground">{t("workspaceList.sortLabel")}</span>}
              options={[
                { value: "dateEdited", label: t("workspaceList.sortDateEdited") },
                { value: "name", label: t("workspaceList.sortName") },
              ]}
            />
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
            size="toolbar"
            className="px-3 text-xs"
            onClick={onCreateFolder}
          >
            <i className="far fa-plus text-xs" aria-hidden />
            <span className="whitespace-nowrap">{t("workspaceList.newFolder")}</span>
          </Button>
          <Button
            type="button"
            size="toolbar"
            className="px-4 text-xs"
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

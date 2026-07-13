import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { M3Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export function WorkspaceFolderToolbar({
  sortBy,
  onSortByChange,
  sortAsc,
  onSortAscChange,
  onCreateFolder,
  onNewProject,
  showFilters,
}: {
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
    <div className={cn("flex flex-row flex-wrap items-center gap-3", showFilters ? "justify-between" : "justify-end")}>
      {showFilters && (
        <div className="flex min-w-0 flex-1 flex-row flex-wrap items-center gap-2">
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
            <i className={cn("far text-muted-foreground", sortAsc ? "fa-arrow-up-wide-short" : "fa-arrow-down-wide-short")} aria-hidden />
          </Button>
        </div>
      )}
      <div className="flex flex-row gap-2">
        <Button type="button" variant="secondary" size="toolbar" onClick={onCreateFolder}>
          <i className="far fa-plus text-xs" aria-hidden />
          {t("workspaceList.newFolder")}
        </Button>
        <Button type="button" size="toolbar" onClick={onNewProject}>
          <i className="far fa-plus text-xs" aria-hidden />
          {t("workspaceList.newProject")}
        </Button>
      </div>
    </div>
  );
}

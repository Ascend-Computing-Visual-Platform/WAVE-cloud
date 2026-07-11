import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { getSessionUsername } from "@/lib/sessionUser";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchInput } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StaggerItem, StaggerList } from "@/components/ui/motion";
import { WorkflowListCard } from "./WorkflowListCard";
import { WorkflowListTable, WorkflowListTableSkeleton } from "./WorkflowListTable";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { useWorkflowsList } from "./useWorkflowsList";

type ViewMode = "grid" | "list";

const TOOLBAR_LABEL_BTN =
  "min-w-[7.25rem] justify-center gap-1.5 px-4 [&>span]:max-w-[5.5rem] [&>span]:truncate";

export function WorkflowsListPage() {
  const { t } = useTranslation("workflows");
  const [view, setView] = useState<ViewMode>("grid");
  const username = getSessionUsername();
  const avatarUrl = localStorage.getItem("avatar_url");

  const {
    loading,
    query,
    setQuery,
    creating,
    filtered,
    selectedIds,
    selectedCount,
    toggleWorkflowSelect,
    clearSelection,
    removeWorkflowFromList,
    handleBatchDelete,
    handleCreate,
  } = useWorkflowsList();

  const staggerEnabled = !loading && filtered.length > 0;

  return (
    <ScrollAreaFill className="flex h-full w-full flex-col gap-2 bg-background">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-4 py-6 md:px-8">
      <div className="sticky top-0 z-30 flex flex-col gap-4 bg-background pb-4">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <h1 className="!m-0 text-2xl font-semibold tracking-tight text-foreground">{t("listPage.title")}</h1>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground"
              aria-label={t("tips.workflowListHelp")}
              title={t("tips.workflowListHelp")}
              onClick={() => toast.info(t("tips.listHelpToast"))}
            >
              <i className="far fa-info-circle" aria-hidden />
            </Button>
          </div>
          <div className="flex flex-1 flex-row flex-wrap items-center justify-end gap-2">
            <div
              className="flex size-9 items-center justify-center overflow-hidden rounded-full bg-muted ring-1 ring-border"
              title={username}
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="size-full object-cover" />
              ) : (
                <span className="text-xs font-semibold text-muted-foreground">
                  {username.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <Button variant="outline" size="sm" className="gap-1.5" asChild>
              <Link to="/workspace-settings/members">
                <i className="far fa-user-plus text-[10px]" aria-hidden />
                <span className="hidden max-w-[4.5rem] truncate text-xs font-medium sm:inline">
                  {t("listPage.inviteMembers")}
                </span>
              </Link>
            </Button>
          </div>
        </div>

        <div className="z-30 flex flex-wrap items-center gap-2">
          <SearchInput
            id="workflows-search"
            containerClassName="sm:w-80"
            placeholder={t("listPage.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0"
            aria-label={t("tips.newFolder")}
            title={t("tips.newFolder")}
            onClick={() => toast.info(t("tips.newFolderToast"))}
          >
            <i className="far fa-folder-plus text-sm" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={TOOLBAR_LABEL_BTN}
            onClick={() => {
              toast.info("模板库 - 正在加载预设模板...");
              void handleCreate();
            }}
          >
            <i className="far fa-network-wired shrink-0" aria-hidden />
            <span>探索模板</span>
          </Button>
          <Button
            type="button"
            size="sm"
            className={TOOLBAR_LABEL_BTN}
            disabled={creating}
            onClick={() => void handleCreate()}
          >
            <i className="far fa-plus shrink-0" aria-hidden />
            <span>{creating ? "创建中…" : "创建工作流"}</span>
          </Button>
          <div
            className="ml-auto inline-flex rounded-full bg-[var(--surface-container)] /40 p-0.5"
            role="group"
            aria-label="视图切换"
          >
            <Button
              type="button"
              variant={view === "list" ? "tonal" : "ghost"}
              size="icon-sm"
              className="rounded-full"
              aria-label="列表视图"
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              <i className="far fa-list-ul" aria-hidden />
            </Button>
            <Button
              type="button"
              variant={view === "grid" ? "tonal" : "ghost"}
              size="icon-sm"
              className="rounded-full"
              aria-label="网格视图"
              aria-pressed={view === "grid"}
              onClick={() => setView("grid")}
            >
              <i className="far fa-th" aria-hidden />
            </Button>
          </div>
        </div>

        {selectedCount > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2">
            <span className="text-sm font-medium text-foreground">已选 {selectedCount} 项</span>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={clearSelection}>
                取消选择
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="gap-1.5"
                onClick={() => void handleBatchDelete()}
              >
                <i className="far fa-trash text-xs" aria-hidden />
                删除所选
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {loading ? (
        view === "list" ? (
          <WorkflowListTableSkeleton />
        ) : (
          <div className="grid grid-cols-1 gap-6 pb-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-54.25 w-full rounded-md" />
            ))}
          </div>
        )
      ) : filtered.length === 0 ? (
        <div className="py-16">
          <EmptyState
            title={query ? t("listPage.noSearchResults") : t("listPage.emptyTitle")}
            description={query ? t("listPage.noSearchResultsDesc") : t("listPage.emptyDesc")}
            action={
              !query ? (
                <Button size="default" disabled={creating} onClick={() => void handleCreate()}>
                  <i className="far fa-plus" aria-hidden />
                  {t("listPage.createFirst")}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : view === "grid" ? (
        <StaggerList
          enabled={staggerEnabled}
          className="relative grid w-full grid-cols-1 gap-6 pb-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {filtered.map((w) => (
            <StaggerItem key={w.id}>
              <WorkflowListCard
                workflow={w}
                selected={selectedIds.has(w.id)}
                onToggleSelect={toggleWorkflowSelect}
                onDeleted={removeWorkflowFromList}
              />
            </StaggerItem>
          ))}
        </StaggerList>
      ) : (
        <WorkflowListTable workflows={filtered} />
      )}
      </div>
    </ScrollAreaFill>
  );
}

import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { M3Select } from "@/components/ui/select";
import type { ProjectSummary } from "@/types/workspace";
import { ImageBrowseLayout } from "../shared/ImageBrowseLayout";
import { formatProjectDisplayLabel } from "../shared/projectI18nUtils";
import { AssetAddToProjectDialog } from "./AssetAddToProjectDialog";
import { imageKey, type WorkspaceImage } from "./assetLibraryUtils";
import { useAssetLibraryBrowse } from "./useAssetLibraryBrowse";
import "../dataset/project-dataset-browse.css";

export function AssetLibraryTab({ projects }: { projects: ProjectSummary[] }) {
  const { t } = useTranslation("projects");
  const navigate = useNavigate();
  const imageSearchInputRef = useRef<HTMLInputElement>(null);
  const [addToProjectOpen, setAddToProjectOpen] = useState(false);

  const {
    state,
    actions,
    images,
    pageImages,
    filteredCount,
    totalPages,
    safePage,
    annotationByKey,
    splitOptions,
    projectOptions,
    projectFilter,
    setProjectFilter,
    loading,
    loadError,
    handleExport,
    handleTagConfirm,
    handleDeleteConfirm,
    handleRetry,
    triggerSearch,
  } = useAssetLibraryBrowse(projects);

  const { selectedIds } = state;
  const { setPage } = actions;

  const resetPage = useCallback(() => setPage(1), [setPage]);

  const bulkActions = [
    { icon: "fa-tag", label: t("assetLibrary.bulkAddTags"), action: "addTags" },
    { icon: "fa-folder-plus", label: t("assetLibrary.bulkNewProject"), action: "newProject" },
    { icon: "fa-arrow-right", label: t("assetLibrary.bulkAddToProject"), action: "addToProject" },
    { icon: "fa-trash-alt", label: t("assetLibrary.bulkDelete"), action: "delete" },
  ];

  const handleBulkAction = useCallback(
    (action: string) => {
      if (selectedIds.size === 0) return;
      switch (action) {
        case "addTags":
          actions.setTagDialogOpen(true);
          break;
        case "newProject":
          void navigate("/projects/create");
          toast.info(t("assetLibrary.newProjectHint"));
          break;
        case "addToProject":
          setAddToProjectOpen(true);
          break;
        case "delete":
          actions.setDeleteDialogOpen(true);
          break;
        default:
          break;
      }
    },
    [selectedIds, actions, navigate, t],
  );

  const handleAddToProject = useCallback(
    (targetSlug: string) => {
      const target = projects.find((p) => p.slug === targetSlug);
      if (!target) return;
      setAddToProjectOpen(false);
      void navigate(`/projects/${targetSlug}/dataset`);
      toast.info(t("assetLibrary.addToProjectNavigate", { name: formatProjectDisplayLabel(target.name) }));
    },
    [projects, navigate, t],
  );

  const handleSearchByImage = useCallback(
    (file: File) => {
      const baseName = file.name.replace(/\.[^.]+$/, "");
      actions.setSearchQuery(baseName);
      actions.setFilenameFilter(file.name);
      resetPage();
      toast.info(t("assetLibrary.searchByImageApplied", { name: file.name }));
    },
    [actions, resetPage, t],
  );

  const extraFilters = (
    <>
      <M3Select
        value={projectFilter}
        onValueChange={(v) => {
          setProjectFilter(v);
          resetPage();
        }}
        aria-label={t("assetLibrary.filterProjects")}
        prefix={<span className="text-muted-foreground">{t("assetLibrary.filterProjects")}：</span>}
        options={projectOptions}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-1.5 shadow-none"
        onClick={() => imageSearchInputRef.current?.click()}
      >
        <i className="far fa-image text-xs text-muted-foreground" aria-hidden />
        {t("assetLibrary.searchByImage")}
      </Button>
      <input
        ref={imageSearchInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleSearchByImage(file);
          e.target.value = "";
        }}
      />
    </>
  );

  const noopSplitConfirm = useCallback(async () => {}, []);

  return (
    <div className="m3-asset-library">
      <ImageBrowseLayout
        className="m3-asset-library-browse"
        images={images}
        filteredImages={images}
        pageImages={pageImages}
        totalCount={filteredCount}
        filteredCount={filteredCount}
        totalPages={totalPages}
        safePage={safePage}
        annotationByImageId={annotationByKey}
        state={state}
        actions={{
          ...actions,
          setSplitFilter: (v: string) => {
            actions.setSplitFilter(v);
            resetPage();
          },
        }}
        splitOptions={splitOptions}
        bulkActions={bulkActions}
        onExport={handleExport}
        onBulkAction={handleBulkAction}
        onTagConfirm={handleTagConfirm}
        onSplitConfirm={noopSplitConfirm}
        onDeleteConfirm={handleDeleteConfirm}
        loading={loading}
        error={loadError}
        onRetry={handleRetry}
        extraFilters={extraFilters}
        getItemKey={(img) => imageKey(img as WorkspaceImage)}
        onSearchSubmit={triggerSearch}
        showSplitDialog={false}
        showHeader={false}
        renderListExtra={(img) => (
          <p className="truncate text-xs text-muted-foreground">
            {(img as WorkspaceImage).projectName}
          </p>
        )}
      />

      <AssetAddToProjectDialog
        open={addToProjectOpen}
        onOpenChange={setAddToProjectOpen}
        projects={projects}
        selectedCount={selectedIds.size}
        onConfirm={handleAddToProject}
      />
    </div>
  );
}

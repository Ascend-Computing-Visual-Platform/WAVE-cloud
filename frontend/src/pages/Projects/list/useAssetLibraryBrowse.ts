import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { downloadJsonFile } from "@/lib/uiFeedback";
import { bulkDeleteImages, bulkUpdateTags, queryDatasetAnnotations } from "@/api/datasets";
import type { ProjectSummary } from "@/types/workspace";
import { formatProjectDisplayLabel } from "../shared/projectI18nUtils";
import { getProjectDataset, removeImagesFromProject, subscribeProjectDataset } from "../shared/projectDatasetStore";
import { useImageBrowse } from "../shared/useImageBrowse";
import {
  FILTER_ALL,
  SPLIT_LABELS,
  groupKeysByProject,
  imageKey,
  loadWorkspaceImages,
  type WorkspaceImage,
} from "./assetLibraryUtils";

export function useAssetLibraryBrowse(projects: ProjectSummary[]) {
  const { t } = useTranslation("projects");
  const { state, actions, utils } = useImageBrowse(undefined, {
    selectionKeyFn: (img) => imageKey(img as WorkspaceImage),
  });

  const {
    searchQuery,
    filenameFilter,
    sortBy,
    showAnnotations,
    selectedIds,
    browseRevision,
  } = state;

  const { setBrowseRevision, setSelectedIds, setTagDialogOpen, setDeleteDialogOpen } = actions;

  const [splitFilter, setSplitFilter] = useState(FILTER_ALL);
  const [projectFilter, setProjectFilter] = useState(FILTER_ALL);
  const [images, setImages] = useState<WorkspaceImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [remoteAnnotationByKey, setRemoteAnnotationByKey] = useState<Record<string, unknown>>({});

  useEffect(() => {
    const unsubscribe = subscribeProjectDataset(() => setBrowseRevision((n) => n + 1));
    return () => {
      unsubscribe();
    };
  }, [setBrowseRevision]);

  const loadingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    if (!loadingRef.current) {
      loadingRef.current = true;
    }

    void loadWorkspaceImages(projects, projectFilter, {
      q: searchQuery,
      filename: filenameFilter,
      split: splitFilter,
      sort: sortBy,
    })
      .then((result) => {
        if (!cancelled) {
          setImages(result);
          setLoading(false);
          setLoadError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setImages([]);
          setLoading(false);
          setLoadError(true);
        }
      });

    return () => {
      cancelled = true;
      loadingRef.current = false;
    };
  }, [projects, projectFilter, searchQuery, filenameFilter, splitFilter, sortBy, browseRevision]);

  const filteredCount = images.length;
  const { totalPages, safePage } = utils.getPaginationInfo(filteredCount);
  const pageImages = useMemo(
    () => utils.getPageImages(images, filteredCount) as WorkspaceImage[],
    [images, filteredCount, utils],
  );

  const pageImageKeys = useMemo(() => pageImages.map(imageKey).join(","), [pageImages]);
  const prevAnnotationDepsRef = useRef({ showAnnotations, pageImageKeys });

  useEffect(() => {
    const prev = prevAnnotationDepsRef.current;
    const depsChanged =
      prev.showAnnotations !== showAnnotations || prev.pageImageKeys !== pageImageKeys;
    prevAnnotationDepsRef.current = { showAnnotations, pageImageKeys };

    if (!showAnnotations || !pageImageKeys) {
      if (depsChanged) setRemoteAnnotationByKey({});
      return;
    }

    const byProject = new Map<string, string[]>();
    for (const img of pageImages) {
      const list = byProject.get(img.projectSlug) ?? [];
      list.push(img.id);
      byProject.set(img.projectSlug, list);
    }

    let cancelled = false;
    void (async () => {
      const merged: Record<string, unknown> = {};
      await Promise.all(
        Array.from(byProject.entries()).map(async ([projectSlug, ids]) => {
          try {
            const remote = await queryDatasetAnnotations(projectSlug, ids, projectSlug);
            for (const [id, data] of Object.entries(remote)) {
              merged[`${projectSlug}:${id}`] = data;
            }
          } catch {
            // 忽略单项目标注加载失败
          }
        }),
      );
      if (!cancelled) setRemoteAnnotationByKey(merged);
    })();

    return () => {
      cancelled = true;
    };
  }, [showAnnotations, pageImageKeys, pageImages]);

  const annotationByKey = useMemo(() => {
    if (!showAnnotations) return {};
    const merged: Record<string, unknown> = { ...remoteAnnotationByKey };
    for (const img of pageImages) {
      const key = imageKey(img);
      if (merged[key]) continue;
      const local = getProjectDataset(img.projectSlug).annotationsByImageId[img.id];
      if (!local) continue;
      if (Array.isArray(local)) {
        if (local.length > 0) merged[key] = local;
      } else {
        merged[key] = local;
      }
    }
    return merged;
  }, [showAnnotations, pageImages, remoteAnnotationByKey]);

  const projectOptions = useMemo(
    () => [
      { value: FILTER_ALL, label: t("assetLibrary.allProjects") },
      ...projects.map((p) => ({
        value: p.slug,
        label: formatProjectDisplayLabel(p.name),
      })),
    ],
    [projects, t],
  );

  const splitOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const img of images) {
      const value = img.split ?? "unassigned";
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [
      { value: FILTER_ALL, label: t("assetLibrary.allSplits") },
      ...Object.entries(SPLIT_LABELS).map(([value, label]) => ({
        value,
        label: counts.has(value) ? `${label} (${counts.get(value)})` : label,
      })),
    ];
  }, [images, t]);

  const handleExport = useCallback(() => {
    const exportImages =
      selectedIds.size > 0
        ? images.filter((img) => selectedIds.has(imageKey(img)))
        : images;
    const exportData = {
      images: exportImages.map((img) => ({
        id: img.id,
        name: img.name,
        project: img.projectName,
        project_slug: img.projectSlug,
        annotated: img.annotated,
        split: img.split,
      })),
      exported_at: new Date().toISOString(),
      total_count: exportImages.length,
    };
    downloadJsonFile(exportData, `asset-library-export-${Date.now()}.json`);
    toast.success(t("assetLibrary.exportDone"));
  }, [images, selectedIds, t]);

  const handleTagConfirm = useCallback(
    async (tags: string[], mode: "add" | "replace" | "remove") => {
      if (selectedIds.size === 0) return;
      const grouped = groupKeysByProject(selectedIds);
      let updated = 0;
      try {
        await Promise.all(
          Array.from(grouped.entries()).map(async ([projectSlug, imageIds]) => {
            const result = await bulkUpdateTags(projectSlug, imageIds, tags, mode, projectSlug);
            updated += result.updated;
          }),
        );
        toast.success(t("assetLibrary.tagsUpdated", { count: updated }));
        setSelectedIds(new Set());
        setTagDialogOpen(false);
        setBrowseRevision((n) => n + 1);
      } catch {
        toast.error(t("assetLibrary.tagsUpdateFailed"));
      }
    },
    [selectedIds, setBrowseRevision, setSelectedIds, setTagDialogOpen, t],
  );

  const handleDeleteConfirm = useCallback(async () => {
    if (selectedIds.size === 0) return;
    const deleteCount = selectedIds.size;
    const grouped = groupKeysByProject(selectedIds);
    let removed = 0;

    for (const [projectSlug, imageIds] of grouped.entries()) {
      removed += removeImagesFromProject(projectSlug, imageIds);
      try {
        await bulkDeleteImages(projectSlug, imageIds, projectSlug);
      } catch {
        // 图片可能仅存于前端内存
      }
    }

    if (removed === 0 && grouped.size > 0) {
      toast.error(t("assetLibrary.deleteFailed"));
      return;
    }

    setSelectedIds(new Set());
    setDeleteDialogOpen(false);
    toast.success(t("assetLibrary.deleted", { count: deleteCount }));
    setBrowseRevision((n) => n + 1);
  }, [selectedIds, setBrowseRevision, setDeleteDialogOpen, setSelectedIds, t]);

  const handleRetry = useCallback(() => {
    setLoadError(false);
    setBrowseRevision((n) => n + 1);
  }, [setBrowseRevision]);

  const triggerSearch = useCallback(() => {
    setBrowseRevision((n) => n + 1);
  }, [setBrowseRevision]);

  const extendedState = {
    ...state,
    splitFilter,
  };

  const extendedActions = {
    ...actions,
    setSplitFilter,
  };

  return {
    state: extendedState,
    actions: extendedActions,
    utils,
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
  };
}

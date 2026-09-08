import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { ProjectImage } from "../shared/projectDatasetStore";
import { setProjectServerImageTotal } from "../shared/projectDatasetStore";
import { subscribeDatasetBrowseRefresh } from "../shared/projectDatasetHydration";
import { useProjectDataset } from "../shared/useProjectDataset";
import { useImageBrowse } from "../shared/useImageBrowse";
import { ImageBrowseLayout } from "../shared/ImageBrowseLayout";
import {
  browseDatasetImages,
  bulkMarkEmpty,
  bulkUpdateSplit,
  exportDatasetAnnotations,
  findDatasetByProjectId,
  queryDatasetAnnotations,
  type DatasetExportFormat,
} from "@/api/datasets";
import { resolveMediaUrl } from "@/api/client";
import { downloadBlobFile, downloadJsonFile } from "@/lib/uiFeedback";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { DatasetBrowseFacets, DatasetImageItem } from "@/types/api";
import {
  filterDatasetImages,
} from "./datasetBrowseUtils";

const FILTER_ALL = "all";

const SPLIT_LABELS: Record<string, string> = {
  train: "训练集",
  val: "验证集",
  test: "测试集",
  unlabeled: "未标注",
  unassigned: "未划分",
};

function toProjectImage(item: DatasetImageItem): ProjectImage {
  return {
    id: item.id,
    name: item.filename,
    previewUrl: resolveMediaUrl(item.preview_url ?? ""),
    annotated: item.annotated ?? false,
  };
}

export function DatasetBrowseView({
  images,
  uploadHref,
  projectSlug,
  projectId,
}: {
  images: ProjectImage[];
  uploadHref: string;
  projectSlug?: string;
  projectId?: string;
}) {
  const dataset = useProjectDataset(projectSlug);
  const { state, actions, utils } = useImageBrowse(projectSlug);

  const {
    searchQuery,
    filenameFilter,
    sortBy,
    showAnnotations,
    page,
    pageSize,
    selectedIds,
    browseRevision,
    remoteAnnotationByImageId,
  } = state;

  const {
    setSelectedIds,
    setBrowseRevision,
    setRemoteAnnotationByImageId,
  } = actions;

  // 额外的筛选状态
  const [splitFilter, setSplitFilter] = useState(FILTER_ALL);
  const [classFilter, setClassFilter] = useState(FILTER_ALL);
  const [tagFilter, setTagFilter] = useState(FILTER_ALL);
  const [facets, setFacets] = useState<DatasetBrowseFacets | null>(null);
  const [remoteImages, setRemoteImages] = useState<ProjectImage[] | null>(null);
  const [remoteTotal, setRemoteTotal] = useState<number | null>(null);
  const [remoteTotalPages, setRemoteTotalPages] = useState<number | null>(null);
  const [browseError, setBrowseError] = useState(false);

  // 订阅刷新
  useEffect(() => {
    if (!projectSlug) return;
    return subscribeDatasetBrowseRefresh(projectSlug, () => {
      setBrowseRevision((revision: number) => revision + 1);
    });
  }, [projectSlug, setBrowseRevision]);

  // 加载远程数据
  useEffect(() => {
    if (!projectSlug) return;

    let cancelled = false;
    void (async () => {
      setBrowseError(false);
      try {
        const result = await browseDatasetImages(projectSlug, {
          projectSlug,
          q: searchQuery,
          filename: filenameFilter,
          split: splitFilter === FILTER_ALL ? undefined : splitFilter,
          tag: tagFilter === FILTER_ALL ? undefined : tagFilter,
          class: classFilter === FILTER_ALL ? undefined : classFilter,
          sort: sortBy,
          page,
          pageSize,
        });
        if (cancelled) return;
        setFacets(result.facets);
        setRemoteImages(result.images.map(toProjectImage));
        setRemoteTotal(result.pagination.total);
        setRemoteTotalPages(result.pagination.total_pages);
        setProjectServerImageTotal(projectSlug, result.pagination.total);
      } catch {
        if (!cancelled) {
          setBrowseError(true);
          setFacets(null);
          setRemoteImages(null);
          setRemoteTotal(null);
          setRemoteTotalPages(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [projectSlug, searchQuery, filenameFilter, splitFilter, classFilter, tagFilter, sortBy, page, pageSize, browseRevision]);

  // 判断是否使用远程数据
  const hasActiveFilters = splitFilter !== FILTER_ALL || classFilter !== FILTER_ALL || tagFilter !== FILTER_ALL;
  const useRemoteBrowse = Boolean(
    projectSlug &&
    remoteImages !== null &&
    (hasActiveFilters || (remoteTotal ?? 0) > 0 || remoteImages.length > 0),
  );

  // 本地过滤
  const localFilteredImages = useMemo(
    () => filterDatasetImages(images, { searchQuery, filenameFilter, sortBy }),
    [images, searchQuery, filenameFilter, sortBy],
  );

  const filteredImages = useRemoteBrowse ? remoteImages! : localFilteredImages;
  const imageCount = useRemoteBrowse
    ? (remoteTotal ?? facets?.total_images ?? 0)
    : images.length;
  const filteredCount = useRemoteBrowse ? (remoteTotal ?? 0) : localFilteredImages.length;
  const showBrowseLoading = Boolean(projectSlug && remoteImages === null && images.length === 0 && !browseError);

  const totalPages = useRemoteBrowse
    ? Math.max(1, remoteTotalPages ?? 1)
    : Math.max(1, Math.ceil(localFilteredImages.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pageImages = useMemo(
    () => (useRemoteBrowse ? filteredImages : utils.getPageImages(localFilteredImages, localFilteredImages.length)),
    [useRemoteBrowse, filteredImages, localFilteredImages, utils],
  );

  // 加载标注数据
  const pageImageIdsKey = useMemo(
    () => pageImages.map((img) => img.id).join(","),
    [pageImages],
  );

  useEffect(() => {
    if (!showAnnotations || !projectSlug) return;

    const ids = pageImageIdsKey ? pageImageIdsKey.split(",") : [];
    if (ids.length === 0) return;

    let cancelled = false;
    void queryDatasetAnnotations(projectSlug, ids, projectSlug)
      .then((remote) => {
        if (!cancelled) setRemoteAnnotationByImageId(remote);
      })
      .catch(() => {
        if (!cancelled) setRemoteAnnotationByImageId({});
      });

    return () => {
      cancelled = true;
    };
  }, [showAnnotations, projectSlug, pageImageIdsKey, browseRevision, setRemoteAnnotationByImageId]);

  // 合并标注数据
  const annotationByImageId = useMemo(() => {
    if (!showAnnotations) return {};
    const ids = pageImageIdsKey ? pageImageIdsKey.split(",") : [];
    const merged: Record<string, unknown> = { ...remoteAnnotationByImageId };
    for (const id of ids) {
      const local = dataset.annotationsByImageId[id];
      if (!local) continue;
      if (Array.isArray(local)) {
        if (local.length > 0) merged[id] = local;
      } else {
        merged[id] = local;
      }
    }
    return merged;
  }, [showAnnotations, pageImageIdsKey, remoteAnnotationByImageId, dataset.annotationsByImageId]);

  // 筛选选项
  const splitOptions = useMemo(() => {
    const fromFacets =
      facets?.splits.map((item) => ({
        value: item.value ?? "unassigned",
        label: `${SPLIT_LABELS[item.value ?? "unassigned"] ?? item.value} (${item.count})`,
      })) ?? [];
    return [{ value: FILTER_ALL, label: "全部" }, ...fromFacets];
  }, [facets]);

  const classOptions = useMemo(
    () => [
      { value: FILTER_ALL, label: "全部" },
      ...(facets?.classes.map((name) => ({ value: name, label: name })) ?? []),
    ],
    [facets],
  );

  const tagOptions = useMemo(
    () => [
      { value: FILTER_ALL, label: "全部" },
      ...(facets?.tags.map((name) => ({ value: name, label: name })) ?? []),
    ],
    [facets],
  );

  // 批量操作
  const handleMarkEmpty = useCallback(async () => {
    if (selectedIds.size === 0 || !projectSlug) return;
    try {
      const imageIds = Array.from(selectedIds);
      await bulkMarkEmpty(projectSlug, imageIds, true, projectSlug);
      toast.success(`已标记 ${selectedIds.size} 张图片为空图`);
      setSelectedIds(new Set());
    } catch {
      toast.error("标记失败，请重试");
    }
  }, [selectedIds, projectSlug, setSelectedIds]);

  const handleBulkAction = useCallback(
    (action: string) => {
      actions.handleBulkAction(action, handleMarkEmpty);
    },
    [actions, handleMarkEmpty],
  );

  const handleTagConfirm = useCallback(
    async (tags: string[], mode: "add" | "replace" | "remove") => {
      await actions.handleTagConfirm(tags, mode, projectSlug);
    },
    [actions, projectSlug],
  );

  const handleSplitConfirm = useCallback(
    async (split: "train" | "val" | "test" | "unlabeled") => {
      if (selectedIds.size === 0 || !projectSlug) return;
      try {
        const imageIds = Array.from(selectedIds);
        await bulkUpdateSplit(projectSlug, imageIds, split, projectSlug);
        toast.success(`已将 ${selectedIds.size} 张图片划分为 ${split}`);
        setSelectedIds(new Set());
        actions.setSplitDialogOpen(false);
        setBrowseRevision((n: number) => n + 1);
      } catch {
        toast.error("划分失败，请重试");
      }
    },
    [selectedIds, projectSlug, setSelectedIds, actions, setBrowseRevision],
  );

  const handleDeleteConfirm = useCallback(
    async () => {
      await actions.handleDeleteConfirm(projectSlug);
    },
    [actions, projectSlug],
  );

  const handleExport = useCallback(() => {
    actions.handleExport(images);
  }, [actions, images]);

  const handleExportAnnotations = useCallback(
    async (format: DatasetExportFormat = "json") => {
      if (!projectId) {
        toast.error("无法确定项目对应的数据集");
        return;
      }
      try {
        const dataset = await findDatasetByProjectId(projectId);
        if (!dataset) {
          toast.error("未找到与此项目关联的数据集");
          return;
        }
        const data = await exportDatasetAnnotations(dataset.id, format);
        if (format === "xml") {
          if (!(data instanceof Blob)) throw new Error("XML 导出响应格式异常");
          downloadBlobFile(data, `dataset-${dataset.name}-pascal-voc-xml.zip`);
        } else {
          downloadJsonFile(data, `dataset-${dataset.name}-annotations-${format}.json`);
        }
      } catch {
        toast.error("导出标注失败");
      }
    },
    [projectId],
  );

  const handleRetry = useCallback(() => {
    setBrowseError(false);
    setBrowseRevision((n: number) => n + 1);
  }, [setBrowseRevision]);

  // 扩展状态和操作
  const extendedState = {
    ...state,
    splitFilter,
    classFilter,
    tagFilter,
  };

  const extendedActions = {
    ...actions,
    setSplitFilter,
    setClassFilter,
    setTagFilter,
  };

  return (
    <ImageBrowseLayout
      images={images}
      filteredImages={filteredImages}
      pageImages={pageImages}
      totalCount={imageCount}
      filteredCount={filteredCount}
      totalPages={totalPages}
      safePage={safePage}
      annotationByImageId={annotationByImageId}
      state={extendedState}
      actions={extendedActions}
      splitOptions={splitOptions}
      classOptions={classOptions}
      tagOptions={tagOptions}
      bulkActions={utils.bulkActions}
      onExport={handleExport}
      onBulkAction={handleBulkAction}
      onTagConfirm={handleTagConfirm}
      onSplitConfirm={handleSplitConfirm}
      onDeleteConfirm={handleDeleteConfirm}
      loading={showBrowseLoading}
      error={browseError}
      onRetry={handleRetry}
      uploadHref={uploadHref}
      extraFilters={
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-1.5"
              title="导出标注"
            >
              <i className="far fa-file-arrow-down text-xs" aria-hidden />
              导出标注
              <i className="far fa-chevron-down text-[10px]" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={() => void handleExportAnnotations("json")}>
              WAVE JSON
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void handleExportAnnotations("coco")}>
              COCO JSON
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void handleExportAnnotations("xml")}>
              Pascal VOC XML（ZIP）
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      }
    />
  );
}

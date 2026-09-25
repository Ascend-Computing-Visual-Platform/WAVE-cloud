import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { downloadJsonFile } from "@/lib/uiFeedback";
import { bulkDeleteImages, bulkUpdateTags, queryDatasetAnnotations } from "@/api/datasets";
import { getPreference, updatePreference } from "@/api/preferences";
import type { ProjectImage } from "./projectDatasetStore";
import { removeImagesFromProject } from "./projectDatasetStore";
import type { DatasetSortOption, DatasetViewMode } from "../dataset/datasetBrowseUtils";
import { formatPageRange, paginateImages } from "../dataset/datasetBrowseUtils";

export const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;
export const SORT_VALUES: DatasetSortOption[] = ["newest", "oldest", "name"];
export const FILTER_ALL = "all";

export interface ImageBrowseState {
  searchQuery: string;
  filenameFilter: string;
  sortBy: DatasetSortOption;
  showAnnotations: boolean;
  viewMode: DatasetViewMode;
  page: number;
  pageSize: number;
  selectedIds: Set<string>;
  previewImage: ProjectImage | null;
  tagDialogOpen: boolean;
  splitDialogOpen: boolean;
  deleteDialogOpen: boolean;
  browseRevision: number;
  remoteAnnotationByImageId: Record<string, unknown>;
  // 可扩展的筛选器状态
  splitFilter?: string;
  classFilter?: string;
  tagFilter?: string;
}

export interface ImageBrowseActions {
  setSearchQuery: (value: string) => void;
  setFilenameFilter: (value: string) => void;
  setSortBy: (value: DatasetSortOption) => void;
  setShowAnnotations: (value: boolean | ((prev: boolean) => boolean)) => void;
  setViewMode: (value: DatasetViewMode) => void;
  setPage: (value: number | ((prev: number) => number)) => void;
  setPageSize: (value: number) => void;
  setSelectedIds: (value: Set<string> | ((prev: Set<string>) => Set<string>)) => void;
  setPreviewImage: (value: ProjectImage | null) => void;
  setTagDialogOpen: (value: boolean) => void;
  setSplitDialogOpen: (value: boolean) => void;
  setDeleteDialogOpen: (value: boolean) => void;
  setBrowseRevision: (value: number | ((prev: number) => number)) => void;
  setRemoteAnnotationByImageId: (value: Record<string, unknown>) => void;
  toggleSelect: (idOrImg: string | ProjectImage) => void;
  handleExport: (images: ProjectImage[]) => void;
  handleBulkAction: (action: string, markEmpty?: () => Promise<void>) => void;
  handleTagConfirm: (tags: string[], mode: "add" | "replace" | "remove", projectSlugForApi?: string) => Promise<void>;
  handleSplitConfirm: (split: "train" | "val" | "test" | "unlabeled", projectSlugForApi?: string) => Promise<void>;
  handleDeleteConfirm: (projectSlugForApi?: string) => Promise<void>;
  // 可扩展的筛选器设置器
  setSplitFilter?: (value: string) => void;
  setClassFilter?: (value: string) => void;
  setTagFilter?: (value: string) => void;
}

export interface ImageBrowseUtils {
  loadAnnotations: (projectSlugForApi: string, imageIds: string[]) => Promise<Record<string, unknown>>;
  bulkActions: Array<{ icon: string; label: string; action: string }>;
  getPaginationInfo: (totalCount: number) => { totalPages: number; safePage: number };
  getPageImages: (filteredImages: ProjectImage[], totalCount: number) => ProjectImage[];
  formatPageRange: (page: number, pageSize: number, total: number) => string;
}

export interface UseImageBrowseOptions {
  selectionKeyFn?: (img: ProjectImage) => string;
}

export function useImageBrowse(projectSlug?: string, options?: UseImageBrowseOptions) {
  const { t } = useTranslation("projects");
  const selectionKeyFn = useMemo(
    () => options?.selectionKeyFn ?? ((img: ProjectImage) => img.id),
    [options?.selectionKeyFn],
  );
  const getSelectionKey = useCallback(
    (img: ProjectImage) => selectionKeyFn(img),
    [selectionKeyFn],
  );

  // 状态声明
  const [searchQuery, setSearchQuery] = useState("");
  const [filenameFilter, setFilenameFilter] = useState("");
  const [sortBy, setSortBy] = useState<DatasetSortOption>("newest");
  const [showAnnotations, setShowAnnotationsState] = useState(true);
  const [viewMode, setViewMode] = useState<DatasetViewMode>("grid");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(50);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewImage, setPreviewImage] = useState<ProjectImage | null>(null);
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [splitDialogOpen, setSplitDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [browseRevision, setBrowseRevision] = useState(0);
  const [remoteAnnotationByImageId, setRemoteAnnotationByImageId] = useState<Record<string, unknown>>({});

  // 从后端加载用户偏好设置
  useEffect(() => {
    void (async () => {
      try {
        const value = await getPreference("dataset.showAnnotations");
        if (typeof value === "boolean") {
          setShowAnnotationsState(value);
        }
      } catch {
        // 忽略加载失败，使用默认值
      }
    })();
  }, []);

  // 保存showAnnotations设置到后端
  const setShowAnnotations = useCallback((value: boolean | ((prev: boolean) => boolean)) => {
    setShowAnnotationsState((prev) => {
      const next = typeof value === "function" ? value(prev) : value;
      void updatePreference("dataset.showAnnotations", next).catch(() => {
        // 忽略保存失败
      });
      return next;
    });
  }, []);

  // 切换选择状态（接受 composite key 或图片对象）
  const toggleSelect = useCallback(
    (idOrImg: string | ProjectImage) => {
      const id = typeof idOrImg === "string" ? idOrImg : selectionKeyFn(idOrImg);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [selectionKeyFn],
  );

  // 导出功能
  const handleExport = useCallback(
    (images: ProjectImage[]) => {
      const exportData = {
        images: images.map((img) => ({
          id: img.id,
          name: img.name,
          annotated: img.annotated,
        })),
        exported_at: new Date().toISOString(),
        total_count: images.length,
      };
      downloadJsonFile(exportData, `dataset-export-${Date.now()}.json`);
      toast.success(t("datasetPage.export") + " - " + t("common:done", "完成"));
    },
    [t],
  );

  // 批量操作处理
  const handleBulkAction = useCallback(
    (action: string, markEmpty?: () => Promise<void>) => {
      if (selectedIds.size === 0) return;
      switch (action) {
        case "addTags":
          setTagDialogOpen(true);
          break;
        case "reassign":
          toast.info("重新分配标注 - 功能开发中");
          break;
        case "markNull":
          if (markEmpty) void markEmpty();
          break;
        case "changeSplit":
          setSplitDialogOpen(true);
          break;
        case "delete":
          setDeleteDialogOpen(true);
          break;
        default:
          toast.info(`${action} - 功能开发中`);
      }
    },
    [selectedIds],
  );

  // 标签确认
  const handleTagConfirm = useCallback(
    async (tags: string[], mode: "add" | "replace" | "remove", projectSlugForApi?: string) => {
      if (selectedIds.size === 0) return;
      const slug = projectSlugForApi ?? projectSlug;
      if (!slug) return;
      try {
        const imageIds = Array.from(selectedIds);
        await bulkUpdateTags(slug, imageIds, tags, mode, slug);
        toast.success(`已更新 ${selectedIds.size} 张图片的标签`);
        setSelectedIds(new Set());
        setTagDialogOpen(false);
        setBrowseRevision((n) => n + 1);
      } catch {
        toast.error("更新标签失败，请重试");
      }
    },
    [selectedIds, projectSlug],
  );

  // 划分确认
  const handleSplitConfirm = useCallback(
    async (split: "train" | "val" | "test" | "unlabeled", projectSlugForApi?: string) => {
      if (selectedIds.size === 0) return;
      const slug = projectSlugForApi ?? projectSlug;
      if (!slug) return;
      try {
        const imageIds = Array.from(selectedIds);
        await bulkUpdateTags(slug, imageIds, [split], "replace", slug);
        toast.success(`已将 ${selectedIds.size} 张图片划分为 ${split}`);
        setSelectedIds(new Set());
        setSplitDialogOpen(false);
        setBrowseRevision((n) => n + 1);
      } catch {
        toast.error("划分失败，请重试");
      }
    },
    [selectedIds, projectSlug],
  );

  // 删除确认
  const handleDeleteConfirm = useCallback(
    async (projectSlugForApi?: string) => {
      if (selectedIds.size === 0) return;
      const slug = projectSlugForApi ?? projectSlug;
      if (!slug) return;
      const imageIds = Array.from(selectedIds);

      // 先本地删除
      const removed = removeImagesFromProject(slug, imageIds);
      if (removed === 0) {
        toast.error("删除失败，请重试");
        return;
      }

      setSelectedIds(new Set());
      setDeleteDialogOpen(false);
      toast.success(`已删除 ${removed} 张图片`);

      // 再尝试同步后端
      try {
        await bulkDeleteImages(slug, imageIds, slug);
      } catch {
        // 忽略：图片可能仅存于前端内存
      }

      // 数据集浏览页渲染的是后端分页结果（remoteImages），
      // 必须递增 revision 触发重新拉取，否则被删除的图片仍会显示。
      setBrowseRevision((n) => n + 1);
    },
    [selectedIds, projectSlug, setBrowseRevision],
  );

  // 加载标注数据
  const loadAnnotations = useCallback(
    async (projectSlugForApi: string, imageIds: string[]) => {
      if (imageIds.length === 0) return {};
      try {
        return await queryDatasetAnnotations(projectSlugForApi, imageIds, projectSlugForApi);
      } catch {
        return {};
      }
    },
    [],
  );

  // 批量操作定义
  const bulkActions = useMemo(
    () => [
      { icon: "fa-tag", label: t("datasetPage.bulkAddTags"), action: "addTags" },
      { icon: "fa-right-left", label: t("datasetPage.bulkReassign"), action: "reassign" },
      { icon: "fa-ban", label: t("datasetPage.bulkMarkNull"), action: "markNull" },
      { icon: "fa-columns", label: t("datasetPage.bulkChangeSplit"), action: "changeSplit" },
      { icon: "fa-trash", label: t("datasetPage.bulkDelete"), action: "delete" },
    ],
    [t],
  );

  // 分页工具函数
  const getPaginationInfo = useCallback(
    (totalCount: number) => {
      const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
      const safePage = Math.min(page, totalPages);
      return { totalPages, safePage };
    },
    [page, pageSize],
  );

  const getPageImages = useCallback(
    (filteredImages: ProjectImage[], totalCount: number) => {
      const { safePage } = getPaginationInfo(totalCount);
      return paginateImages(filteredImages, safePage, pageSize);
    },
    [getPaginationInfo, pageSize],
  );

  // 返回嵌套结构
  const state: ImageBrowseState = useMemo(() => ({
    searchQuery,
    filenameFilter,
    sortBy,
    showAnnotations,
    viewMode,
    page,
    pageSize,
    selectedIds,
    previewImage,
    tagDialogOpen,
    splitDialogOpen,
    deleteDialogOpen,
    browseRevision,
    remoteAnnotationByImageId,
  }), [searchQuery, filenameFilter, sortBy, showAnnotations, viewMode, page, pageSize, selectedIds, previewImage, tagDialogOpen, splitDialogOpen, deleteDialogOpen, browseRevision, remoteAnnotationByImageId]);

  const actions: ImageBrowseActions = useMemo(() => ({
    setSearchQuery,
    setFilenameFilter,
    setSortBy,
    setShowAnnotations,
    setViewMode,
    setPage,
    setPageSize,
    setSelectedIds,
    setPreviewImage,
    setTagDialogOpen,
    setSplitDialogOpen,
    setDeleteDialogOpen,
    setBrowseRevision,
    setRemoteAnnotationByImageId,
    toggleSelect,
    handleExport,
    handleBulkAction,
    handleTagConfirm,
    handleSplitConfirm,
    handleDeleteConfirm,
  }), [setSearchQuery, setFilenameFilter, setSortBy, setShowAnnotations, setViewMode, setPage, setPageSize, setSelectedIds, setPreviewImage, setTagDialogOpen, setSplitDialogOpen, setDeleteDialogOpen, setBrowseRevision, setRemoteAnnotationByImageId, toggleSelect, handleExport, handleBulkAction, handleTagConfirm, handleSplitConfirm, handleDeleteConfirm]);

  const utils: ImageBrowseUtils = useMemo(() => ({
    loadAnnotations,
    bulkActions,
    getPaginationInfo,
    getPageImages,
    formatPageRange,
  }), [loadAnnotations, bulkActions, getPaginationInfo, getPageImages]);

  return { state, actions, utils, getSelectionKey };
}

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, InputAffix, InputSlot } from "@/components/ui/input";
import { M3Button } from "@/components/ui/m3-button";
import { M3PlaceholderSelect } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import { m3ToolbarInputClassName } from "@/lib/m3Classes";
import { cn } from "@/lib/utils";
import { downloadJsonFile } from "@/lib/uiFeedback";
import type { ProjectSummary } from "@/types/workspace";
import { pe } from "../shared/projectM3Classes";
import { DatasetImageCard } from "../dataset/DatasetImageCard";
import { BatchImagePreviewLightbox } from "../annotate/BatchImagePreviewLightbox";
import { formatProjectDisplayLabel } from "../shared/projectI18nUtils";
import type { ProjectImage } from "../shared/projectDatasetStore";
import { getProjectDataset, subscribeProjectDataset } from "../shared/projectDatasetStore";

type WorkspaceImage = ProjectImage & { projectSlug: string; projectName: string };

function buildWorkspaceImages(projects: ProjectSummary[]): WorkspaceImage[] {
  const out: WorkspaceImage[] = [];
  for (const p of projects) {
    const dataset = getProjectDataset(p.slug);
    for (const img of dataset.images) {
      out.push({
        ...img,
        projectSlug: p.slug,
        projectName: formatProjectDisplayLabel(p.name),
      });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "en"));
}

function useWorkspaceImages(projects: ProjectSummary[]): WorkspaceImage[] {
  const slugKey = projects.map((p) => p.slug).join("\0");
  const storeTick = useSyncExternalStore(
    subscribeProjectDataset,
    () => {
      let n = 0;
      for (const p of projects) n += getProjectDataset(p.slug).images.length;
      return `${slugKey}:${n}`;
    },
    () => `${slugKey}:0`,
  );
  return useMemo(() => buildWorkspaceImages(projects), [projects, storeTick]); // storeTick 订阅内存数据集变更
}

export function AssetLibraryTab({ projects }: { projects: ProjectSummary[] }) {
  const { t } = useTranslation("projects");
  const images = useWorkspaceImages(projects);
  const [searchQuery, setSearchQuery] = useState("");
  const [filenameFilter, setFilenameFilter] = useState("");
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewImage, setPreviewImage] = useState<WorkspaceImage | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "grid">("grid");

  const handleExport = useCallback(() => {
    const exportData = {
      images: images.map((img) => ({
        id: img.id,
        name: img.name,
        project: img.projectName,
        annotated: img.annotated,
      })),
      exported_at: new Date().toISOString(),
      total_count: images.length,
    };
    downloadJsonFile(exportData, `asset-library-export-${Date.now()}.json`);
    toast.success(t("assetLibrary.export") + " - 完成");
  }, [images, t]);

  const handleBulkAction = useCallback(
    (action: string) => {
      if (selectedIds.size === 0) return;
      switch (action) {
        case "delete":
          toast.success(`已移除 ${selectedIds.size} 张图片的选择`);
          setSelectedIds(new Set());
          break;
        default:
          toast.info(`${action} - 功能开发中`);
      }
    },
    [selectedIds],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const fn = filenameFilter.trim().toLowerCase();
    return images.filter((img) => {
      if (q && !img.name.toLowerCase().includes(q) && !img.projectName.toLowerCase().includes(q)) {
        return false;
      }
      if (fn && !img.name.toLowerCase().includes(fn)) return false;
      return true;
    });
  }, [images, searchQuery, filenameFilter]);

  function imageKey(img: WorkspaceImage) {
    return `${img.projectSlug}:${img.id}`;
  }

  function toggleSelect(img: WorkspaceImage) {
    const key = imageKey(img);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <div className="m3-asset-library">
      <div className="m3-asset-library-toolbar px-4 py-3 md:px-6">
        <div className="flex flex-col gap-3">
          <div className="flex items-center">
            <div className="flex h-9 w-full items-stretch gap-2">
              <div className="relative h-full min-w-0 flex-1">
                <InputSlot className="h-full">
                  <Input
                    type="search"
                    size="sm"
                    className="h-full pr-24"
                    placeholder={t("assetLibrary.searchPlaceholder")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label={t("assetLibrary.searchPlaceholder")}
                  />
                  <InputAffix side="end" className="flex h-full items-center">
                    {searchQuery ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="size-8"
                        aria-label={t("assetLibrary.clearSearch")}
                        onClick={() => setSearchQuery("")}
                      >
                        <i className="far fa-times" aria-hidden />
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-full rounded-l-none shadow-none"
                    >
                      <i className="far fa-search" aria-hidden />
                      {t("assetLibrary.search")}
                    </Button>
                  </InputAffix>
                </InputSlot>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="toolbar"
                className="shrink-0"
                onClick={handleExport}
                disabled={images.length === 0}
              >
                <i className="far fa-download" aria-hidden />
                {t("assetLibrary.export")}
              </Button>
            </div>
          </div>

          <div className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div className="flex flex-row flex-wrap items-center gap-1.5">
              <Input
                className={cn(m3ToolbarInputClassName, "w-44")}
                placeholder={t("assetLibrary.filterFilename")}
                value={filenameFilter}
                onChange={(e) => setFilenameFilter(e.target.value)}
              />
              {[
                { id: "split", label: t("assetLibrary.filterSplit") },
                { id: "projects", label: t("assetLibrary.filterProjects") },
              ].map(({ id, label }) => (
                <M3PlaceholderSelect
                  key={id}
                  value={id}
                  label={label}
                  aria-label={label}
                  onOpenChange={(open) => {
                    if (open) toast.info(`${label} - 筛选功能开发中`);
                  }}
                />
              ))}
              <M3Button
                variant="outlined"
                onClick={() => toast.info(`${t("assetLibrary.searchByImage")} - 功能开发中`)}
              >
                <i className="far fa-image text-xs text-muted-foreground" aria-hidden />
                {t("assetLibrary.searchByImage")}
              </M3Button>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="mr-2 flex flex-row-reverse items-center gap-2">
                <Switch
                  id="asset-show-annotations"
                  checked={showAnnotations}
                  onCheckedChange={setShowAnnotations}
                  size="sm"
                />
                <label htmlFor="asset-show-annotations" className={pe.m3SwitchLabel}>
                  {t("assetLibrary.showAnnotations")}
                </label>
              </div>
              <SegmentedControl
                size="icon"
                value={viewMode}
                onChange={(mode) => setViewMode(mode)}
                items={[
                  {
                    value: "list",
                    ariaLabel: t("assetLibrary.listView"),
                    icon: <i className="far fa-list-ul text-xs" aria-hidden />,
                  },
                  {
                    value: "grid",
                    ariaLabel: t("assetLibrary.gridView"),
                    icon: <i className="far fa-th text-xs" aria-hidden />,
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </div>

      <div id="assetLibraryGrid" className="m3-asset-library-scroll px-4 py-4 md:px-6">
        {filtered.length === 0 ? (
          <p className={cn(pe.body, "py-16 text-center")}>{t("assetLibrary.empty")}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 content-start sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6">
            {filtered.map((img) => (
              <DatasetImageCard
                key={imageKey(img)}
                image={img}
                selected={selectedIds.has(imageKey(img))}
                showAnnotations={showAnnotations}
                onToggleSelect={() => toggleSelect(img)}
                onPreview={() => setPreviewImage(img)}
              />
            ))}
          </ul>
        )}
      </div>

      {filtered.length > 0 ? (
        <div className="m3-asset-library-bar sticky bottom-4 z-50 mx-4 mb-4 flex w-max max-w-[calc(100%-2rem)] flex-col gap-2 px-3 py-2 md:mx-6">
          <div className="flex flex-row flex-wrap items-center gap-3">
            <span className="text-sm text-muted-foreground">
              {t("assetLibrary.selectedCount", { count: selectedIds.size })}
            </span>
            <div className="flex flex-row flex-wrap items-center gap-2">
              {[
                { icon: "fa-tag", label: t("assetLibrary.bulkAddTags"), action: "addTags" },
                { icon: "fa-folder-plus", label: t("assetLibrary.bulkNewProject"), action: "newProject" },
                { icon: "fa-arrow-right", label: t("assetLibrary.bulkAddToProject"), action: "addToProject" },
                { icon: "fa-trash-alt", label: t("assetLibrary.bulkDelete"), action: "delete" },
              ].map(({ icon, label, action }) => (
                <Button
                  key={label}
                  type="button"
                  variant="secondary"
                  size="xs"
                  className="gap-1.5 shadow-none"
                  disabled={selectedIds.size === 0}
                  onClick={() => handleBulkAction(action)}
                >
                  <i className={cn("far", icon)} aria-hidden />
                  {label}
                </Button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {previewImage ? (
        <BatchImagePreviewLightbox image={previewImage} onClose={() => setPreviewImage(null)} />
      ) : null}
    </div>
  );
}

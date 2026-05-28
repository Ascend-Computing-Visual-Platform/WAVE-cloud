import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ShellListMenuItem } from "@/components/shell/ShellListMenuItem";
import { ShellMenuDivider, ShellMenuPanel } from "@/components/shell/ShellMenuPanel";
import { rowMenuPanelClass } from "@/components/shell/rowMenuPanelClass";
import { cn } from "@/lib/utils";
import { notifyComingSoon } from "@/lib/uiFeedback";
import { BatchImagePreviewLightbox } from "./BatchImagePreviewLightbox";
import {
  formatRoboflowBatchTitle,
  getLabelerName,
  sortBatches,
  type SortOption,
} from "./annotateBoardShared";
import { AnnotationJobDetailView } from "./AnnotationJobDetailView";
import {
  assignBatchToAnnotating,
  getBatchImages,
  getBatchStatus,
  getProjectBatch,
  removeImageFromBatch,
  type ProjectBatch,
} from "../shared/projectDatasetStore";
import { useProjectDataset } from "../shared/useProjectDataset";
import {
  AnnotationJobProgressBar,
  ColumnHelpButton,
  LockChip,
  M3SortSelect,
} from "./annotateBoardShared";
import { pe } from "../shared/projectM3Classes";
import "./project-annotate-board.css";

type AnnotateView = "board" | "batch";

function AnnotateBoardHeader({
  sortBy,
  onSortChange,
}: {
  sortBy: SortOption;
  onSortChange: (value: SortOption) => void;
}) {
  return (
    <header
      className={cn(
        "shrink-0 border-b px-4 py-4 md:px-6",
        pe.outline,
        "bg-card",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container-high)] text-primary">
            <i className="far fa-object-group" aria-hidden />
          </div>
          <h1 className={pe.titleMd}>Annotate</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled
            className="h-9 gap-2 rounded-[var(--radius-full)] px-4 opacity-70 shadow-none"
          >
            <i className="far fa-clipboard-check text-sm" aria-hidden />
            <span className="whitespace-nowrap">Enable Review Mode</span>
            <LockChip />
          </Button>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Sort By:</span>
        <M3SortSelect value={sortBy} onChange={onSortChange} />
      </div>
    </header>
  );
}

function AnnotationJobCard({
  batch,
  projectSlug,
  onStartAnnotating,
  onViewBatch,
}: {
  batch: ProjectBatch;
  projectSlug: string;
  onStartAnnotating: () => void;
  onViewBatch: () => void;
}) {
  const title = formatRoboflowBatchTitle(batch.createdAt);
  const labeler = batch.labeler ?? getLabelerName();

  return (
    <div
      className={cn(
        pe.card,
        "cursor-pointer transition-colors hover:border-primary/30 hover:bg-[var(--state-hover)]",
      )}
      aria-label={title}
      onClick={onViewBatch}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onViewBatch();
      }}
      role="button"
      tabIndex={0}
    >
      <div className="flex flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <span className="block min-w-0 truncate text-sm font-normal leading-normal text-foreground">
            {title}
          </span>
          <div className="flex flex-row gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="rounded-full shadow-none"
                  aria-label="Open menu"
                  onClick={(e) => e.stopPropagation()}
                >
                  <i className="fa-fw far fa-ellipsis-v text-muted-foreground" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <ShellMenuPanel
                anchor="bottom end"
                variant="compact"
                className={cn(rowMenuPanelClass, "!min-w-[10rem] !gap-0")}
              >
                <ShellListMenuItem
                  icon="fa-images"
                  label="View batch"
                  onClick={onViewBatch}
                />
                <ShellListMenuItem
                  icon="fa-pen-to-square"
                  label="Rename batch"
                  onClick={() => notifyComingSoon("Rename batch")}
                />
                <ShellMenuDivider />
                <ShellListMenuItem
                  icon="fa-trash-alt"
                  label="Delete batch"
                  danger
                  onClick={() => notifyComingSoon("Delete batch")}
                />
              </ShellMenuPanel>
            </DropdownMenu>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex flex-row items-center gap-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Labeler:</span>
            <span>{labeler}</span>
          </div>
        </div>

        <AnnotationJobProgressBar projectSlug={projectSlug} batchId={batch.id} showInfo />
      </div>

      <div className="flex shrink-0 justify-end px-2 pb-2">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="gap-1 rounded-[var(--radius-full)] text-primary shadow-none hover:bg-primary/10"
          onClick={(e) => {
            e.stopPropagation();
            onStartAnnotating();
          }}
        >
          <span className="text-xs">Start Annotating</span>
          <i className="far fa-arrow-right text-[10px]" aria-hidden />
        </Button>
      </div>
    </div>
  );
}

function UnassignedBatchCard({
  batch,
  onOpen,
}: {
  batch: ProjectBatch;
  onOpen: () => void;
}) {
  const imageCount = batch.imageIds.length;
  const title = formatRoboflowBatchTitle(batch.createdAt);

  return (
    <div
      className={cn(
        pe.card,
        "cursor-pointer transition-colors hover:border-primary/30 hover:bg-[var(--state-hover)]",
      )}
      role="button"
      tabIndex={0}
      aria-label={title}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onOpen();
      }}
    >
      <div className="flex flex-col gap-1 p-3">
        <span className="truncate text-sm font-normal leading-snug text-foreground">{title}</span>
        <p className="text-xs font-medium text-muted-foreground">
          {imageCount} {imageCount === 1 ? "Image" : "Images"}
        </p>
      </div>
    </div>
  );
}

function LabelOption({
  icon,
  title,
  description,
  selected,
  onClick,
  trailing,
  badge,
}: {
  icon: string;
  title: string;
  description: string;
  selected?: boolean;
  onClick: () => void;
  trailing?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group flex w-full cursor-pointer items-start gap-3 rounded-[var(--radius-lg)] border p-3 text-left transition-colors",
        selected
          ? "border-primary bg-primary/8"
          : "border-[var(--outline-variant)] hover:border-[var(--outline-variant)] hover:bg-[var(--state-hover)]",
      )}
    >
      <div
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full md:size-11",
          selected
            ? "bg-primary/15 text-primary"
            : "bg-[var(--surface-container-high)] text-muted-foreground group-hover:bg-[var(--surface-container-highest)]",
        )}
      >
        <i className={cn("far", icon)} aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2 text-sm">
          <h3 className={cn("text-base font-medium", selected ? "text-primary" : "text-foreground")}>
            {title}
          </h3>
          {trailing}
        </div>
        <p className={cn("text-sm", selected ? "text-primary/80" : "text-muted-foreground")}>
          {description}
        </p>
        {badge ? <div className="pt-1">{badge}</div> : null}
      </div>
    </button>
  );
}

function BatchDetailView({
  projectSlug,
  batchId,
  onBack,
  onLabelMyself,
  onUploadMore,
}: {
  projectSlug: string;
  batchId: string;
  onBack: () => void;
  onLabelMyself: (batchId: string) => void;
  onUploadMore: () => void;
}) {
  useProjectDataset(projectSlug);
  const batch = getProjectBatch(projectSlug, batchId);
  const images = getBatchImages(projectSlug, batchId);
  const [labelMode, setLabelMode] = useState<"auto" | "self" | "team" | "outsource">("auto");
  const [previewImageId, setPreviewImageId] = useState<string | null>(null);

  const previewImage = previewImageId ? images.find((img) => img.id === previewImageId) : null;

  function handleDeleteImage(imageId: string) {
    if (removeImageFromBatch(projectSlug, batchId, imageId)) {
      toast.success("Image removed");
      setPreviewImageId((current) => (current === imageId ? null : current));
    }
  }

  if (!batch) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Batch not found
      </div>
    );
  }

  const uploadedLabel = formatRoboflowBatchTitle(batch.createdAt);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden bg-background p-4 md:p-6 lg:p-8">
      <div className="flex shrink-0 flex-col gap-2 pb-2">
        <div className="flex items-center justify-between gap-4">
          <div className="relative z-10 flex min-w-0 flex-1 items-center gap-3 truncate">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="shrink-0 rounded-[var(--radius-sm)] shadow-none"
              onClick={onBack}
              aria-label="Back"
            >
              <i className="far fa-arrow-left text-base leading-8" aria-hidden />
            </Button>
            <div className="min-w-0 flex-1 truncate bg-card">
              <p className="truncate font-mono text-xs text-muted-foreground" title="Annotate > Batch">
                Annotate &gt; Batch
              </p>
              <h2 className="truncate text-xl font-medium text-foreground" title={uploadedLabel}>
                {uploadedLabel}
              </h2>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-2 rounded-[var(--radius-sm)] shadow-none lg:px-4"
              onClick={onUploadMore}
            >
              <i className="far fa-cloud-arrow-up" aria-hidden />
              <span className="hidden lg:inline">Upload more</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-2 rounded-[var(--radius-sm)] shadow-none lg:px-4"
              onClick={() => notifyComingSoon("Rename batch")}
            >
              <i className="far fa-pen-to-square" aria-hidden />
              <span className="hidden lg:inline">Rename</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden md:flex-row md:gap-8">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="grid max-w-full grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-4 pt-2">
            {images.map((img) => (
              <div
                key={img.id}
                className="group relative flex min-w-0 flex-1 flex-col items-center gap-3 text-center"
              >
                <div className="relative flex h-24 w-36 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--surface-container-high)]">
                  <button
                    type="button"
                    className="flex size-full items-center justify-center rounded-[var(--radius-sm)] focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:ring-offset-2"
                    aria-label="Preview image"
                    onClick={() => setPreviewImageId(img.id)}
                  >
                    <div
                      className="h-24 w-36 cursor-pointer rounded-[var(--radius-sm)] bg-cover bg-center"
                      style={{ backgroundImage: `url("${img.previewUrl}")` }}
                    />
                  </button>
                  <div className="absolute right-0 top-0 z-10 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      className="flex size-6 items-center justify-center rounded-full bg-red-500 shadow-lg transition-all duration-200 hover:scale-110 hover:bg-red-600"
                      title="Delete image"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteImage(img.id);
                      }}
                    >
                      <i className="fas fa-trash text-xs text-white" aria-hidden />
                    </button>
                  </div>
                </div>
                <span className="w-36 max-w-full truncate font-mono text-[11px] font-normal text-muted-foreground">
                  {img.name}
                </span>
              </div>
            ))}
          </div>
        </div>

        <aside className="flex w-full shrink-0 flex-col gap-3 md:w-[min(100%,340px)]">
          <h3 className="text-lg font-medium text-foreground">How would you like to label images?</h3>
          <div className="flex flex-col gap-2">
            <LabelOption
              icon="fa-bolt"
              title="Auto-label the entire batch"
              description="Use a custom model or zero-shot model to auto-label the entire batch."
              selected={labelMode === "auto"}
              onClick={() => {
                setLabelMode("auto");
                notifyComingSoon("Auto-label");
              }}
              trailing={
                <span className="inline-flex size-6 items-center justify-center rounded-[var(--radius-xs)] bg-[var(--surface-container-high)] text-muted-foreground">
                  <i className="far fa-coins text-xs" aria-hidden />
                </span>
              }
              badge={
                <span className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-primary/20 bg-card px-2 py-0.5 text-xs font-medium text-primary shadow-sm">
                  <i className="far fa-sparkles" aria-hidden />
                  <span>Try SAM3</span>
                </span>
              }
            />
            <LabelOption
              icon="fa-user"
              title="Label them myself"
              description="Manually label images using AI-assisted labeling tools."
              selected={labelMode === "self"}
              onClick={() => {
                setLabelMode("self");
                onLabelMyself(batchId);
              }}
            />
            <LabelOption
              icon="fa-users"
              title="Label with my team"
              description="Assign labeling work to members of your team."
              selected={labelMode === "team"}
              onClick={() => {
                setLabelMode("team");
                notifyComingSoon("Team labeling");
              }}
              trailing={<i className="far fa-chevron-right text-muted-foreground" aria-hidden />}
            />
            <LabelOption
              icon="fa-people-arrows"
              title="Outsource labeling"
              description="Work with Roboflow-vetted professional labelers."
              selected={labelMode === "outsource"}
              onClick={() => {
                setLabelMode("outsource");
                notifyComingSoon("Outsource labeling");
              }}
              trailing={
                <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/80 dark:text-amber-400">
                  <i className="fas fa-lock text-[9px]" aria-hidden />
                  Upgrade
                </span>
              }
            />
          </div>
        </aside>
      </div>

      {previewImage ? (
        <BatchImagePreviewLightbox
          image={previewImage}
          onClose={() => setPreviewImageId(null)}
          onDelete={() => handleDeleteImage(previewImage.id)}
        />
      ) : null}
    </div>
  );
}

function AnnotateBoard({
  projectSlug,
  onOpenUnassignedBatch,
  onOpenJobDetail,
  onStartAnnotating,
  onUploadMore,
}: {
  projectSlug: string;
  onOpenUnassignedBatch: (batchId: string) => void;
  onOpenJobDetail: (batchId: string) => void;
  onStartAnnotating: (batchId: string) => void;
  onUploadMore: () => void;
}) {
  const dataset = useProjectDataset(projectSlug);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const unassignedBatches = sortBatches(
    dataset.batches.filter((b) => getBatchStatus(b) === "unassigned"),
    sortBy,
  );
  const annotatingBatches = sortBatches(
    dataset.batches.filter((b) => getBatchStatus(b) === "annotating"),
    sortBy,
  );
  const unassignedLabel = unassignedBatches.length === 1 ? "Batch" : "Batches";
  const jobLabel = annotatingBatches.length === 1 ? "Job" : "Jobs";

  return (
    <div className="m3-annotate-board flex h-full max-h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <AnnotateBoardHeader sortBy={sortBy} onSortChange={setSortBy} />

      <div className="m3-annotate-columns flex-1">
        <section className="m3-annotate-column relative whitespace-normal">
          <div className="flex flex-col items-center justify-center gap-1 pt-1">
            <h2 className={pe.titleSm}>Unassigned</h2>
            <span className={cn(pe.sidebarBadge, "font-mono text-xs")}>
              {unassignedBatches.length} {unassignedLabel}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="justify-start gap-2 rounded-[var(--radius-full)] text-primary shadow-none hover:bg-primary/10"
              onClick={onUploadMore}
            >
              <i className="far fa-arrow-square-up text-xs" aria-hidden />
              Upload More Images
            </Button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto whitespace-normal">
            {unassignedBatches.map((batch) => (
              <UnassignedBatchCard
                key={batch.id}
                batch={batch}
                onOpen={() => onOpenUnassignedBatch(batch.id)}
              />
            ))}
          </div>
          <ColumnHelpButton label="Unassigned" />
        </section>

        <section className="m3-annotate-column relative">
          <div className="flex flex-col items-center justify-center gap-0 py-1">
            <h2 className={pe.titleSm}>Annotating</h2>
            <span className={cn(pe.sidebarBadge, "font-mono text-xs")}>
              {annotatingBatches.length} {jobLabel}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex flex-col gap-3">
              {annotatingBatches.map((batch) => (
                <AnnotationJobCard
                  key={batch.id}
                  batch={batch}
                  projectSlug={projectSlug}
                  onStartAnnotating={() => onStartAnnotating(batch.id)}
                  onViewBatch={() => onOpenJobDetail(batch.id)}
                />
              ))}
            </div>
          </div>
          <ColumnHelpButton label="Annotating" />
        </section>

        <section className="m3-annotate-column relative">
          <div className="flex flex-col items-center justify-center gap-0 py-1">
            <h2 className={pe.titleSm}>Dataset</h2>
            <span className={cn(pe.sidebarBadge, "font-mono text-xs")}>0 Jobs</span>
          </div>
          <p className={cn(pe.body, "p-4 text-center")}>
            Approve annotated images to add them to your dataset
          </p>
          <div className="min-h-0 flex-1 overflow-y-auto" />
          <ColumnHelpButton label="Dataset" />
        </section>
      </div>
    </div>
  );
}

export function ProjectAnnotateBoard({
  projectSlug,
  workspaceSlug,
  onLabelMyself,
}: {
  projectSlug: string;
  workspaceSlug?: string;
  onLabelMyself: (batchId: string) => void;
}) {
  const navigate = useNavigate();
  const [view, setView] = useState<AnnotateView>("board");
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [jobDetailBatchId, setJobDetailBatchId] = useState<string | null>(null);

  const ws = workspaceSlug ? `?workspace=${encodeURIComponent(workspaceSlug)}` : "";

  function goUpload() {
    void navigate(`/projects/${projectSlug}/upload${ws}`);
  }

  function handleLabelMyself(batchId: string) {
    assignBatchToAnnotating(projectSlug, batchId);
    onLabelMyself(batchId);
  }

  if (view === "batch" && activeBatchId) {
    return (
      <BatchDetailView
        projectSlug={projectSlug}
        batchId={activeBatchId}
        onBack={() => {
          setView("board");
          setActiveBatchId(null);
        }}
        onLabelMyself={(batchId) => {
          handleLabelMyself(batchId);
          setView("board");
          setActiveBatchId(null);
        }}
        onUploadMore={goUpload}
      />
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {jobDetailBatchId ? (
        <AnnotationJobDetailView
          projectSlug={projectSlug}
          batchId={jobDetailBatchId}
          onClose={() => setJobDetailBatchId(null)}
          onStartAnnotating={() => {
            handleLabelMyself(jobDetailBatchId);
            setJobDetailBatchId(null);
          }}
        />
      ) : (
        <AnnotateBoard
          projectSlug={projectSlug}
          onOpenUnassignedBatch={(batchId) => {
            setActiveBatchId(batchId);
            setView("batch");
          }}
          onOpenJobDetail={setJobDetailBatchId}
          onStartAnnotating={handleLabelMyself}
          onUploadMore={goUpload}
        />
      )}
    </div>
  );
}

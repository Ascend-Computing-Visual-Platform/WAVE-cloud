import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ScrollAreaFill } from "@/components/ui/scroll-area";
import { emptyStateClass } from "@/lib/m3Classes";
import { AnnotateBoardHeader } from "./AnnotateBoardHeader";
import { AnnotationJobCard } from "./AnnotationJobCard";
import { DatasetJobCard } from "./DatasetJobCard";
import { UnassignedBatchCard } from "./UnassignedBatchCard";
import { ColumnHelpButton } from "./AnnotateBoardUi";
import { sortBatches, sortDatasetJobs, type SortOption } from "./annotateBoardUtils";
import {
  getBatchStatus,
  getDatasetJobs,
  syncAnnotatingBatchCompletion,
} from "../shared/projectDatasetStore";
import { useProjectDataset } from "../shared/useProjectDataset";

export function AnnotateBoard({
  projectSlug,
  onOpenUnassignedBatch,
  onOpenReviewBatch,
  onOpenJobDetail,
  onStartAnnotating,
  onUploadMore,
  onSeeAllDataset,
  onTrainModel,
}: {
  projectSlug: string;
  onOpenUnassignedBatch: (batchId: string) => void;
  onOpenReviewBatch: (batchId: string) => void;
  onOpenJobDetail: (batchId: string) => void;
  onStartAnnotating: (batchId: string) => void;
  onUploadMore: () => void;
  onSeeAllDataset: () => void;
  onTrainModel?: () => void;
}) {
  const { t } = useTranslation("projects");
  const dataset = useProjectDataset(projectSlug);
  const [sortBy, setSortBy] = useState<SortOption>("newest");

  useEffect(() => {
    syncAnnotatingBatchCompletion(projectSlug);
  }, [projectSlug, dataset.batches, dataset.images]);

  const unassignedBatches = sortBatches(
    dataset.batches.filter((b) => getBatchStatus(b, projectSlug) === "unassigned"),
    sortBy,
  );
  const annotatingBatches = sortBatches(
    dataset.batches.filter((b) => getBatchStatus(b, projectSlug) === "annotating"),
    sortBy,
  );
  const reviewBatches = sortBatches(
    dataset.batches.filter((b) => getBatchStatus(b, projectSlug) === "review"),
    sortBy,
  );
  const datasetJobs = sortDatasetJobs(getDatasetJobs(projectSlug));
  const datasetImageCount = dataset.serverImageTotal ?? dataset.images.length;

  return (
    <div className="m3-annotate-board flex h-full max-h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <AnnotateBoardHeader
        sortBy={sortBy}
        onSortChange={setSortBy}
        onTrainModel={onTrainModel}
      />

      <div className="m3-annotate-columns flex-1">
        <section className="m3-annotate-column whitespace-normal">
          <div className="flex w-full min-w-0 items-start justify-between gap-2 pt-1">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
              <div className="flex flex-row items-baseline gap-1">
                <h2 className="text-base font-semibold text-foreground">{t("annotateBoard.columnUnassigned")}</h2>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                {t("annotateBoard.batch", { count: unassignedBatches.length })}
              </span>
            </div>
            <ColumnHelpButton label={t("annotateBoard.columnUnassigned")} />
          </div>
          <div className="m3-annotate-column-actions">
            <Button
              type="button"
              variant="tonal"
              size="sm"
              className="m3-annotate-column-action"
              onClick={onUploadMore}
            >
              <i className="far fa-cloud-arrow-up text-xs" aria-hidden />
              <span>{t("annotateBoard.uploadMoreImages")}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="m3-annotate-column-action"
              disabled={unassignedBatches.length === 0}
              onClick={() => {
                const first = unassignedBatches[0];
                if (first) onOpenUnassignedBatch(first.id);
              }}
            >
              <i className="far fa-search text-xs" aria-hidden />
              <span>{t("annotateBoard.viewUnassignedImages")}</span>
            </Button>
          </div>
          <ScrollAreaFill className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 whitespace-normal">
            {unassignedBatches.map((batch) => (
              <UnassignedBatchCard
                key={batch.id}
                batch={batch}
                projectSlug={projectSlug}
                onOpen={() => onOpenUnassignedBatch(batch.id)}
              />
            ))}
          </ScrollAreaFill>
        </section>

        <section className="m3-annotate-column">
          <div className="flex w-full min-w-0 items-start justify-between gap-2 py-1">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
              <h2 className="text-base font-semibold text-foreground">{t("annotateBoard.columnAnnotating")}</h2>
              <span className="font-mono text-xs text-muted-foreground">
                {t("annotateBoard.job", { count: annotatingBatches.length })}
              </span>
            </div>
            <ColumnHelpButton label={t("annotateBoard.columnAnnotating")} />
          </div>
          <ScrollAreaFill className="min-h-0 min-w-0 flex-1">
            <div className="flex min-w-0 w-full max-w-full flex-col gap-3">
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
          </ScrollAreaFill>
        </section>

        <section className="m3-annotate-column">
          <div className="flex w-full min-w-0 items-start justify-between gap-2 py-1">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
              <h2 className="text-base font-semibold text-foreground">{t("annotateBoard.columnReview")}</h2>
              <span className="font-mono text-xs text-muted-foreground">
                {t("annotateBoard.job", { count: reviewBatches.length })}
              </span>
            </div>
            <ColumnHelpButton label={t("annotateBoard.columnReview")} />
          </div>
          <ScrollAreaFill className="min-h-0 min-w-0 flex-1">
            <div className="flex min-w-0 w-full max-w-full flex-col gap-3">
              {reviewBatches.map((batch) => (
                <AnnotationJobCard
                  key={batch.id}
                  batch={batch}
                  projectSlug={projectSlug}
                  reviewMode
                  onStartAnnotating={() => onStartAnnotating(batch.id)}
                  onViewBatch={() => onOpenReviewBatch(batch.id)}
                />
              ))}
            </div>
          </ScrollAreaFill>
        </section>

        <section className="m3-annotate-column">
          <div className="flex w-full min-w-0 items-start justify-between gap-2 py-1">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
              <div className="flex flex-row items-baseline gap-1">
                <h2 className="text-base font-semibold text-foreground">{t("annotateBoard.columnDataset")}</h2>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                {t("annotateBoard.job", { count: datasetJobs.length })}
              </span>
            </div>
            <ColumnHelpButton label={t("annotateBoard.columnDataset")} />
          </div>
          {datasetImageCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-w-0 w-full justify-start gap-2 text-primary hover:bg-primary/10"
              onClick={onSeeAllDataset}
            >
              <i className="far fa-images text-xs" aria-hidden />
              {t("annotateBoard.seeAllImages", { count: datasetImageCount })}
            </Button>
          ) : null}
          {datasetJobs.length === 0 ? (
            <div className={emptyStateClass}>
              <p className="text-sm text-muted-foreground">
                {t("annotateBoard.datasetEmptyHint")}
              </p>
            </div>
          ) : (
            <ScrollAreaFill className="min-h-0 min-w-0 flex-1">
              <div className="flex min-w-0 w-full max-w-full flex-col gap-4">
                {datasetJobs.map((job) => (
                  <DatasetJobCard
                    key={job.id}
                    job={job}
                    projectSlug={projectSlug}
                    onOpen={onSeeAllDataset}
                    onViewJobDetail={() => onOpenJobDetail(job.batchId)}
                  />
                ))}
              </div>
            </ScrollAreaFill>
          )}
        </section>
      </div>
    </div>
  );
}

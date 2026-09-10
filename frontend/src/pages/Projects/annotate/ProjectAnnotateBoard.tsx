import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  buildProjectSegmentHref,
  type ProjectRouteQuery,
} from "../shared/projectRouteQuery";
import { AnnotationJobDetailView } from "./AnnotationJobDetailView";
import { AnnotateBoard } from "./AnnotateBoard";
import { BatchDetailView } from "./BatchDetailView";
import { assignBatchToAnnotating } from "../shared/projectDatasetStore";
import "./project-annotate-board.css";

type AnnotateView = "board" | "batch";

export function ProjectAnnotateBoard({
  projectSlug,
  routeQuery = {},
  onLabelMyself,
}: {
  projectSlug: string;
  routeQuery?: ProjectRouteQuery;
  onLabelMyself: (batchId: string) => void;
}) {
  const navigate = useNavigate();
  const [view, setView] = useState<AnnotateView>("board");
  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [jobDetailBatchId, setJobDetailBatchId] = useState<string | null>(null);

  function goUpload() {
    void navigate(buildProjectSegmentHref(projectSlug, "upload", routeQuery));
  }

  function goDataset() {
    void navigate(buildProjectSegmentHref(projectSlug, "dataset", routeQuery));
  }

  function goTrain() {
    void navigate(buildProjectSegmentHref(projectSlug, "train", routeQuery));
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
          onOpenReviewBatch={(batchId) => {
            // 待审核批次：直接进入标注页让审核员核对，保存时才通过审核并入数据集。
            // 这里刻意不调用 assignBatchToAnnotating，以免批次被移出「待审核」。
            onLabelMyself(batchId);
          }}
          onOpenJobDetail={setJobDetailBatchId}
          onStartAnnotating={handleLabelMyself}
          onUploadMore={goUpload}
          onSeeAllDataset={goDataset}
          onTrainModel={goTrain}
        />
      )}
    </div>
  );
}

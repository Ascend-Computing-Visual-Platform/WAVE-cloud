import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnnotationJobDetailView } from "./AnnotationJobDetailView";
import { AnnotateBoard } from "./AnnotateBoard";
import { BatchDetailView } from "./BatchDetailView";
import { assignBatchToAnnotating } from "../shared/projectDatasetStore";
import "./project-annotate-board.css";

type AnnotateView = "board" | "batch";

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

  function goDataset() {
    void navigate(`/projects/${projectSlug}/dataset${ws}`);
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
          onSeeAllDataset={goDataset}
        />
      )}
    </div>
  );
}

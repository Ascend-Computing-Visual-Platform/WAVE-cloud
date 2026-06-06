import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadPersistedAnnotateWorkflow,
  savePersistedAnnotateWorkflow,
} from "@/pages/Projects/shared/projectDatasetPersistence";
import {
  addUploadBatch,
  getProjectDataset,
} from "@/pages/Projects/shared/projectDatasetStore";
import { createUploadFileItem } from "@/pages/Projects/upload/uploadPageUtils";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:mock"),
    revokeObjectURL: vi.fn(),
  });
});

describe("projectDatasetPersistence", () => {
  it("round-trips batch and job workflow state", () => {
    savePersistedAnnotateWorkflow("demo", {
      batches: [
        {
          id: "batch-1",
          name: "Batch A",
          createdAt: "2026-06-06T00:00:00.000Z",
          imageIds: ["img-1"],
          status: "annotating",
          labeler: "alice",
        },
      ],
      datasetJobs: [
        {
          id: "job-1",
          batchId: "batch-1",
          batchCreatedAt: "2026-06-06T00:00:00.000Z",
          jobNumber: 1,
          savedAt: "2026-06-06T01:00:00.000Z",
          labeler: "alice",
          imageIds: ["img-1"],
          changes: [{ imageId: "img-1", polygonCount: 2 }],
          acceptedImageCount: 1,
          remainingImageCount: 0,
        },
      ],
    });

    const loaded = loadPersistedAnnotateWorkflow("demo");
    expect(loaded?.batches).toHaveLength(1);
    expect(loaded?.datasetJobs).toHaveLength(1);
    expect(loaded?.batches[0]?.status).toBe("annotating");
  });

  it("loads persisted workflow when project dataset is first accessed", () => {
    savePersistedAnnotateWorkflow("reload-proj", {
      batches: [
        {
          id: "batch-2",
          name: "Saved batch",
          createdAt: "2026-06-06T00:00:00.000Z",
          imageIds: ["img-2"],
          status: "unassigned",
        },
      ],
      datasetJobs: [],
    });

    const dataset = getProjectDataset("reload-proj");
    expect(dataset.batches).toHaveLength(1);
    expect(dataset.batches[0]?.name).toBe("Saved batch");
  });

  it("persists batches after upload batch mutation", () => {
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
    const item = createUploadFileItem(file);
    addUploadBatch("persist-proj", "Upload batch", [item]);

    const saved = loadPersistedAnnotateWorkflow("persist-proj");
    expect(saved?.batches).toHaveLength(1);
    expect(saved?.batches[0]?.imageIds).toEqual([item.id]);
  });
});

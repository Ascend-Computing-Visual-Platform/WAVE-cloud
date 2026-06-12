import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildBatchTimelineEvents, getDatasetJobDisplayTitle } from "@/pages/Projects/annotate/annotateBoardUtils";
import {
  addUploadBatch,
  assignBatchToAnnotating,
  recordDatasetJobFromSave,
  saveImageAnnotations,
} from "@/pages/Projects/shared/projectDatasetStore";
import { createUploadFileItem } from "@/pages/Projects/upload/uploadPageUtils";

vi.mock("@/i18n", () => ({
  default: {
    t: (key: string, opts?: { ns?: string; batchName?: string; number?: number }) => {
      if (key === "annotateBoard.jobTitleWithNumber") {
        return `${opts?.batchName} job${opts?.number}`;
      }
      if (key === "annotateBoard.uploadedOn") {
        return "上传于 2026/05/30 13:57";
      }
      return key;
    },
  },
}));

beforeEach(() => {
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:mock"),
    revokeObjectURL: vi.fn(),
  });
});

describe("getDatasetJobDisplayTitle", () => {
  it("shows batch name with job number for each save", () => {
    const file = new File(["x"], "a.jpg", { type: "image/jpeg" });
    const item = createUploadFileItem(file);
    const batch = addUploadBatch("proj", "batch", [item]).batch!;
    assignBatchToAnnotating("proj", batch.id, "iam_demo");

    const job = recordDatasetJobFromSave("proj", batch.id, [{ imageId: item.id, polygonCount: 1 }]);
    expect(job).not.toBeNull();
    expect(getDatasetJobDisplayTitle(job!, "proj")).toMatch(/job1$/);

    const job2 = recordDatasetJobFromSave("proj", batch.id, [{ imageId: item.id, polygonCount: 2 }]);
    expect(getDatasetJobDisplayTitle(job2!, "proj")).toMatch(/job2$/);
  });
});

describe("buildBatchTimelineEvents", () => {
  it("includes assignment and dataset job acceptance events", () => {
    const f1 = createUploadFileItem(new File(["a"], "a.jpg", { type: "image/jpeg" }));
    const f2 = createUploadFileItem(new File(["b"], "b.jpg", { type: "image/jpeg" }));
    const batch = addUploadBatch("proj2", "batch", [f1, f2]).batch!;
    assignBatchToAnnotating("proj2", batch.id, "iam_demo");
    saveImageAnnotations("proj2", f1.id, [{ id: "1" } as never]);
    recordDatasetJobFromSave("proj2", batch.id, [{ imageId: f1.id, polygonCount: 1 }]);

    const events = buildBatchTimelineEvents("proj2", batch.id);

    expect(events.length).toBe(2);
    expect(events[0]?.id).toMatch(/^assigned-/);
    expect(events[1]?.id).toBeTruthy();
  });
});

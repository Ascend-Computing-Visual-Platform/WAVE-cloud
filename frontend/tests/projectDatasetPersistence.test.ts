import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock the API module before importing the persistence module
vi.mock("@/api/projects", () => {
  const store = new Map<string, unknown>();
  return {
    getProjectWorkflow: vi.fn((slug: string) => Promise.resolve(store.get(slug) ?? null)),
    updateProjectWorkflow: vi.fn((slug: string, data: unknown) => {
      store.set(slug, data);
      return Promise.resolve();
    }),
    __store: store,
  };
});

import {
  loadPersistedAnnotateWorkflow,
  savePersistedAnnotateWorkflow,
  flushPendingWorkflowSaves,
} from "@/pages/Projects/shared/projectDatasetPersistence";

const mockApi = vi.mocked(await import("@/api/projects"));

beforeEach(() => {
  vi.clearAllMocks();
  // Clear the internal store between tests
  (mockApi as unknown as { __store: Map<string, unknown> }).__store.clear();
});

describe("projectDatasetPersistence", () => {
  it("round-trips batch and job workflow state", async () => {
    const workflow = {
      batches: [
        {
          id: "batch-1",
          name: "Batch A",
          createdAt: "2026-06-06T00:00:00.000Z",
          imageIds: ["img-1"],
          status: "annotating" as const,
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
    };

    // Write via the API mock store directly (simulating backend persistence)
    const store = (mockApi as unknown as { __store: Map<string, unknown> }).__store;
    store.set("demo", workflow);

    const loaded = await loadPersistedAnnotateWorkflow("demo");
    expect(loaded?.batches).toHaveLength(1);
    expect(loaded?.datasetJobs).toHaveLength(1);
    expect(loaded?.batches[0]?.status).toBe("annotating");
  });

  it("returns null for unknown project", async () => {
    const loaded = await loadPersistedAnnotateWorkflow("unknown-slug");
    expect(loaded).toBeNull();
  });

  it("persists batches after save", async () => {
    const workflow = {
      batches: [
        {
          id: "batch-2",
          name: "Saved batch",
          createdAt: "2026-06-06T00:00:00.000Z",
          imageIds: ["img-2"],
          status: "unassigned" as const,
        },
      ],
      datasetJobs: [],
    };

    savePersistedAnnotateWorkflow("persist-proj", workflow);
    // Flush the debounce timer
    flushPendingWorkflowSaves();

    // Wait for the async API call to complete
    await vi.waitFor(() => {
      expect(mockApi.updateProjectWorkflow).toHaveBeenCalledWith(
        "persist-proj",
        workflow,
      );
    });

    // Now load should return the saved data
    const loaded = await loadPersistedAnnotateWorkflow("persist-proj");
    expect(loaded?.batches).toHaveLength(1);
    expect(loaded?.batches[0]?.name).toBe("Saved batch");
  });

  it("debounces rapid save calls", async () => {
    const workflow1 = {
      batches: [
        {
          id: "b1",
          name: "First",
          createdAt: "2026-06-06T00:00:00.000Z",
          imageIds: [],
          status: "unassigned" as const,
        },
      ],
      datasetJobs: [],
    };
    const workflow2 = {
      batches: [
        {
          id: "b2",
          name: "Second",
          createdAt: "2026-06-06T00:00:00.000Z",
          imageIds: [],
          status: "annotating" as const,
        },
      ],
      datasetJobs: [],
    };

    savePersistedAnnotateWorkflow("debounce-proj", workflow1);
    savePersistedAnnotateWorkflow("debounce-proj", workflow2);
    flushPendingWorkflowSaves();

    await vi.waitFor(() => {
      expect(mockApi.updateProjectWorkflow).toHaveBeenCalledTimes(1);
    });

    // Should have saved only the latest data
    expect(mockApi.updateProjectWorkflow).toHaveBeenCalledWith(
      "debounce-proj",
      workflow2,
    );
  });
});

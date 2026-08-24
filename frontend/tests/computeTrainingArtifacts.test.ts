import { describe, expect, it } from "vitest";

import { readComputeArtifacts } from "@/pages/TrainStudio/computeTrainingArtifacts";

describe("readComputeArtifacts", () => {
  it("deduplicates filenames and prefers the output root object", () => {
    const artifacts = readComputeArtifacts([
      {
        name: "best.pt",
        path: "obs://artifacts/wave/jobs/run/output/modelarts-yolo/weights/best.pt",
      },
      {
        name: "results.csv",
        path: "obs://artifacts/wave/jobs/run/output/modelarts-yolo/results.csv",
      },
      {
        name: "best.pt",
        path: "obs://artifacts/wave/jobs/run/output/best.pt",
      },
      {
        name: "results.csv",
        path: "obs://artifacts/wave/jobs/run/output/results.csv",
      },
    ]);

    expect(artifacts).toEqual([
      {
        name: "best.pt",
        path: "obs://artifacts/wave/jobs/run/output/best.pt",
      },
      {
        name: "results.csv",
        path: "obs://artifacts/wave/jobs/run/output/results.csv",
      },
    ]);
  });
});

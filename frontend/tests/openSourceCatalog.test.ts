import { describe, expect, it } from "vitest";

import {
  marketModelCheckpoint,
  OPEN_SOURCE_MODELS,
} from "@/pages/Models/openSourceCatalog";

describe("model-market training presets", () => {
  it("maps YOLO variants to their exact pretrained checkpoint", () => {
    const yolo26 = OPEN_SOURCE_MODELS.find((model) => model.id === "yolo26");
    const yolov8 = OPEN_SOURCE_MODELS.find((model) => model.id === "yolov8");
    expect(yolo26).toBeDefined();
    expect(yolov8).toBeDefined();
    expect(marketModelCheckpoint(yolo26!, "Small")).toBe("yolo26s.pt");
    expect(marketModelCheckpoint(yolov8!, "XLarge")).toBe("yolov8x.pt");
  });

  it("does not invent checkpoints for models without variants", () => {
    const resnet = OPEN_SOURCE_MODELS.find((model) => model.id === "resnet50");
    expect(resnet).toBeDefined();
    expect(marketModelCheckpoint(resnet!, "")).toBeNull();
  });
});

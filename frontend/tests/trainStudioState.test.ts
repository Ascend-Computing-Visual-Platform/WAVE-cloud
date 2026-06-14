import { describe, expect, it } from "vitest";
import {
  applyTemplate,
  buildTaskSpec,
  defaultTrainStudioForm,
  DEFAULT_LOCAL_DATASET_PATH,
} from "@/pages/TrainStudio/trainStudioState";
import type { TaskTemplate } from "@/types/taskSpec";

describe("trainStudioState", () => {
  it("builds the default drone detection TaskSpec", () => {
    const spec = buildTaskSpec(defaultTrainStudioForm());
    expect(spec.task_type).toBe("detect");
    expect(spec.dataset.local_path).toBe(DEFAULT_LOCAL_DATASET_PATH);
    expect(spec.dataset.format).toBe("yolo");
    expect(spec.model.name).toBe("yolo26");
    expect(spec.compression.quantize.enabled).toBe(true);
    expect(spec.compression.quantize.backend).toBe("ascend");
    expect(spec.compute.provider).toBe("local_docker");
    expect(spec.export.formats).toContain("ascend_om");
  });

  it("applies task templates to model, format, train defaults, and export", () => {
    const template: TaskTemplate = {
      task_type: "segment",
      label: "图像分割",
      description: "",
      dataset_formats: ["coco-seg", "yolo"],
      recommended_models: [
        {
          name: "unetpp",
          label: "UNET++",
          family: "unet",
          tasks: ["segment"],
          pretrained: true,
        },
      ],
      default_model: "unetpp",
      default_train: {
        epochs: 60,
        batch: "auto",
        imgsz: 512,
        optimizer: "adamw",
        lr: 0.0008,
        workers: 4,
        seed: 42,
      },
      compression_strategies: ["distillation", "pruning", "quantization"],
      export_formats: ["torchscript", "onnx"],
      form_fields: [],
    };

    const next = applyTemplate(defaultTrainStudioForm(), template);
    expect(next.taskType).toBe("segment");
    expect(next.datasetFormat).toBe("coco-seg");
    expect(next.modelName).toBe("unetpp");
    expect(next.train.imgsz).toBe(512);
    expect(next.exportFormats).toEqual(["torchscript"]);
  });
});

import { describe, expect, it } from "vitest";
import {
  applyTemplate,
  buildTaskSpec,
  computeChipLabel,
  defaultTrainStudioForm,
  DEFAULT_LOCAL_DATASET_PATH,
  enforceClientLocalCompute,
} from "@/pages/TrainStudio/trainStudioState";
import type { TaskTemplate } from "@/types/taskSpec";

describe("trainStudioState", () => {
  it("labels AutoDL chips with their public Pro specifications", () => {
    expect(computeChipLabel("autodl", "RTX 3090")).toBe("RTX 3090-48G");
    expect(computeChipLabel("autodl", "RTX 4080")).toBe("RTX 4080(S)-32G");
    expect(computeChipLabel("autodl", "RTX 4090")).toBe("RTX 4090-48G");
    expect(computeChipLabel("autodl", "RTX 5090")).toBe("RTX 5090-32G");
    expect(computeChipLabel("autodl", "H800")).toBe("H800-80G");
    expect(computeChipLabel("autodl", "RTX PRO 6000")).toBe("RTX PRO 6000-96G");
    expect(computeChipLabel("autodl", "RTX 4090D")).toBe("RTX 4090D");
    expect(computeChipLabel("huawei_cloud", "RTX 3090")).toBe("RTX 3090");
  });

  it("builds the default drone detection TaskSpec", () => {
    const spec = buildTaskSpec(defaultTrainStudioForm());
    expect(spec.task_type).toBe("detect");
    expect(spec.dataset.local_path).toBe(DEFAULT_LOCAL_DATASET_PATH);
    expect(spec.dataset.format).toBe("yolo");
    expect(spec.model.name).toBe("yolo26");
    expect(spec.model.checkpoint).toBeNull();
    expect(spec.compression.quantize.enabled).toBe(false);
    expect(spec.compression.quantize.backend).toBe("ascend");
    expect(spec.compute.provider).toBe("local_docker");
    expect(spec.compute.image_id).toBe("base-image-l2t43iu6uk");
    expect(spec.compute.image_label).toContain("PyTorch 2.0");
    expect(spec.export.formats).toEqual(["onnx"]);
  });

  it("uses a custom runtime image UUID when selected", () => {
    const spec = buildTaskSpec({
      ...defaultTrainStudioForm(),
      runtimeImageId: "custom",
      customRuntimeImageId: "image-custom-123",
    });
    expect(spec.compute.image_id).toBe("image-custom-123");
    expect(spec.compute.image_label).toBe("自定义镜像");
  });

  it("keeps an imported model-market checkpoint in TaskSpec", () => {
    const spec = buildTaskSpec({
      ...defaultTrainStudioForm(),
      modelName: "yolo26",
      modelCheckpoint: "yolo26s.pt",
    });
    expect(spec.model.name).toBe("yolo26");
    expect(spec.model.checkpoint).toBe("yolo26s.pt");
  });

  it("forces persisted cloud choices back to the client local agent", () => {
    const next = enforceClientLocalCompute(
      {
        ...defaultTrainStudioForm(),
        provider: "huawei_modelarts",
        profileId: "cloud-profile",
        maxBudget: 100,
        maxHours: 8,
      },
      true,
    );
    expect(next.provider).toBe("local_gpu_agent");
    expect(next.profileId).toBe("");
    expect(next.maxBudget).toBe("");
    expect(next.maxHours).toBe("");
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
    expect(next.exportFormats).toEqual(["onnx"]);
  });
});

import { describe, expect, it } from "vitest";
import {
  applyTemplate,
  buildTaskSpec,
  computeChipLabel,
  defaultTrainStudioForm,
  DEFAULT_LOCAL_DATASET_PATH,
  enforceClientLocalCompute,
  normalizeTrainStudioForm,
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
    expect(computeChipLabel("huawei_cloud", "V100")).toBe("V100");
    expect(computeChipLabel("huawei_cloud", "A100")).toBe("A100");
  });

  it("builds the default drone detection TaskSpec", () => {
    const spec = buildTaskSpec(defaultTrainStudioForm());
    expect(spec.task_type).toBe("detect");
    expect(spec.dataset.local_path).toBe(DEFAULT_LOCAL_DATASET_PATH);
    expect(spec.dataset.format).toBe("yolo");
    expect(spec.model.name).toBe("yolo26");
    expect(spec.model.checkpoint).toBeNull();
    expect(spec.execution_mode).toBe("local");
    expect(spec.compression.quantize.enabled).toBe(false);
    expect(spec.compression.quantize.backend).toBe("ascend");
    expect(spec.compute.provider).toBe("local_gpu_agent");
    expect(spec.compute.max_budget).toBeNull();
    expect(spec.compute.max_hours).toBeNull();
    expect(spec.compute.image_id).toBeNull();
    expect(spec.compute.image_label).toBeNull();
    expect(spec.export.formats).toEqual(["onnx"]);
  });

  it("uses a custom runtime image UUID when selected", () => {
    const spec = buildTaskSpec({
      ...defaultTrainStudioForm(),
      executionMode: "cloud",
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

  it("does not send a profile ID to platform-managed AutoDL training", () => {
    const spec = buildTaskSpec({
      ...defaultTrainStudioForm(),
      executionMode: "cloud",
      marketProvider: "autodl",
      provider: "local_docker",
      profileId: "legacy-autodl-profile",
    });
    expect(spec.compute.profile_id).toBeNull();
  });

  it("normalizes legacy low-level providers to the selected execution mode", () => {
    const spec = buildTaskSpec({
      ...defaultTrainStudioForm(),
      provider: "ssh_gpu",
      profileId: "lab-gpu-profile",
    });
    expect(spec.execution_mode).toBe("local");
    expect(spec.compute.provider).toBe("local_gpu_agent");
    expect(spec.compute.profile_id).toBeNull();
  });

  it("builds cloud TaskSpecs with the canonical cloud provider", () => {
    const spec = buildTaskSpec({
      ...defaultTrainStudioForm(),
      executionMode: "cloud",
      provider: "local_docker",
      marketProvider: "huawei_cloud",
    });
    expect(spec.execution_mode).toBe("cloud");
    expect(spec.compute.provider).toBe("huawei_modelarts");
    expect(spec.compute.max_budget).toBe(30);
    expect(spec.compute.max_hours).toBe(2);
  });

  it("migrates the removed Alibaba Cloud UI choice to AutoDL", () => {
    const form = normalizeTrainStudioForm({ marketProvider: "aliyun_cloud" });
    expect(form.marketProvider).toBe("autodl");
  });

  it("migrates old saved forms to an explicit execution mode", () => {
    const local = normalizeTrainStudioForm({ provider: "local_docker" });
    const cloud = normalizeTrainStudioForm({ provider: "huawei_modelarts" });
    expect(local.executionMode).toBe("local");
    expect(local.provider).toBe("local_gpu_agent");
    expect(cloud.executionMode).toBe("cloud");
    expect(cloud.provider).toBe("huawei_modelarts");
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

import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";
import { valueRefField } from "../shared/schemas";

const DEPLOYMENT_BLOCKS: BlockDefinition[] = [
  {
    type: "wave/model_export@v1",
    key: "modelExport",
    icon: "far fa-file-export",
    category: "deployment",
    tags: ["popular"],
  },
  {
    type: "wave/api_deploy@v1",
    key: "apiDeploy",
    icon: "far fa-cloud",
    category: "deployment",
    tags: ["popular"],
  },
  {
    type: "wave/edge_deploy@v1",
    key: "edgeDeploy",
    icon: "far fa-microchip",
    category: "deployment",
  },
  {
    type: "wave/performance_optimize@v1",
    key: "performanceOptimize",
    icon: "far fa-gauge-high",
    category: "deployment",
  },
];

const DEPLOYMENT_SCHEMAS: Record<string, StepSchema> = {
  "wave/model_export@v1": {
    stepName: "model_export",
    category: "Model Export",
    icon: "far fa-file-export",
    fields: [
      {
        kind: "model",
        name: "model_id",
        label: "Model",
        required: true,
      },
      {
        kind: "select",
        name: "format",
        label: "Export Format",
        options: [
          { value: "onnx", label: "ONNX" },
          { value: "tensorrt", label: "TensorRT" },
          { value: "coreml", label: "CoreML" },
          { value: "tflite", label: "TFLite" },
          { value: "openvino", label: "OpenVINO" },
        ],
      },
    ],
    outputs: [
      { name: "artifact_path", label: "artifact_path", icon: "far fa-file-arrow-down" },
      { name: "artifact_url", label: "artifact_url", icon: "far fa-link" },
    ],
    defaultInputs: { model_id: "", format: "onnx" },
  },
  "wave/api_deploy@v1": {
    stepName: "api_deploy",
    category: "API Deploy",
    icon: "far fa-cloud",
    fields: [
      {
        kind: "model",
        name: "model_id",
        label: "Model",
        required: true,
      },
      {
        kind: "select",
        name: "runtime",
        label: "Runtime",
        options: [
          { value: "dedicated", label: "Dedicated Server" },
          { value: "serverless", label: "Serverless" },
          { value: "batch", label: "Batch" },
        ],
      },
      {
        kind: "text",
        name: "endpoint_name",
        label: "Endpoint Name",
        required: true,
      },
    ],
    outputs: [
      { name: "endpoint_url", label: "endpoint_url", icon: "far fa-link" },
      { name: "api_key", label: "api_key", icon: "far fa-key" },
    ],
    defaultInputs: { model_id: "", runtime: "dedicated", endpoint_name: "" },
  },
  "wave/edge_deploy@v1": {
    stepName: "edge_deploy",
    category: "Edge Deploy",
    icon: "far fa-microchip",
    fields: [
      valueRefField("artifact_ref", "Exported Model", {
        required: true,
        hintKey: "blocks.fieldHints.exportedModelArtifact",
        icon: "far fa-file-arrow-down",
      }),
      {
        kind: "select",
        name: "target",
        label: "Target Device",
        options: [
          { value: "jetson", label: "NVIDIA Jetson" },
          { value: "raspberry_pi", label: "Raspberry Pi" },
          { value: "intel_nuc", label: "Intel NUC" },
          { value: "custom", label: "Custom Edge" },
        ],
      },
    ],
    outputs: [{ name: "device_package", label: "device_package", icon: "far fa-box" }],
    defaultInputs: { artifact_ref: "", target: "jetson" },
  },
  "wave/performance_optimize@v1": {
    stepName: "performance_optimize",
    category: "Performance Optimize",
    icon: "far fa-gauge-high",
    fields: [
      valueRefField("artifact_ref", "Model Artifact", {
        required: true,
        icon: "far fa-file-arrow-down",
      }),
      {
        kind: "select",
        name: "optimization",
        label: "Optimization",
        options: [
          { value: "quantize_int8", label: "INT8 Quantization" },
          { value: "quantize_fp16", label: "FP16 Quantization" },
          { value: "prune", label: "Pruning" },
          { value: "fuse", label: "Layer Fusion" },
        ],
      },
    ],
    outputs: [
      { name: "optimized_artifact", label: "optimized_artifact", icon: "far fa-bolt" },
      { name: "benchmark", label: "benchmark", icon: "far fa-stopwatch" },
    ],
    defaultInputs: { artifact_ref: "", optimization: "quantize_int8" },
  },
};

export function registerDeploymentBlocks(): void {
  workflowRegistry.registerBlocks(DEPLOYMENT_BLOCKS);
  workflowRegistry.registerSchemas(DEPLOYMENT_SCHEMAS);
}

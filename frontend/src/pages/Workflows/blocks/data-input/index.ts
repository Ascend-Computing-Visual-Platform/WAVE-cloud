import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";
import { valueRefField } from "../shared/schemas";
import "./registerFieldComponents";

const DATA_INPUT_BLOCKS: BlockDefinition[] = [
  {
    type: "wave/dataset_import@v1",
    key: "datasetImport",
    icon: "far fa-database",
    category: "data_input",
    tags: ["popular"],
  },
  {
    type: "wave/video_stream@v1",
    key: "videoStream",
    icon: "far fa-video",
    category: "data_input",
  },
  {
    type: "wave/api_datasource@v1",
    key: "apiDatasource",
    icon: "far fa-plug",
    category: "data_input",
  },
];

const DATA_INPUT_SCHEMAS: Record<string, StepSchema> = {
  "wave/dataset_import@v1": {
    stepName: "dataset_import",
    category: "Dataset Import",
    icon: "far fa-database",
    fields: [
      {
        kind: "custom",
        name: "project_id",
        label: "Project",
        required: true,
        hintKey: "blocks.fieldHints.waveProjectSlug",
        componentKey: "project_selector",
      },
      {
        kind: "select",
        name: "split",
        label: "Dataset Split",
        options: [
          { value: "all", label: "All" },
          { value: "train", label: "Train" },
          { value: "valid", label: "Validation" },
          { value: "test", label: "Test" },
        ],
      },
      {
        kind: "select",
        name: "scope",
        label: "Image Scope",
        options: [
          { value: "all", label: "All Images" },
          { value: "unannotated", label: "Unannotated Images" },
        ],
      },
    ],
    outputs: [
      { name: "dataset", label: "dataset", icon: "far fa-database" },
      { name: "images", label: "images", icon: "far fa-images" },
    ],
    defaultInputs: { project_id: "", split: "all", scope: "unannotated" },
  },
  "wave/video_stream@v1": {
    stepName: "video_stream",
    category: "Video Stream",
    icon: "far fa-video",
    fields: [
      valueRefField("stream_url", "Stream URL", {
        required: true,
        hintKey: "blocks.fieldHints.streamAddress",
        placeholder: "rtsp://...",
        icon: "far fa-video",
      }),
      {
        kind: "number",
        name: "fps",
        label: "Sample FPS",
        min: 1,
        max: 60,
        step: 1,
      },
    ],
    outputs: [{ name: "frames", label: "frames", icon: "far fa-film" }],
    defaultInputs: { stream_url: "", fps: 5 },
  },
  "wave/api_datasource@v1": {
    stepName: "api_datasource",
    category: "API Data Source",
    icon: "far fa-plug",
    fields: [
      valueRefField("endpoint", "API Endpoint", {
        required: true,
        placeholder: "https://api.example.com/images",
        icon: "far fa-plug",
      }),
      {
        kind: "select",
        name: "method",
        label: "HTTP Method",
        options: [
          { value: "GET", label: "GET" },
          { value: "POST", label: "POST" },
        ],
      },
    ],
    outputs: [{ name: "payload", label: "payload", icon: "far fa-file-code" }],
    defaultInputs: { endpoint: "", method: "GET" },
  },
};

export function registerDataInputBlocks(): void {
  workflowRegistry.registerBlocks(DATA_INPUT_BLOCKS);
  workflowRegistry.registerSchemas(DATA_INPUT_SCHEMAS);
}

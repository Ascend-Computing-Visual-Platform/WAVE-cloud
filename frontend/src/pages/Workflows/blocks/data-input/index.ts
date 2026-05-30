import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";

const DATA_INPUT_BLOCKS: BlockDefinition[] = [
  {
    type: "wave/image_upload@v1",
    key: "imageUpload",
    icon: "far fa-cloud-upload",
    category: "data_input",
    tags: ["popular"],
  },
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
  "wave/image_upload@v1": {
    stepName: "image_upload",
    category: "Image Upload",
    icon: "far fa-cloud-upload",
    fields: [
      {
        kind: "text",
        name: "source_path",
        label: "Source Path",
        required: true,
        hint: "Local folder or cloud storage path for images.",
        placeholder: "/data/images",
      },
      {
        kind: "select",
        name: "format",
        label: "Accepted Formats",
        options: [
          { value: "all", label: "All Images" },
          { value: "jpg_png", label: "JPG / PNG" },
          { value: "webp", label: "WebP Only" },
        ],
      },
    ],
    outputs: [
      { name: "images", label: "images", icon: "far fa-images" },
      { name: "count", label: "count", icon: "far fa-hashtag" },
    ],
    defaultInputs: { source_path: "", format: "all" },
  },
  "wave/dataset_import@v1": {
    stepName: "dataset_import",
    category: "Dataset Import",
    icon: "far fa-database",
    fields: [
      {
        kind: "text",
        name: "project_id",
        label: "Project",
        required: true,
        hint: "WAVE project slug or ID.",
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
    ],
    outputs: [
      { name: "dataset", label: "dataset", icon: "far fa-database" },
      { name: "images", label: "images", icon: "far fa-images" },
    ],
    defaultInputs: { project_id: "", split: "all" },
  },
  "wave/video_stream@v1": {
    stepName: "video_stream",
    category: "Video Stream",
    icon: "far fa-video",
    fields: [
      {
        kind: "text",
        name: "stream_url",
        label: "Stream URL",
        required: true,
        hint: "RTSP, HTTP, or WebRTC stream address.",
        placeholder: "rtsp://...",
      },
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
      {
        kind: "text",
        name: "endpoint",
        label: "API Endpoint",
        required: true,
        placeholder: "https://api.example.com/images",
      },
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

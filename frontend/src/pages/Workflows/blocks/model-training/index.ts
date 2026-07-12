import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";

const MODEL_TRAINING_BLOCKS: BlockDefinition[] = [
  {
    type: "wave/training_pipeline@v1",
    key: "trainingPipeline",
    icon: "far fa-diagram-project",
    category: "model_training",
    tags: ["popular"],
  },
];

const MODEL_TRAINING_SCHEMAS: Record<string, StepSchema> = {
  "wave/training_pipeline@v1": {
    stepName: "training_pipeline",
    category: "Training Architecture",
    icon: "far fa-diagram-project",
    fields: [
      {
        kind: "text",
        name: "pipeline_spec",
        label: "Pipeline JSON",
        placeholder: '{"version":"1.0","name":"...","nodes":[...],"edges":[...]}',
      },
    ],
    outputs: [
      { name: "training_job", label: "training_job", icon: "far fa-graduation-cap" },
      { name: "model_checkpoint", label: "model_checkpoint", icon: "far fa-save" },
      { name: "metrics", label: "metrics", icon: "far fa-chart-line" },
    ],
    defaultInputs: { pipeline_spec: "" },
  },
};

export function registerModelTrainingBlocks(): void {
  workflowRegistry.registerBlocks(MODEL_TRAINING_BLOCKS);
  workflowRegistry.registerSchemas(MODEL_TRAINING_SCHEMAS);
}

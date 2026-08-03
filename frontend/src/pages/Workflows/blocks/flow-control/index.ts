import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";
import { PREDICTIONS_FILTER_FIELDS, PREDICTIONS_OUTPUT } from "../shared/schemas";

const FLOW_CONTROL_BLOCKS: BlockDefinition[] = [
  { type: "roboflow_core/continue_if@v1", key: "continueIf", icon: "fak fa-branching", category: "flow_control", tags: ["popular"] },
  { type: "roboflow_core/detections_filter@v1", key: "detectionsFilter", icon: "far fa-filter", category: "flow_control", tags: ["popular"] },
  { type: "roboflow_core/filter@v1", key: "filter", icon: "far fa-filter", category: "flow_control" },
  { type: "roboflow_core/overlap@v1", key: "overlapFilter", icon: "far fa-square-o", category: "flow_control" },
  { type: "roboflow_core/rate_limiter@v1", key: "rateLimiter", icon: "far fa-clock", category: "flow_control", tags: ["popular"] },
  { type: "roboflow_core/delta_filter@v1", key: "deltaFilter", icon: "far fa-arrow-progress", category: "flow_control" },
  { type: "roboflow_core/detections_consensus@v1", key: "detectionsConsensus", icon: "fak fa-circles-overlap", category: "flow_control" },
  { type: "wave/conditional_branch@v1", key: "conditionalBranch", icon: "far fa-code-branch", category: "flow_control", tags: ["popular"] },
  { type: "wave/loop@v1", key: "loop", icon: "far fa-repeat", category: "flow_control" },
  { type: "wave/parallel@v1", key: "parallel", icon: "far fa-diagram-project", category: "flow_control" },
  { type: "wave/error_handler@v1", key: "errorHandler", icon: "far fa-triangle-exclamation", category: "flow_control" },
];

const FLOW_CONTROL_SCHEMAS: Record<string, StepSchema> = {
  "roboflow_core/filter@v1": {
    stepName: "filter",
    category: "Filter",
    icon: "far fa-filter",
    fields: PREDICTIONS_FILTER_FIELDS,
    outputs: PREDICTIONS_OUTPUT,
    defaultInputs: { predictions: "" },
  },
  "roboflow_core/detections_filter@v1": {
    stepName: "detections_filter",
    category: "Detections Filter",
    icon: "far fa-filter",
    fields: PREDICTIONS_FILTER_FIELDS,
    outputs: PREDICTIONS_OUTPUT,
    defaultInputs: { predictions: "" },
  },
  "roboflow_core/continue_if@v1": {
    stepName: "continue_if",
    category: "Continue If",
    icon: "fak fa-branching",
    fields: [
      {
        kind: "text",
        name: "condition",
        label: "Condition",
        required: true,
        hintKey: "blocks.fieldHints.expressionContinueBranch",
        placeholder: "predictions.count > 0",
      },
    ],
    outputs: [{ name: "pass", label: "pass", icon: "far fa-check" }],
    defaultInputs: { condition: "" },
  },
  "roboflow_core/overlap@v1": {
    stepName: "overlap_filter",
    category: "Overlap Filter",
    icon: "far fa-square-o",
    fields: PREDICTIONS_FILTER_FIELDS,
    outputs: PREDICTIONS_OUTPUT,
    defaultInputs: { predictions: "" },
  },
  "roboflow_core/rate_limiter@v1": {
    stepName: "rate_limiter",
    category: "Rate Limiter",
    icon: "far fa-clock",
    fields: [
      {
        kind: "number",
        name: "max_per_second",
        label: "Max Per Second",
        required: true,
        min: 1,
        max: 1000,
        step: 1,
        hintKey: "blocks.fieldHints.maxExecutionsPerSecond",
      },
    ],
    outputs: [{ name: "output", label: "output", icon: "far fa-arrow-right" }],
    defaultInputs: { max_per_second: 10 },
  },
  "roboflow_core/delta_filter@v1": {
    stepName: "delta_filter",
    category: "Delta Filter",
    icon: "far fa-arrow-progress",
    fields: [
      {
        kind: "image_ref",
        name: "value",
        label: "Value",
        required: true,
        hintKey: "blocks.fieldHints.inputComparePreviousFrame",
        icon: "far fa-signal",
      },
    ],
    outputs: [{ name: "value", label: "value", icon: "far fa-signal" }],
    defaultInputs: { value: "" },
  },
  "roboflow_core/detections_consensus@v1": {
    stepName: "detections_consensus",
    category: "Detections Consensus",
    icon: "fak fa-circles-overlap",
    fields: [
      {
        kind: "image_ref",
        name: "predictions_a",
        label: "Predictions A",
        required: true,
        icon: "far fa-object-intersect",
      },
      {
        kind: "image_ref",
        name: "predictions_b",
        label: "Predictions B",
        required: true,
        icon: "far fa-object-intersect",
      },
    ],
    outputs: PREDICTIONS_OUTPUT,
    defaultInputs: { predictions_a: "", predictions_b: "" },
  },
  "wave/conditional_branch@v1": {
    stepName: "conditional_branch",
    category: "Conditional Branch",
    icon: "far fa-code-branch",
    fields: [
      {
        kind: "text",
        name: "condition",
        label: "Condition",
        required: true,
        hintKey: "blocks.fieldHints.expressionBoolean",
        placeholder: "predictions.count > 0",
      },
    ],
    outputs: [
      { name: "true_branch", label: "true_branch", icon: "far fa-check" },
      { name: "false_branch", label: "false_branch", icon: "far fa-times" },
    ],
    defaultInputs: { condition: "" },
  },
  "wave/loop@v1": {
    stepName: "loop",
    category: "Loop",
    icon: "far fa-repeat",
    fields: [
      {
        kind: "number",
        name: "max_iterations",
        label: "Max Iterations",
        required: true,
        min: 1,
        max: 1000,
        step: 1,
      },
    ],
    outputs: [{ name: "iteration", label: "iteration", icon: "far fa-repeat" }],
    defaultInputs: { max_iterations: 10 },
  },
  "wave/parallel@v1": {
    stepName: "parallel",
    category: "Parallel Execution",
    icon: "far fa-diagram-project",
    fields: [
      {
        kind: "number",
        name: "branch_count",
        label: "Branch Count",
        required: true,
        min: 2,
        max: 8,
        step: 1,
      },
    ],
    outputs: [{ name: "results", label: "results", icon: "far fa-layer-group" }],
    defaultInputs: { branch_count: 2 },
  },
  "wave/error_handler@v1": {
    stepName: "error_handler",
    category: "Error Handler",
    icon: "far fa-triangle-exclamation",
    fields: [
      {
        kind: "select",
        name: "on_error",
        label: "On Error",
        options: [
          { value: "retry", label: "Retry" },
          { value: "skip", label: "Skip Step" },
          { value: "abort", label: "Abort Workflow" },
        ],
      },
    ],
    outputs: [{ name: "handled", label: "handled", icon: "far fa-shield-halved" }],
    defaultInputs: { on_error: "retry" },
  },
};

export function registerFlowControlBlocks(): void {
  workflowRegistry.registerBlocks(FLOW_CONTROL_BLOCKS);
  workflowRegistry.registerSchemas(FLOW_CONTROL_SCHEMAS);
}

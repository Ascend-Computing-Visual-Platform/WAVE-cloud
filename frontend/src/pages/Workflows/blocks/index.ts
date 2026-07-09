import { validateWorkflowBlockSources } from "../canvas/workflowBlockSource";
import { WORKFLOW_CATEGORY_CONFIGS, workflowRegistry } from "../registry";
import { registerAnnotationBlocks } from "./annotation";
import { registerCustomBlocks } from "./custom";
import { registerDataInputBlocks } from "./data-input";
import { registerDeploymentBlocks } from "./deployment";
import { registerFlowControlBlocks } from "./flow-control";
import { registerLegacyModelBlocks } from "./legacy/model";
import { registerLegacyVisualizationBlocks } from "./legacy/visualization";
import { registerModelEvaluationBlocks } from "./model-evaluation";
import { registerModelTrainingBlocks } from "./model-training";
import { registerTransformationBlocks } from "./transformation";

let initialized = false;

/** Bootstrap all workflow block modules into the registry (idempotent). */
export function initializeWorkflowBlocks(): void {
  if (initialized) return;
  initialized = true;

  workflowRegistry.registerCategories(WORKFLOW_CATEGORY_CONFIGS);

  registerDataInputBlocks();
  registerAnnotationBlocks();
  registerLegacyModelBlocks();
  registerModelTrainingBlocks();
  registerModelEvaluationBlocks();
  registerDeploymentBlocks();
  registerLegacyVisualizationBlocks();
  registerFlowControlBlocks();
  registerTransformationBlocks();
  registerCustomBlocks();

  if (import.meta.env.DEV) {
    const missing = validateWorkflowBlockSources();
    if (missing.length > 0) {
      console.warn(
        "[workflow] blocks missing sourcePath:",
        missing.slice(0, 8),
        missing.length > 8 ? `…+${missing.length - 8}` : "",
      );
    }
  }
}

/** Force re-init (tests / hot reload). */
export function resetWorkflowBlocksForTesting(): void {
  initialized = false;
}

// Auto-register on module load so canvas consumers work without explicit init.
initializeWorkflowBlocks();

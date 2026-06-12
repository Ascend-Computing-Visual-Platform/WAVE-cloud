import i18n from "@/i18n";
import "../blocks";
import {
  workflowRegistry,
  type BlockItemTag,
  type WorkflowBlockItem,
  type WorkflowBlockSection,
} from "../registry";

export type { BlockItemTag, WorkflowBlockItem, WorkflowBlockSection };

/** @deprecated Import from `@/pages/Workflows/registry` instead. */
export type BlockItemDef = {
  type: string;
  key: string;
  icon?: string;
  tags?: BlockItemTag[];
  custom?: boolean;
};

export function getWorkflowBlockSections(): WorkflowBlockSection[] {
  return workflowRegistry.buildBlockSections((key, fallback) =>
    i18n.t(key, { defaultValue: fallback ?? "" }),
  );
}

export function getBlockColorClass(blockType: string): string {
  return workflowRegistry.getBlockColorClass(blockType);
}

/** Static snapshot at module load; prefer getWorkflowBlockSections() in React components. */
export const WORKFLOW_BLOCK_SECTIONS = getWorkflowBlockSections();

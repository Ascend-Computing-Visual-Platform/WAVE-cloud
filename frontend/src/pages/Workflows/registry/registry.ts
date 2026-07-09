import type { ComponentType } from "react";
import type {
  BlockCategory,
  BlockDefinition,
  CategoryConfig,
  StepFieldComponentProps,
  StepSchema,
  WorkflowBlockItem,
  WorkflowBlockSection,
} from "./types";
import {
  resolveBlockSourceLine,
  resolveBlockSourcePath,
} from "../canvas/workflowBlockSourcePaths";

function withResolvedSourcePath(block: BlockDefinition): BlockDefinition {
  const sourcePath = resolveBlockSourcePath(block);
  const sourceLine = block.sourceLine ?? resolveBlockSourceLine(block.type);
  if (sourcePath === block.sourcePath && sourceLine === block.sourceLine) {
    return block;
  }
  return { ...block, sourcePath, sourceLine };
}

function fallbackSchema(_blockType: string, label: string): StepSchema {
  const stepName =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 32) || "step";
  return {
    stepName,
    category: label,
    icon: "far fa-cube",
    fields: [],
    outputs: [],
    defaultInputs: {},
  };
}

class WorkflowRegistry {
  private blocks = new Map<string, BlockDefinition>();
  private schemas = new Map<string, StepSchema>();
  private categories = new Map<BlockCategory, CategoryConfig>();
  private fieldComponents = new Map<string, ComponentType<StepFieldComponentProps>>();

  registerCategory(config: CategoryConfig): void {
    this.categories.set(config.id, config);
  }

  registerCategories(configs: CategoryConfig[]): void {
    for (const config of configs) {
      this.registerCategory(config);
    }
  }

  registerBlock(block: BlockDefinition): void {
    this.blocks.set(block.type, withResolvedSourcePath(block));
  }

  registerBlocks(blocks: BlockDefinition[]): void {
    for (const block of blocks) {
      this.registerBlock(withResolvedSourcePath(block));
    }
  }

  registerSchema(type: string, schema: StepSchema): void {
    this.schemas.set(type, schema);
  }

  registerSchemas(schemas: Record<string, StepSchema>): void {
    for (const [type, schema] of Object.entries(schemas)) {
      this.registerSchema(type, schema);
    }
  }

  registerFieldComponent(key: string, component: ComponentType<StepFieldComponentProps>): void {
    this.fieldComponents.set(key, component);
  }

  getBlock(type: string): BlockDefinition | undefined {
    return this.blocks.get(type);
  }

  getSchema(blockType: string, label: string): StepSchema {
    return this.schemas.get(blockType) ?? fallbackSchema(blockType, label);
  }

  getFieldComponent(key: string): ComponentType<StepFieldComponentProps> | undefined {
    return this.fieldComponents.get(key);
  }

  getBlocksByCategory(category: BlockCategory): BlockDefinition[] {
    return [...this.blocks.values()].filter((b) => b.category === category);
  }

  getCategories(): CategoryConfig[] {
    return [...this.categories.values()].sort((a, b) => a.order - b.order);
  }

  getBlockColorClass(blockType: string): string {
    const block = this.blocks.get(blockType);
    if (!block) return "purboflow";
    const category = this.categories.get(block.category);
    return category?.colorClass ?? "purboflow";
  }

  getAllBlocks(): BlockDefinition[] {
    return [...this.blocks.values()];
  }

  /** Resolve block items with i18n labels for AddBlockPicker. */
  resolveBlockItems(
    blocks: BlockDefinition[],
    sectionIcon: string,
    translate: (key: string, fallback: string) => string,
  ): WorkflowBlockItem[] {
    return blocks.map((item) => ({
      type: item.type,
      label: translate(`workflows:blocks.items.${item.key}.label`, item.key),
      description: translate(`workflows:blocks.items.${item.key}.description`, ""),
      icon: item.icon ?? sectionIcon,
      tags: item.tags ?? [],
      custom: item.custom,
    }));
  }

  buildBlockSections(
    translate: (key: string, fallback?: string) => string,
  ): WorkflowBlockSection[] {
    return this.getCategories().map((category) => ({
      id: category.id,
      title: translate(`workflows:${category.titleKey}`, category.id),
      description: translate(`workflows:${category.descriptionKey}`, ""),
      icon: category.icon,
      colorClass: category.colorClass,
      items: this.resolveBlockItems(
        this.getBlocksByCategory(category.id),
        category.icon,
        (key, fallback) => translate(key, fallback),
      ),
    }));
  }
}

export const workflowRegistry = new WorkflowRegistry();

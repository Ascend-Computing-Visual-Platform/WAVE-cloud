import { workflowRegistry } from "../../registry";
import type { BlockDefinition, StepSchema } from "../../registry/types";

const CUSTOM_BLOCKS: BlockDefinition[] = [
  {
    type: "custom/python_block@v1",
    key: "pythonBlock",
    icon: "far fa-code",
    category: "custom",
    custom: true,
  },
];

const CUSTOM_SCHEMAS: Record<string, StepSchema> = {
  "custom/python_block@v1": {
    stepName: "python_block",
    category: "Python Block",
    icon: "far fa-code",
    fields: [
      {
        kind: "text",
        name: "script",
        label: "Python Script",
        required: true,
        hintKey: "blocks.fieldHints.customPythonSandbox",
        placeholder: "# your code here",
      },
    ],
    outputs: [{ name: "result", label: "result", icon: "far fa-code" }],
    defaultInputs: { script: "" },
  },
};

export function registerCustomBlocks(): void {
  workflowRegistry.registerBlocks(CUSTOM_BLOCKS);
  workflowRegistry.registerSchemas(CUSTOM_SCHEMAS);
}

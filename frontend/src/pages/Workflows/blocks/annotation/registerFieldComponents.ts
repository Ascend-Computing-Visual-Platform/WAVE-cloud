import { workflowRegistry } from "../../registry";
import { BboxConfigField } from "./components/BboxConfigField";
import { LabelClassesField } from "./components/LabelClassesField";

/** Register annotation-specific custom field components. */
export function registerAnnotationFieldComponents(): void {
  workflowRegistry.registerFieldComponent("bbox_config", BboxConfigField);
  workflowRegistry.registerFieldComponent("label_classes", LabelClassesField);
}

registerAnnotationFieldComponents();

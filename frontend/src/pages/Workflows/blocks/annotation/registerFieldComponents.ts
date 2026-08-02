import { workflowRegistry } from "../../registry";
import { BboxConfigField } from "./components/BboxConfigField";

/** Register annotation-specific custom field components. */
export function registerAnnotationFieldComponents(): void {
  workflowRegistry.registerFieldComponent("bbox_config", BboxConfigField);
}

registerAnnotationFieldComponents();

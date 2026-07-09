import type { TFunction } from "i18next";
import type { StepField } from "../registry/types";

export function resolveStepFieldHint(
  field: StepField,
  t: TFunction<"workflows">,
): string | undefined {
  if ("hintKey" in field && field.hintKey) {
    return t(field.hintKey);
  }
  return undefined;
}

/** 用于路径/URL 类字段判定（不依赖英文 hint 文案） */
export function stepFieldHintSuggestsBindableRef(field: StepField): boolean {
  const key = "hintKey" in field ? field.hintKey ?? "" : "";
  return /stream|url|slug|reference|path|地址|引用/i.test(key);
}

import { loadStoredEnum, saveStoredString } from "@/lib/persistedState";

export type BuilderAssistMode = "manual" | "quick" | "auto";

const STORAGE_KEY = "wave-builder-assist-mode";
const MODES = ["manual", "quick", "auto"] as const;

export function loadBuilderAssistMode(): BuilderAssistMode {
  return loadStoredEnum(STORAGE_KEY, MODES, "auto");
}

export function saveBuilderAssistMode(mode: BuilderAssistMode) {
  saveStoredString(STORAGE_KEY, mode);
}

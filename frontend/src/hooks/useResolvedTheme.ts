import { useSyncExternalStore } from "react";
import { useTheme } from "@/components/useTheme";
import { resolveTheme, type ThemePreference } from "@/lib/theme";

function subscribeHtmlClass(onStoreChange: () => void) {
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function readResolvedFromDom(): "light" | "dark" {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/** Resolved light/dark theme from ThemeProvider, synced with html.dark class. */
export function useResolvedTheme(): "light" | "dark" {
  const { resolved } = useTheme();
  const fromDom = useSyncExternalStore(subscribeHtmlClass, readResolvedFromDom, () => resolved);
  return fromDom;
}

/** For non-React modules (e.g. CodeMirror setup). */
export function getResolvedThemeFromDom(): "light" | "dark" {
  return readResolvedFromDom();
}

export function resolveThemePreference(preference: ThemePreference): "light" | "dark" {
  return resolveTheme(preference);
}

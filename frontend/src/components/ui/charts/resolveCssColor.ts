/**
 * 将 CSS 变量（如 var(--primary)）解析为实际颜色值。
 * 在 Canvas 绑定中使用，因为 Canvas 无法解析 CSS 变量。
 */
export function resolveCssColor(cssVar: string, fallback = "#6750a4"): string {
  if (!cssVar.startsWith("var(")) return cssVar;
  const match = cssVar.match(/var\((--[^,)]+)(?:,\s*([^)]+))?\)/);
  if (!match) return fallback;
  const [, varName, defaultVal] = match;
  if (typeof document === "undefined") return defaultVal?.trim() ?? fallback;
  const computed = getComputedStyle(document.documentElement).getPropertyValue(varName!).trim();
  return computed || defaultVal?.trim() || fallback;
}

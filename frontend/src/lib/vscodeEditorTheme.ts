import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";

/** VS Code 默认等宽字体栈（Windows / macOS / Linux） */
export const VSCODE_MONO_FONT_FAMILY =
  'Consolas, "Courier New", ui-monospace, SFMono-Regular, Menlo, Monaco, "Liberation Mono", monospace';

/** VS Code 默认编辑器字号 */
export const VSCODE_EDITOR_FONT_SIZE = "14px";

/** 手写 VS Code 明暗主题（替代 @uiw/codemirror-theme-vscode，省 ~430 KB） */
const lightColors = {
  background: "#ffffff",
  foreground: "#000000",
  gutter: "#f8f8f8",
  gutterActiveLine: "#ececec",
  gutterText: "#237893",
  selection: "#add6ff",
  activeLine: "#f5f5f5",
  cursor: "#000000",
};

const darkColors = {
  background: "#1e1e1e",
  foreground: "#d4d4d4",
  gutter: "#1e1e1e",
  gutterActiveLine: "#2a2a2a",
  gutterText: "#858585",
  selection: "#264f78",
  activeLine: "rgba(255,255,255,0.04)",
  cursor: "#aeafad",
};

const lightHighlight = HighlightStyle.define([
  { tag: [tags.comment, tags.quote], color: "#008000" },
  { tag: [tags.keyword, tags.modifier, tags.operatorKeyword, tags.controlKeyword], color: "#0000ff" },
  { tag: [tags.string, tags.special(tags.string)], color: "#a31515" },
  { tag: [tags.number, tags.bool, tags.null], color: "#098658" },
  { tag: [tags.propertyName, tags.attributeName], color: "#001080" },
  { tag: [tags.typeName, tags.className, tags.namespace], color: "#267f99" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "#795e26" },
  { tag: [tags.variableName, tags.definition(tags.variableName)], color: "#001080" },
  { tag: tags.operator, color: "#000000" },
  { tag: tags.punctuation, color: "#000000" },
  { tag: tags.meta, color: "#000000" },
  { tag: tags.invalid, color: "#cd3131" },
]);

const darkHighlight = HighlightStyle.define([
  { tag: [tags.comment, tags.quote], color: "#6a9955" },
  { tag: [tags.keyword, tags.modifier, tags.operatorKeyword, tags.controlKeyword], color: "#569cd6" },
  { tag: [tags.string, tags.special(tags.string)], color: "#ce9178" },
  { tag: [tags.number, tags.bool, tags.null], color: "#b5cea8" },
  { tag: [tags.propertyName, tags.attributeName], color: "#9cdcfe" },
  { tag: [tags.typeName, tags.className, tags.namespace], color: "#4ec9b0" },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: "#dcdcaa" },
  { tag: [tags.variableName, tags.definition(tags.variableName)], color: "#9cdcfe" },
  { tag: tags.operator, color: "#d4d4d4" },
  { tag: tags.punctuation, color: "#d4d4d4" },
  { tag: tags.meta, color: "#569cd6" },
  { tag: tags.invalid, color: "#f48771" },
]);

function vscodeTheme(colors: typeof lightColors, dark: boolean) {
  return [
    EditorView.theme(
      {
        "&": {
          fontSize: VSCODE_EDITOR_FONT_SIZE,
          fontFamily: VSCODE_MONO_FONT_FAMILY,
          backgroundColor: colors.background,
          color: colors.foreground,
        },
        ".cm-scroller": {
          fontFamily: VSCODE_MONO_FONT_FAMILY,
          lineHeight: "1.5",
        },
        ".cm-content": {
          fontFamily: VSCODE_MONO_FONT_FAMILY,
          caretColor: colors.cursor,
        },
        ".cm-line": {
          backgroundColor: colors.background,
        },
        ".cm-gutters": {
          fontFamily: VSCODE_MONO_FONT_FAMILY,
          fontSize: VSCODE_EDITOR_FONT_SIZE,
          backgroundColor: colors.gutter,
          color: colors.gutterText,
          borderRight: dark ? "none" : "1px solid #e5e5e5",
        },
        ".cm-activeLineGutter": {
          backgroundColor: colors.gutterActiveLine,
          color: colors.gutterText,
        },
        ".cm-activeLine": {
          backgroundColor: colors.activeLine,
        },
        ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
          backgroundColor: `${colors.selection} !important`,
        },
        ".cm-cursor": {
          borderLeftColor: colors.cursor,
        },
        ".cm-matchingBracket": {
          backgroundColor: dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)",
          outline: dark ? "1px solid #8f8f8f" : "1px solid #b0b0b0",
        },
      },
      { dark },
    ),
    syntaxHighlighting(dark ? darkHighlight : lightHighlight),
  ];
}

/** 兼容旧导出名 */
export const vscodeLight = vscodeTheme(lightColors, false);
export const vscodeDark = vscodeTheme(darkColors, true);

const lightFontOverrides = {
  "&": {
    fontSize: VSCODE_EDITOR_FONT_SIZE,
    fontFamily: VSCODE_MONO_FONT_FAMILY,
  },
  ".cm-scroller": {
    fontFamily: VSCODE_MONO_FONT_FAMILY,
    lineHeight: "1.5",
  },
  ".cm-content": {
    fontFamily: VSCODE_MONO_FONT_FAMILY,
    caretColor: "#000000",
  },
  ".cm-gutters": {
    fontFamily: VSCODE_MONO_FONT_FAMILY,
    fontSize: VSCODE_EDITOR_FONT_SIZE,
    backgroundColor: "#f8f8f8",
    color: "#237893",
    borderRight: "1px solid #e5e5e5",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "#ececec",
  },
  ".cm-activeLine": {
    backgroundColor: "#f5f5f5",
  },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
    backgroundColor: "#add6ff !important",
  },
  ".cm-cursor": {
    borderLeftColor: "#000000",
  },
} as const;

const darkFontOverrides = {
  "&": {
    fontSize: VSCODE_EDITOR_FONT_SIZE,
    fontFamily: VSCODE_MONO_FONT_FAMILY,
  },
  ".cm-scroller": {
    fontFamily: VSCODE_MONO_FONT_FAMILY,
    lineHeight: "1.5",
  },
  ".cm-content": {
    fontFamily: VSCODE_MONO_FONT_FAMILY,
  },
  ".cm-gutters": {
    fontFamily: VSCODE_MONO_FONT_FAMILY,
    fontSize: VSCODE_EDITOR_FONT_SIZE,
  },
} as const;

export const vscodeEditorFontThemeLight = EditorView.theme(lightFontOverrides, { dark: false });
export const vscodeEditorFontThemeDark = EditorView.theme(darkFontOverrides, { dark: true });

/** @deprecated use getVscodeEditorExtensions */
export const vscodeEditorFontTheme = vscodeEditorFontThemeLight;

export function getVscodeEditorExtensions(theme: "light" | "dark") {
  if (theme === "dark") {
    return [vscodeDark, vscodeEditorFontThemeDark];
  }
  return [vscodeLight, vscodeEditorFontThemeLight];
}

/** @deprecated use getVscodeEditorExtensions */
export const vscodeJsonEditorExtensions = getVscodeEditorExtensions("light");

import { EditorView } from "@codemirror/view";
import { vscodeLight } from "@uiw/codemirror-theme-vscode";

/** VS Code 默认等宽字体栈（Windows / macOS / Linux） */
export const VSCODE_MONO_FONT_FAMILY =
  'Consolas, "Courier New", ui-monospace, SFMono-Regular, Menlo, Monaco, "Liberation Mono", monospace';

/** VS Code 默认编辑器字号 */
export const VSCODE_EDITOR_FONT_SIZE = "14px";

/** VS Code Light+ 主题 + 默认字体/行高 */
export const vscodeEditorFontTheme = EditorView.theme(
  {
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
  },
  { dark: false },
);

export const vscodeJsonEditorExtensions = [vscodeLight, vscodeEditorFontTheme];

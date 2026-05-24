import { jsonParseLinter } from "@codemirror/lang-json";
import { lintGutter, linter, type Diagnostic } from "@codemirror/lint";
import type { EditorView } from "@codemirror/view";
import {
  parseWorkflowEditorJson,
  validateWorkflowEditorDocument,
} from "@/lib/workflowEditorJson";

function workflowSchemaLinter(view: EditorView): Diagnostic[] {
  const text = view.state.doc.toString();
  if (!text.trim()) return [];

  let doc;
  try {
    doc = parseWorkflowEditorJson(text);
  } catch {
    return [];
  }

  const msg = validateWorkflowEditorDocument(doc);
  if (!msg) return [];

  return [
    {
      from: 0,
      to: Math.min(text.length, 1),
      severity: "error",
      message: msg,
      source: "workflow",
    },
  ];
}

/** JSON 语法 + 工作流结构联合校验（VS Code 风格波浪线） */
export function workflowJsonEditorLinter() {
  const parseLint = jsonParseLinter();
  return [
    lintGutter(),
    linter((view) => {
      const syntax = parseLint(view);
      if (syntax.length > 0) return syntax;
      return workflowSchemaLinter(view);
    }),
  ];
}

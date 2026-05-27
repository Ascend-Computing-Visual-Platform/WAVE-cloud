import { lintGutter, linter } from "@codemirror/lint";
import { lintProjectTemplateXml } from "@/lib/projectTemplateXml";

/** XML 语法 + Label Studio 模板结构校验（VS Code 风格波浪线） */
export function projectTemplateXmlEditorLinter() {
  return [
    lintGutter(),
    linter((view) => lintProjectTemplateXml(view.state.doc.toString()), {
      delay: 300,
    }),
  ];
}

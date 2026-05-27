import { formatProjectTemplateXml, getFirstProjectTemplateXmlError } from "@/lib/projectTemplateXml";

const AUTO_FORMAT_DELAY_MS = 600;

/** 语法合法时格式化为标准排版；无效则返回 null */
export function formatTemplateEditorValue(text: string, language: "xml" | "json"): string | null {
  if (!text.trim()) return null;

  if (language === "xml") {
    if (getFirstProjectTemplateXmlError(text)) return null;
    return formatProjectTemplateXml(text);
  }

  try {
    const parsed: unknown = JSON.parse(text);
    return `${JSON.stringify(parsed, null, 2)}\n`;
  } catch {
    return null;
  }
}

export { AUTO_FORMAT_DELAY_MS };

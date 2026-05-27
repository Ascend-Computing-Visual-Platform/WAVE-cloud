import type { Diagnostic } from "@codemirror/lint";

/** Label Studio 配置中常见标签（非完整列表，未知标签仅警告） */
const KNOWN_LS_TAGS = new Set([
  "View",
  "Header",
  "Image",
  "Video",
  "Audio",
  "Text",
  "HyperText",
  "TimeSeries",
  "Choices",
  "Choice",
  "Rating",
  "Ranker",
  "Brush",
  "BrushLabels",
  "BrushLabel",
  "Ellipse",
  "EllipseLabels",
  "EllipseLabel",
  "Rectangle",
  "RectangleLabels",
  "RectangleLabel",
  "Polygon",
  "PolygonLabels",
  "PolygonLabel",
  "KeyPoint",
  "KeyPointLabels",
  "KeyPointLabel",
  "Relation",
  "Relations",
  "Filter",
  "Repeater",
  "Pairwise",
  "Paragraphs",
  "Table",
  "Taxonomy",
  "TimeSeriesLabels",
  "VideoRectangle",
]);

function lineColToOffset(text: string, line: number, column: number): number {
  const lines = text.split("\n");
  const lineIndex = Math.max(0, Math.min(line - 1, lines.length - 1));
  let offset = 0;
  for (let i = 0; i < lineIndex; i++) {
    offset += lines[i].length + 1;
  }
  offset += Math.max(0, column - 1);
  return Math.min(offset, text.length);
}

function diagnosticAt(
  text: string,
  line: number,
  column: number,
  message: string,
  severity: Diagnostic["severity"] = "error",
  length = 1,
): Diagnostic {
  const from = lineColToOffset(text, line, column);
  const to = Math.min(text.length, from + Math.max(length, 1));
  return { from, to, severity, message, source: "template-xml" };
}

function parseParserErrorLocation(parserMessage: string): { line: number; column: number } | null {
  const patterns = [
    /line\s+(\d+)(?:\s+at\s+column\s+(\d+))?/i,
    /line\s+number\s+(\d+),?\s*column\s+(\d+)/i,
    /on\s+line\s+(\d+)\s+at\s+column\s+(\d+)/i,
  ];
  for (const pattern of patterns) {
    const match = parserMessage.match(pattern);
    if (match) {
      return {
        line: Number.parseInt(match[1], 10) || 1,
        column: Number.parseInt(match[2] ?? "1", 10) || 1,
      };
    }
  }
  return null;
}

function xmlParseDiagnostics(text: string): Diagnostic[] {
  if (!text.trim()) return [];

  const doc = new DOMParser().parseFromString(text, "application/xml");
  const errNode = doc.querySelector("parsererror");
  if (!errNode) return [];

  const raw = (errNode.textContent ?? "XML 解析失败").replace(/\s+/g, " ").trim();
  const short = raw.length > 200 ? `${raw.slice(0, 197)}…` : raw;
  const loc = parseParserErrorLocation(raw);
  if (loc) {
    return [diagnosticAt(text, loc.line, loc.column, short, "error")];
  }
  return [
    {
      from: 0,
      to: Math.min(text.length, 1),
      severity: "error",
      message: short,
      source: "template-xml",
    },
  ];
}

function findTagOpenPosition(text: string, tagName: string): number {
  const re = new RegExp(`<${tagName}(\\s|>|/)`, "i");
  const match = re.exec(text);
  return match?.index ?? 0;
}

function labelStudioStructureDiagnostics(text: string): Diagnostic[] {
  if (!text.trim()) return [];

  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) return [];

  const diagnostics: Diagnostic[] = [];
  const root = doc.documentElement;
  if (!root) return diagnostics;

  if (root.localName !== "View") {
    diagnostics.push(
      diagnosticAt(
        text,
        1,
        1,
        "根元素应为 <View>（Label Studio 标注配置）",
        "error",
        Math.min(4, text.length),
      ),
    );
  }

  const elements = root.getElementsByTagName("*");
  for (let i = 0; i < elements.length; i++) {
    const el = elements.item(i);
    if (!el) continue;
    const name = el.localName;
    if (!name || KNOWN_LS_TAGS.has(name)) continue;

    const from = findTagOpenPosition(text, name);
    diagnostics.push({
      from,
      to: Math.min(text.length, from + name.length + 1),
      severity: "warning",
      message: `未识别的标签 <${name}>，请确认拼写或查阅 Label Studio 文档`,
      source: "template-xml",
    });
  }

  const images = doc.getElementsByTagName("Image");
  for (let i = 0; i < images.length; i++) {
    const img = images.item(i);
    if (!img?.getAttribute("name")) {
      const tag = "Image";
      const from = findTagOpenPosition(text, tag);
      diagnostics.push({
        from,
        to: Math.min(text.length, from + tag.length),
        severity: "warning",
        message: "<Image> 建议包含 name 属性",
        source: "template-xml",
      });
      break;
    }
  }

  const choices = doc.getElementsByTagName("Choices");
  for (let i = 0; i < choices.length; i++) {
    const ch = choices.item(i);
    if (!ch?.getAttribute("name") || !ch.getAttribute("toName")) {
      const from = findTagOpenPosition(text, "Choices");
      diagnostics.push({
        from,
        to: Math.min(text.length, from + "Choices".length),
        severity: "warning",
        message: "<Choices> 建议包含 name 与 toName 属性",
        source: "template-xml",
      });
      break;
    }
  }

  return diagnostics;
}

/** 返回模板 XML 的全部诊断（语法错误优先） */
export function lintProjectTemplateXml(text: string): Diagnostic[] {
  const syntax = xmlParseDiagnostics(text);
  if (syntax.length > 0) return syntax;
  return labelStudioStructureDiagnostics(text);
}

export function getFirstProjectTemplateXmlError(text: string): string | null {
  const issue = lintProjectTemplateXml(text).find((d) => d.severity === "error");
  return issue?.message ?? null;
}

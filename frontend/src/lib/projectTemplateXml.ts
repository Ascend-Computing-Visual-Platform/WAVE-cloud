import type { Diagnostic } from "@codemirror/lint";

/** 最小合法 Label Studio 模板骨架（无 Label 子项） */
export const MIN_PROJECT_TEMPLATE_XML = `<View>
  <Image name="image" value="$image"/>
  <PolygonLabels name="label" toName="image"/>
</View>
`;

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
  "Label",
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
    offset += lines[i]!.length + 1;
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
        line: Number.parseInt(match[1]!, 10) || 1,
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

function findTagOpenPosition(text: string, tagName: string, occurrence = 0): number {
  const re = new RegExp(`<${tagName}(\\s|>|/)`, "gi");
  let match: RegExpExecArray | null;
  let count = 0;
  while ((match = re.exec(text)) !== null) {
    if (count === occurrence) return match.index;
    count++;
  }
  return 0;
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
  const tagOccurrence = new Map<string, number>();
  for (let i = 0; i < elements.length; i++) {
    const el = elements.item(i);
    if (!el) continue;
    const name = el.localName;
    if (!name || KNOWN_LS_TAGS.has(name)) continue;

    const occurrence = tagOccurrence.get(name) ?? 0;
    tagOccurrence.set(name, occurrence + 1);
    const from = findTagOpenPosition(text, name, occurrence);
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

/**
 * 尝试用最小改动修复模板 XML 语法错误
 * 返回修复后的 XML，若无法修复则返回 null
 */
export function tryRepairProjectTemplateXml(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  let repaired = trimmed;

  // 确保有 <View> 根元素开头
  if (!repaired.startsWith("<View")) {
    repaired = "<View>\n" + repaired;
  }

  // 确以 </View> 结尾
  if (!repaired.endsWith("</View>")) {
    repaired = repaired + "\n</View>";
  }

  // 检查修复后是否还有错误
  if (!getFirstProjectTemplateXmlError(repaired)) {
    return repaired;
  }

  // 尝试闭合未闭合的标签
  const selfClosingTags = ["Image", "Header", "Text", "HyperText", "Audio", "Video", "TimeSeries", "Table", "Paragraphs"];
  for (const tag of selfClosingTags) {
    const openRegex = new RegExp(`<${tag}(\\s[^>]*)?>`, "g");
    const closeTag = `</${tag}>`;
    let match;
    while ((match = openRegex.exec(repaired)) !== null) {
      if (!match[0].endsWith("/>") && !repaired.includes(closeTag)) {
        // 将未闭合的自闭合标签改为自闭合形式
        repaired = repaired.replace(match[0], match[0].replace(/>$/, "/>"));
      }
    }
  }

  // 再次检查
  if (!getFirstProjectTemplateXmlError(repaired)) {
    return repaired;
  }

  return null;
}

export interface ParsedProjectTemplate {
  title: string;
  labels: Array<{ value: string; background: string }>;
  labels_name: string;
  image_name: string;
  image_value: string;
}

const LABEL_VALUE_TAGS = new Set([
  "Label",
  "PolygonLabel",
  "RectangleLabel",
  "BrushLabel",
  "EllipseLabel",
  "KeyPointLabel",
  "Choice",
]);

function localName(tag: string): string {
  return tag.includes("}") ? tag.split("}").pop()! : tag;
}

/** 客户端解析 Label Studio 模板 XML（与后端 preview 解析对齐） */
export function parseProjectTemplateXml(xmlText: string): ParsedProjectTemplate | null {
  if (!xmlText.trim()) return null;
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  if (doc.querySelector("parsererror")) return null;

  let title = "标注预览";
  const labels: Array<{ value: string; background: string }> = [];
  let image_name = "image";
  let image_value = "$image";
  let labels_name = "label";

  for (const elem of doc.getElementsByTagName("*")) {
    const tag = localName(elem.tagName);
    if (tag === "Header") {
      const headerVal = elem.getAttribute("value") ?? "";
      if (headerVal) title = headerVal;
    }
    if (
      tag === "PolygonLabels" ||
      tag === "RectangleLabels" ||
      tag === "BrushLabels" ||
      tag === "EllipseLabels" ||
      tag === "KeyPointLabels" ||
      tag === "Choices"
    ) {
      const name = elem.getAttribute("name") ?? "";
      if (name) {
        labels_name = name;
        if (title === "标注预览") title = `配置 ${name}`;
      }
    }
    if (LABEL_VALUE_TAGS.has(tag)) {
      const value = elem.getAttribute("value") ?? "";
      const bg = elem.getAttribute("background") ?? elem.getAttribute("color") ?? "#3b82f6";
      if (value) labels.push({ value, background: bg });
    }
    if (tag === "Image") {
      image_name = elem.getAttribute("name") ?? image_name;
      image_value = elem.getAttribute("value") ?? image_value;
    }
  }

  return { title, labels, labels_name, image_name, image_value };
}

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

function formatProjectTemplateElement(el: Element, depth: number): string {
  const indent = "  ".repeat(depth);
  const tag = localName(el.tagName);

  const attrs: string[] = [];
  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes.item(i);
    if (!attr || attr.name.startsWith("xmlns")) continue;
    attrs.push(`${attr.name}="${escapeXmlAttr(attr.value)}"`);
  }
  const attrStr = attrs.length ? ` ${attrs.join(" ")}` : "";

  const childElements = Array.from(el.children);
  if (childElements.length === 0) {
    return `${indent}<${tag}${attrStr}/>`;
  }

  const inner = childElements.map((child) => formatProjectTemplateElement(child, depth + 1)).join("\n");
  return `${indent}<${tag}${attrStr}>\n${inner}\n${indent}</${tag}>`;
}

/** 将模板 XML 格式化为缩进结构，不保留空行 */
export function formatProjectTemplateXml(xmlText: string): string {
  if (!xmlText.trim()) return xmlText;

  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  if (doc.querySelector("parsererror")) return xmlText;

  const root = doc.documentElement;
  if (!root) return xmlText;

  return `${formatProjectTemplateElement(root, 0)}\n`;
}

const LABELS_CONTAINER_TAGS = new Set([
  "PolygonLabels",
  "RectangleLabels",
  "BrushLabels",
  "EllipseLabels",
  "KeyPointLabels",
  "Choices",
]);

const ADD_LABEL_COLORS = ["blue", "red", "green", "orange", "purple", "#14b8a6", "#f59e0b"];

function labelChildTagForContainer(container: Element): string {
  const existingChild = Array.from(container.children).find((child) =>
    LABEL_VALUE_TAGS.has(localName(child.tagName)),
  );
  if (existingChild) return localName(existingChild.tagName);
  if (localName(container.tagName) === "Choices") return "Choice";
  return "Label";
}

function uniqueLabelValue(existing: Set<string>, preferred?: string): string {
  if (preferred && !existing.has(preferred)) return preferred;
  // 默认标签使用从 0 开始的数字（0、1、2…），与检测类别的惯例一致。
  let n = 0;
  while (existing.has(String(n))) n += 1;
  return String(n);
}

/** 向模板 XML 的 Labels 容器中追加一个标签 */
export function addLabelToTemplateXml(
  xmlText: string,
  options?: { value?: string; background?: string },
): string {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  if (doc.querySelector("parsererror")) return xmlText;

  let container: Element | null = null;
  for (const elem of doc.getElementsByTagName("*")) {
    if (LABELS_CONTAINER_TAGS.has(localName(elem.tagName))) {
      container = elem;
      break;
    }
  }

  const root = doc.documentElement;
  if (!root) return xmlText;

  if (!container) {
    let imageName = "image";
    for (const elem of doc.getElementsByTagName("*")) {
      if (localName(elem.tagName) === "Image") {
        imageName = elem.getAttribute("name") ?? imageName;
        break;
      }
    }
    container = doc.createElement("PolygonLabels");
    container.setAttribute("name", "label");
    container.setAttribute("toName", imageName);
    root.appendChild(container);
  }

  const existing = new Set<string>();
  for (const elem of doc.getElementsByTagName("*")) {
    if (!LABEL_VALUE_TAGS.has(localName(elem.tagName))) continue;
    const value = elem.getAttribute("value");
    if (value) existing.add(value);
  }

  const value = uniqueLabelValue(existing, options?.value);
  const background =
    options?.background ?? ADD_LABEL_COLORS[existing.size % ADD_LABEL_COLORS.length];

  const labelElem = doc.createElement(labelChildTagForContainer(container));
  labelElem.setAttribute("value", value);
  labelElem.setAttribute("background", background!);
  container.appendChild(labelElem);

  return formatProjectTemplateXml(new XMLSerializer().serializeToString(root));
}

/** 从模板 XML 中移除指定 value 的标签（可通过编辑器撤销恢复） */
export function removeLabelFromTemplateXml(xmlText: string, labelValue: string): string {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  if (doc.querySelector("parsererror")) return xmlText;

  const toRemove: Element[] = [];
  for (const elem of doc.getElementsByTagName("*")) {
    if (!LABEL_VALUE_TAGS.has(localName(elem.tagName))) continue;
    if (elem.getAttribute("value") === labelValue) toRemove.push(elem);
  }
  for (const elem of toRemove) elem.parentNode?.removeChild(elem);

  const root = doc.documentElement;
  if (!root) return xmlText;
  return formatProjectTemplateXml(new XMLSerializer().serializeToString(root));
}

import { formatProjectTemplateXml } from "@/lib/projectTemplateXml";
import type { CopilotMessageItem, CopilotSessionDetail } from "@/types/api";

export const TEMPLATE_COPILOT_GOAL = "标注模板构建";

/** 行内 Copilot 快捷建议（提交后写入 Agent 会话） */
export const TEMPLATE_INLINE_SUGGESTIONS: ReadonlyArray<{
  id: string;
  label: string;
  prompt: string;
}> = [
    {
      id: "bbox",
      label: "矩形框标注",
      prompt: "添加 RectangleLabels 矩形框标注，包含 Image 和至少一个 Class 标签",
    },
    {
      id: "polygon",
      label: "多边形分割",
      prompt: "添加 PolygonLabels 多边形标注，包含 Image 和分割类别标签",
    },
    {
      id: "choices",
      label: "单选分类",
      prompt: "添加 Image 与 Choices 单选分类控件",
    },
    {
      id: "keypoint",
      label: "关键点",
      prompt: "添加 KeyPointLabels 关键点标注配置",
    },
  ];

export function templateCopilotSessionStorageKey(
  workspaceSlug?: string,
  projectSlug?: string,
): string {
  return `wave:template-copilot:${workspaceSlug ?? "_"}:${projectSlug ?? "_"}`;
}

export function buildTemplateCopilotUserMessage(prompt: string, currentXml: string): string {
  const xmlSnippet = currentXml.trim().slice(0, 6000);
  return [
    "【标注模板 XML · 行内 Copilot】",
    prompt,
    "",
    "当前模板 XML：",
    "```xml",
    xmlSnippet || "(空)",
    "```",
    "",
    "请返回更新后的 Label Studio 配置 XML。若输出代码，请用 ```xml 代码块包裹。",
  ].join("\n");
}

export function extractTemplateXmlFromText(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const fenced = trimmed.match(/```(?:xml)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]?.includes("<View")) {
    return normalizeTemplateXml(fenced[1].trim());
  }

  const viewStart = trimmed.indexOf("<View");
  const viewEnd = trimmed.lastIndexOf("</View>");
  if (viewStart >= 0 && viewEnd > viewStart) {
    return normalizeTemplateXml(trimmed.slice(viewStart, viewEnd + "</View>".length));
  }

  return null;
}

function normalizeTemplateXml(xml: string): string {
  const formatted = formatProjectTemplateXml(xml);
  return formatted.endsWith("\n") ? formatted : `${formatted}\n`;
}

/** Copilot 未返回可解析 XML 时的本地占位生成 */
export function fallbackTemplateXmlFromPrompt(prompt: string): string {
  return normalizeTemplateXml(
    `<View>
  <Image name="image" value="$image"/>
  <PolygonLabels name="label" toName="image">
    <!-- WAVE Copilot: ${prompt.slice(0, 80).replace(/-->/g, "")} -->
    <Label value="Class" background="blue"/>
  </PolygonLabels>
</View>`,
  );
}

export function lastAssistantMessageText(session: CopilotSessionDetail | null): string {
  if (!session?.messages.length) return "";
  for (let i = session.messages.length - 1; i >= 0; i--) {
    const msg = session.messages[i]!;
    if (msg.role === "assistant") {
      const text = msg.content?.text;
      return typeof text === "string" ? text : "";
    }
  }
  return "";
}

export function copilotMessagesToSimple(
  messages: CopilotMessageItem[],
): Array<{ id: string; role: "user" | "assistant"; text: string }> {
  return messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      id: m.id,
      role: m.role as "user" | "assistant",
      text: typeof m.content?.text === "string" ? m.content.text : "",
    }))
    .filter((m) => m.text.trim().length > 0);
}

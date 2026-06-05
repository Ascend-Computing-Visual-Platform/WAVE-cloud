import { describe, expect, it } from "vitest";
import {
  buildTemplateCopilotUserMessage,
  copilotMessagesToSimple,
  extractTemplateXmlFromText,
  fallbackTemplateXmlFromPrompt,
  lastAssistantMessageText,
  templateCopilotSessionStorageKey,
  TEMPLATE_INLINE_SUGGESTIONS,
} from "@/lib/templateCopilot";

describe("templateCopilot", () => {
  it("buildTemplateCopilotUserMessage includes prompt and current xml", () => {
    const msg = buildTemplateCopilotUserMessage("添加标签", "<View></View>");
    expect(msg).toContain("添加标签");
    expect(msg).toContain("<View></View>");
  });

  it("extractTemplateXmlFromText parses fenced xml", () => {
    const xml = extractTemplateXmlFromText('说明\n```xml\n<View>\n  <Image name="image" value="$image"/>\n</View>\n```');
    expect(xml).toContain("<View>");
    expect(xml).toContain("<Image");
  });

  it("fallbackTemplateXmlFromPrompt returns valid view", () => {
    const xml = fallbackTemplateXmlFromPrompt("test");
    expect(xml).toContain("<View>");
    expect(xml).toContain("<Label");
  });

  it("TEMPLATE_INLINE_SUGGESTIONS has agent prompts", () => {
    expect(TEMPLATE_INLINE_SUGGESTIONS.length).toBeGreaterThan(0);
    expect(TEMPLATE_INLINE_SUGGESTIONS[0]?.prompt.length).toBeGreaterThan(0);
  });

  it("templateCopilotSessionStorageKey scopes by workspace and project", () => {
    expect(templateCopilotSessionStorageKey("ws1", "proj1")).toBe(
      "wave:template-copilot:ws1:proj1",
    );
  });

  it("lastAssistantMessageText returns latest assistant text", () => {
    const text = lastAssistantMessageText({
      id: "s1",
      goal_text: "",
      status: "completed",
      graph_thread_id: "t1",
      pipeline_config: {},
      messages: [
        { id: "m1", role: "user", content: { text: "hi" }, created_at: "" },
        { id: "m2", role: "assistant", content: { text: "hello" }, created_at: "" },
      ],
    });
    expect(text).toBe("hello");
  });

  it("copilotMessagesToSimple filters empty messages", () => {
    const rows = copilotMessagesToSimple([
      { id: "1", role: "user", content: { text: "  " }, created_at: "" },
      { id: "2", role: "assistant", content: { text: "ok" }, created_at: "" },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.text).toBe("ok");
  });
});

import { describe, expect, it } from "vitest";
import {
  buildTemplateCopilotUserMessage,
  extractTemplateXmlFromText,
  fallbackTemplateXmlFromPrompt,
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
});

import { describe, expect, it } from "vitest";
import { formatTemplateEditorValue } from "@/lib/formatTemplateEditorValue";

describe("formatTemplateEditorValue", () => {
  it("formats valid XML without blank lines", () => {
    const messy = `<View>


  <Image name="image" value="$image"/>
</View>`;
    const result = formatTemplateEditorValue(messy, "xml");
    expect(result).not.toBeNull();
    expect(result).not.toMatch(/\n\s*\n/);
    expect(result).toContain("<View>");
  });

  it("returns null for invalid XML", () => {
    expect(formatTemplateEditorValue("<View><", "xml")).toBeNull();
  });

  it("formats valid JSON with 2-space indent", () => {
    const messy = '{"image":"$image","text":"hi"}';
    const result = formatTemplateEditorValue(messy, "json");
    expect(result).toBe('{\n  "image": "$image",\n  "text": "hi"\n}\n');
  });

  it("returns null for invalid JSON", () => {
    expect(formatTemplateEditorValue("{", "json")).toBeNull();
  });
});

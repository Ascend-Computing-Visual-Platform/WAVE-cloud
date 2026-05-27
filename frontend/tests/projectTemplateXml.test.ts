import { describe, expect, it } from "vitest";
import { addLabelToTemplateXml, formatProjectTemplateXml, removeLabelFromTemplateXml } from "@/lib/projectTemplateXml";

const SAMPLE_XML = `<View>
  <Image name="image" value="$image"/>

  <PolygonLabels name="label" toName="image">
    <Label value="Airbus" background="blue"/>
    <Label value="Boeing" background="red"/>
  </PolygonLabels>
</View>`;

describe("projectTemplateXml", () => {
  it("removeLabelFromTemplateXml reformats without blank lines", () => {
    const result = removeLabelFromTemplateXml(SAMPLE_XML, "Airbus");
    expect(result).not.toMatch(/\n\s*\n/);
    expect(result).toContain('<Label value="Boeing" background="red"/>');
    expect(result).not.toContain("Airbus");
  });

  it("removeLabelFromTemplateXml allows removing the last label", () => {
    const oneLabel = `<View>
  <Image name="image" value="$image"/>
  <PolygonLabels name="label" toName="image">
    <Label value="Airbus" background="blue"/>
  </PolygonLabels>
</View>`;
    const result = removeLabelFromTemplateXml(oneLabel, "Airbus");
    expect(result).not.toMatch(/\n\s*\n/);
    expect(result).not.toContain("<Label");
    expect(result).toContain('<PolygonLabels name="label" toName="image"/>');
  });

  it("formatProjectTemplateXml collapses empty lines", () => {
    const result = formatProjectTemplateXml(SAMPLE_XML);
    expect(result).not.toMatch(/\n\s*\n/);
    expect(result.startsWith("<View>\n")).toBe(true);
  });

  it("addLabelToTemplateXml appends to self-closing PolygonLabels", () => {
    const emptyLabels = `<View>
  <Image name="image" value="$image"/>
  <PolygonLabels name="label" toName="image"/>
</View>`;
    const result = addLabelToTemplateXml(emptyLabels);
    expect(result).toContain('<Label value="Label 1" background="blue"/>');
    expect(result).not.toMatch(/\n\s*\n/);
  });

  it("addLabelToTemplateXml creates PolygonLabels when missing", () => {
    const noContainer = `<View>
  <Image name="image" value="$image"/>
</View>`;
    const result = addLabelToTemplateXml(noContainer);
    expect(result).toContain("<PolygonLabels");
    expect(result).toContain('<Label value="Label 1"');
  });
});

import { describe, expect, it } from "vitest";
import { m3Grid } from "@/lib/m3DataGridClasses";

describe("m3DataGridClasses", () => {
  it("exports m3Grid object with expected keys", () => {
    expect(m3Grid).toHaveProperty("root");
    expect(m3Grid).toHaveProperty("main");
    expect(m3Grid).toHaveProperty("columnHeaders");
    expect(m3Grid).toHaveProperty("columnHeader");
    expect(m3Grid).toHaveProperty("row");
    expect(m3Grid).toHaveProperty("cell");
    expect(m3Grid).toHaveProperty("footer");
    expect(m3Grid).toHaveProperty("overlay");
    expect(m3Grid).toHaveProperty("empty");
  });

  it("m3Grid.root contains required layout classes", () => {
    expect(m3Grid.root).toContain("flex");
    expect(m3Grid.root).toContain("overflow-hidden");
    expect(m3Grid.root).toContain("rounded-");
    expect(m3Grid.root).toContain("border");
    expect(m3Grid.root).toContain("bg-card");
    expect(m3Grid.root).toContain("shadow-none");
  });
});

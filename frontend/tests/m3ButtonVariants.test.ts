import { describe, expect, it } from "vitest";
import {
  m3ButtonControlShellClassName,
  m3ButtonInteractiveClassName,
  m3ButtonOutlinedClassName,
  m3ButtonVariants,
  m3OutlinedButtonClassName,
  m3ToolbarControlClassName,
} from "@/components/ui/m3-button/m3-button-variants";

describe("m3-button-variants", () => {
  it("is a function (CVA result)", () => {
    expect(typeof m3ButtonVariants).toBe("function");
  });

  it("generates className with default variants", () => {
    const className = m3ButtonVariants();
    expect(className).toContain("inline-flex");
    expect(className).toContain("items-center");
    expect(className).toContain("shadow-none");
  });

  it("generates className for outlined and filled variants", () => {
    expect(m3ButtonVariants({ variant: "outlined" })).toContain("bg-background");
    expect(m3ButtonVariants({ variant: "filled" })).toContain("bg-primary");
    expect(m3ButtonVariants({ shape: "pill" })).toContain("rounded-full");
  });

  it("m3ButtonInteractiveClassName contains focus and disabled styles", () => {
    expect(m3ButtonInteractiveClassName).toContain("cursor-pointer");
    expect(m3ButtonInteractiveClassName).toContain("focus-visible:border-primary");
    expect(m3ButtonInteractiveClassName).toContain("disabled:pointer-events-none");
  });

  it("shell and deprecated aliases stay aligned", () => {
    expect(m3ButtonControlShellClassName).toBe(m3ButtonOutlinedClassName);
    expect(m3OutlinedButtonClassName).toBe(m3ButtonOutlinedClassName);
    expect(m3ToolbarControlClassName).toBe(m3ButtonControlShellClassName);
  });
});

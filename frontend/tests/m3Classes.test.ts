import { describe, expect, it } from "vitest";
import {
  m3,
  m3Grid,
  m3ButtonVariants,
  m3ButtonInteractiveClassName,
  m3ButtonOutlinedClassName,
  m3ButtonControlShellClassName,
  m3OutlinedButtonClassName,
  m3ToolbarControlClassName,
  m3SelectTriggerClassName,
  m3SelectContentClassName,
  m3SelectItemClassName,
  m3SelectTriggerCompactClassName,
  m3SelectChevronClassName,
  m3SegmentedTrackClassName,
  m3SegmentedItemClassName,
  m3SegmentedItemActiveClassName,
  m3ToolbarInputClassName,
  m3InputClassName,
  m3OutlinedInputClassName,
} from "@/lib/m3Classes";

describe("m3Classes", () => {
  describe("m3 surface & typography", () => {
    it("exports m3 object with expected keys", () => {
      expect(m3).toHaveProperty("outline");
      expect(m3).toHaveProperty("card");
      expect(m3).toHaveProperty("panel");
      expect(m3).toHaveProperty("surfaceHigh");
      expect(m3).toHaveProperty("surfaceHighest");
      expect(m3).toHaveProperty("titleLg");
      expect(m3).toHaveProperty("titleMd");
      expect(m3).toHaveProperty("titleSm");
      expect(m3).toHaveProperty("fieldLabel");
      expect(m3).toHaveProperty("label");
      expect(m3).toHaveProperty("body");
      expect(m3).toHaveProperty("bodyEmphasis");
      expect(m3).toHaveProperty("link");
    });

    it("m3 values are non-empty strings", () => {
      Object.values(m3).forEach((value) => {
        expect(typeof value).toBe("string");
        expect(value.length).toBeGreaterThan(0);
      });
    });
  });

  describe("m3Grid DataGrid styles", () => {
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

  describe("m3ButtonVariants", () => {
    it("is a function (CVA result)", () => {
      expect(typeof m3ButtonVariants).toBe("function");
    });

    it("generates className with default variants", () => {
      const className = m3ButtonVariants();
      expect(className).toContain("inline-flex");
      expect(className).toContain("items-center");
      expect(className).toContain("shadow-none");
    });

    it("generates className for outlined variant", () => {
      const className = m3ButtonVariants({ variant: "outlined" });
      expect(className).toContain("border");
      expect(className).toContain("bg-background");
    });

    it("generates className for filled variant", () => {
      const className = m3ButtonVariants({ variant: "filled" });
      expect(className).toContain("bg-primary");
      expect(className).toContain("text-primary-foreground");
    });

    it("generates className for pill shape", () => {
      const className = m3ButtonVariants({ shape: "pill" });
      expect(className).toContain("rounded-full");
    });
  });

  describe("m3ButtonInteractiveClassName", () => {
    it("contains cursor-pointer and transition classes", () => {
      expect(m3ButtonInteractiveClassName).toContain("cursor-pointer");
      expect(m3ButtonInteractiveClassName).toContain("transition-colors");
      expect(m3ButtonInteractiveClassName).toContain("outline-none");
    });

    it("contains focus-visible styles", () => {
      expect(m3ButtonInteractiveClassName).toContain("focus-visible:border-primary");
      expect(m3ButtonInteractiveClassName).toContain("focus-visible:ring-2");
    });

    it("contains disabled styles", () => {
      expect(m3ButtonInteractiveClassName).toContain("disabled:pointer-events-none");
      expect(m3ButtonInteractiveClassName).toContain("disabled:opacity-50");
    });
  });

  describe("m3ButtonOutlinedClassName", () => {
    it("is a non-empty string", () => {
      expect(typeof m3ButtonOutlinedClassName).toBe("string");
      expect(m3ButtonOutlinedClassName.length).toBeGreaterThan(0);
    });
  });

  describe("m3ButtonControlShellClassName", () => {
    it("equals m3ButtonOutlinedClassName", () => {
      expect(m3ButtonControlShellClassName).toBe(m3ButtonOutlinedClassName);
    });
  });

  describe("deprecated aliases", () => {
    it("m3OutlinedButtonClassName equals m3ButtonOutlinedClassName", () => {
      expect(m3OutlinedButtonClassName).toBe(m3ButtonOutlinedClassName);
    });

    it("m3ToolbarControlClassName equals m3ButtonControlShellClassName", () => {
      expect(m3ToolbarControlClassName).toBe(m3ButtonControlShellClassName);
    });
  });

  describe("m3Select styles", () => {
    it("m3SelectTriggerClassName is a non-empty string", () => {
      expect(typeof m3SelectTriggerClassName).toBe("string");
      expect(m3SelectTriggerClassName.length).toBeGreaterThan(0);
    });

    it("m3SelectTriggerClassName contains justify-between", () => {
      expect(m3SelectTriggerClassName).toContain("justify-between");
    });

    it("m3SelectContentClassName contains rounded and border", () => {
      expect(m3SelectContentClassName).toContain("rounded-");
      expect(m3SelectContentClassName).toContain("border");
      expect(m3SelectContentClassName).toContain("bg-card");
    });

    it("m3SelectItemClassName contains cursor-pointer", () => {
      expect(m3SelectItemClassName).toContain("cursor-pointer");
      expect(m3SelectItemClassName).toContain("rounded-");
    });

    it("m3SelectTriggerCompactClassName contains h-7", () => {
      expect(m3SelectTriggerCompactClassName).toContain("h-7");
      expect(m3SelectTriggerCompactClassName).toContain("text-xs");
    });

    it("m3SelectChevronClassName is Font Awesome icon class", () => {
      expect(m3SelectChevronClassName).toContain("far");
      expect(m3SelectChevronClassName).toContain("fa-chevron-down");
    });
  });

  describe("m3Segmented styles", () => {
    it("m3SegmentedTrackClassName contains inline-flex and rounded-full", () => {
      expect(m3SegmentedTrackClassName).toContain("inline-flex");
      expect(m3SegmentedTrackClassName).toContain("rounded-");
    });

    it("m3SegmentedItemClassName contains rounded-full", () => {
      expect(m3SegmentedItemClassName).toContain("rounded-");
      expect(m3SegmentedItemClassName).toContain("text-xs");
    });

    it("m3SegmentedItemActiveClassName contains bg-secondary", () => {
      expect(m3SegmentedItemActiveClassName).toContain("bg-secondary");
      expect(m3SegmentedItemActiveClassName).toContain("text-secondary-foreground");
    });
  });

  describe("m3ToolbarInputClassName", () => {
    it("is a non-empty string", () => {
      expect(typeof m3ToolbarInputClassName).toBe("string");
      expect(m3ToolbarInputClassName.length).toBeGreaterThan(0);
    });

    it("contains h-9 and border classes", () => {
      expect(m3ToolbarInputClassName).toContain("h-9");
      expect(m3ToolbarInputClassName).toContain("border");
      expect(m3ToolbarInputClassName).toContain("bg-background");
    });

    it("contains focus-visible styles", () => {
      expect(m3ToolbarInputClassName).toContain("focus-visible:border-primary");
    });
  });

  describe("m3InputClassName re-exports", () => {
    it("m3InputClassName is a non-empty string", () => {
      expect(typeof m3InputClassName).toBe("string");
      expect(m3InputClassName.length).toBeGreaterThan(0);
    });

    it("m3OutlinedInputClassName equals m3InputClassName", () => {
      expect(m3OutlinedInputClassName).toBe(m3InputClassName);
    });
  });
});

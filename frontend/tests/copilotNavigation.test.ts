import { describe, expect, it } from "vitest";
import { isAllowedCopilotNavigation } from "@/lib/copilotNavigation";

describe("isAllowedCopilotNavigation", () => {
  it("allows only known Copilot and project subroutes", () => {
    expect(isAllowedCopilotNavigation("/copilot")).toBe(true);
    expect(isAllowedCopilotNavigation("/projects/helmet-01/annotate")).toBe(true);
    expect(isAllowedCopilotNavigation("/projects/helmet-01/upload")).toBe(true);
    expect(isAllowedCopilotNavigation("/projects/helmet-01/dataset")).toBe(true);
  });

  it.each([
    "https://example.com",
    "javascript:alert(1)",
    "//example.com",
    "/api/copilot/sessions",
    "/projects/helmet/../admin",
    "/projects/helmet/%2e%2e/admin",
    "/projects/%E0%A4%A/annotate",
    "/projects/helmet/settings",
  ])("rejects unsafe or unknown navigation %s", (path) => {
    expect(isAllowedCopilotNavigation(path)).toBe(false);
  });
});

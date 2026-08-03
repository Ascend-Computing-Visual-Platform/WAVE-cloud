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
    "/projects/%252e%252e/annotate",
    "/projects/%252E%252E/annotate",
    "/projects/helmet/%252f/annotate",
    "/projects/foo%5cbar/annotate",
    "/projects/foo%255cbar/annotate",
    "/projects/foo\\bar/annotate",
    "/projects/foo?x/annotate",
    "/projects/foo%3Fx/annotate",
    "/projects/foo#x/annotate",
    "/projects/foo%23x/annotate",
    "/projects/foo\u0000bar/annotate",
    "/projects/foo%0Abar/annotate",
    "/projects/-helmet/annotate",
    "/projects/helmet!/annotate",
    "/projects/%E0%A4%A/annotate",
    "/projects/helmet/settings",
  ])("rejects unsafe or unknown navigation %s", (path) => {
    expect(isAllowedCopilotNavigation(path)).toBe(false);
  });
});

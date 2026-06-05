import { describe, expect, it } from "vitest";
import { isPathPrefixActive } from "@/components/shell/isPathPrefixActive";
import { pathnameHasSecondarySidebar } from "@/stores/shellNavStore";

describe("shellNavPath", () => {
  it("isPathPrefixActive matches exact and nested paths", () => {
    expect(isPathPrefixActive("/deploy", ["/deploy"])).toBe(true);
    expect(isPathPrefixActive("/deploy/overview", ["/deploy"])).toBe(true);
    expect(isPathPrefixActive("/projects", ["/deploy"])).toBe(false);
  });

  it("pathnameHasSecondarySidebar detects project and settings routes", () => {
    expect(pathnameHasSecondarySidebar("/projects/foo/dataset")).toBe(true);
    expect(pathnameHasSecondarySidebar("/workspace-settings/plan")).toBe(true);
    expect(pathnameHasSecondarySidebar("/home")).toBe(false);
  });
});

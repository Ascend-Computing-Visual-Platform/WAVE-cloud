import { describe, expect, it } from "vitest";
import { displayMemberRole } from "@/pages/WorkspaceSettings/membersConstants";

describe("membersConstants", () => {
  it("displayMemberRole maps owner and admin to Admin", () => {
    expect(displayMemberRole("owner")).toBe("Admin");
    expect(displayMemberRole("admin")).toBe("Admin");
  });

  it("displayMemberRole capitalizes other roles", () => {
    expect(displayMemberRole("member")).toBe("Member");
    expect(displayMemberRole("viewer")).toBe("Viewer");
  });
});

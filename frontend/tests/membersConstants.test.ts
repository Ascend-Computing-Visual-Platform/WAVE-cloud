import { describe, expect, it } from "vitest";
import { displayMemberRole } from "@/pages/WorkspaceSettings/membersConstants";

describe("membersConstants", () => {
  it("displayMemberRole maps owner and admin", () => {
    expect(displayMemberRole("owner")).toBe("所有者");
    expect(displayMemberRole("admin")).toBe("管理员");
  });

  it("displayMemberRole maps other roles to Chinese labels", () => {
    expect(displayMemberRole("member")).toBe("成员");
    expect(displayMemberRole("viewer")).toBe("查看者");
  });
});

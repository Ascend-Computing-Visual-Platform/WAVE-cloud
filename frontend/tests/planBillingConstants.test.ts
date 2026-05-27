import { describe, expect, it } from "vitest";
import { planDescription } from "@/pages/WorkspaceSettings/planBillingConstants";

describe("planBillingConstants", () => {
  it("planDescription matches plan name patterns", () => {
    expect(planDescription("Public Plan")).toMatch(/personal/i);
    expect(planDescription("Free")).toMatch(/Free tier/i);
    expect(planDescription("Enterprise")).toMatch(/billing preferences/i);
  });
});

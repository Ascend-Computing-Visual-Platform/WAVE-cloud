import { describe, expect, it } from "vitest";
import { planDescriptionKey } from "@/pages/WorkspaceSettings/planBillingConstants";

describe("planBillingConstants", () => {
  it("planDescriptionKey matches plan name patterns", () => {
    expect(planDescriptionKey("Public Plan")).toBe("planDescPublic");
    expect(planDescriptionKey("Free")).toBe("planDescFree");
    expect(planDescriptionKey("Enterprise")).toBe("planDescDefault");
  });
});

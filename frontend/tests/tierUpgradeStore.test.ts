import { describe, expect, it, vi } from "vitest";
import {
  notifyTierRequired,
  registerTierUpgradeListener,
  type TierRequiredPayload,
} from "@/lib/tierUpgradeStore";

const sample: TierRequiredPayload = {
  required: "business",
  current: "standard",
  upgrade_url: "/workspace-settings/plan?upgrade=business",
};

describe("tierUpgradeStore", () => {
  it("dispatches payload to registered listener", () => {
    const listener = vi.fn();
    registerTierUpgradeListener(listener);
    notifyTierRequired(sample);
    expect(listener).toHaveBeenCalledWith(sample);
    registerTierUpgradeListener(null);
  });

  it("does nothing when listener is null", () => {
    registerTierUpgradeListener(null);
    expect(() => notifyTierRequired(sample)).not.toThrow();
  });

  it("replaces listener when re-registered", () => {
    const first = vi.fn();
    const second = vi.fn();
    registerTierUpgradeListener(first);
    registerTierUpgradeListener(second);
    notifyTierRequired(sample);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(sample);
    registerTierUpgradeListener(null);
  });
});

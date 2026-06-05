import { describe, expect, it } from "vitest";
import {
  motionDialogContent,
  motionEnterFromBottom,
  motionFadeClass,
  motionOverlayBackdrop,
  motionSlideClass,
} from "@/components/ui/motion/motion-presets";
import {
  motionDialogContent as libDialogContent,
  motionEnterFromBottom as libEnterFromBottom,
  motionOverlayBackdrop as libOverlayBackdrop,
} from "@/lib/motionClasses";

describe("motion-presets", () => {
  it("re-exports overlay class constants from lib/motionClasses", () => {
    expect(motionOverlayBackdrop).toBe(libOverlayBackdrop);
    expect(motionDialogContent).toBe(libDialogContent);
    expect(motionEnterFromBottom).toBe(libEnterFromBottom);
  });

  it("generates fade and slide utility classes", () => {
    expect(motionFadeClass("short")).toContain("fade-in-0");
    expect(motionFadeClass("short")).toContain("duration-200");
    expect(motionSlideClass("bottom", "medium")).toContain("motion-enter-from-bottom");
    expect(motionSlideClass("left", "medium")).toContain("motion-enter-from-left");
  });
});

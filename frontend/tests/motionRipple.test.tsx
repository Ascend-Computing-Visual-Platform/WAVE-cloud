import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("framer-motion", async () => {
  const actual = await vi.importActual<typeof import("framer-motion")>("framer-motion");
  return {
    ...actual,
    useReducedMotion: vi.fn(() => false),
  };
});

import { Button } from "@/components/ui/button";
import { MotionRippleLayer } from "@/components/ui/motion/MotionRippleLayer";
import { useMotionRipple } from "@/components/ui/motion/useMotionRipple";

function RippleButton() {
  const { enabled, ripples, onPointerDown, color } = useMotionRipple({
    color: "var(--primary)",
  });

  return (
    <button
      type="button"
      className="relative overflow-hidden"
      onPointerDown={onPointerDown}
    >
      Click
      {enabled ? <MotionRippleLayer ripples={ripples} color={color} /> : null}
    </button>
  );
}

describe("MotionRipple", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("creates a ripple element on pointer down", () => {
    const { container } = render(<RippleButton />);

    const button = container.querySelector("button");
    expect(button).not.toBeNull();

    fireEvent.pointerDown(button!, { clientX: 12, clientY: 18, button: 0 });
    expect(container.querySelector(".motion-ripple")).toBeInTheDocument();
  });

  it("Button renders ripple layer by default", () => {
    const { container } = render(<Button type="button">Save</Button>);
    fireEvent.pointerDown(container.querySelector("button")!, {
      clientX: 20,
      clientY: 20,
      button: 0,
    });
    expect(container.querySelector(".motion-ripple")).toBeInTheDocument();
  });

  it("does not render ripple layer when reduced motion is preferred", async () => {
    const { useReducedMotion } = await import("framer-motion");
    vi.mocked(useReducedMotion).mockReturnValue(true);

    const { container } = render(<RippleButton />);
    expect(container.querySelector("[data-slot='motion-ripple']")).not.toBeInTheDocument();
  });
});

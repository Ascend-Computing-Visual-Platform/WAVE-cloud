import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeContext } from "@/lib/themeContext";
import { DemoVideoPage } from "@/pages/DemoVideo";

function demo(resolved: "light" | "dark" = "light") {
  return (
    <ThemeContext.Provider value={{ preference: resolved, resolved, setPreference: vi.fn() }}>
      <MemoryRouter><DemoVideoPage /></MemoryRouter>
    </ThemeContext.Provider>
  );
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("public demo playback", () => {
  it("defaults to the bandwidth-limited video and keeps the original available", () => {
    render(demo());
    const video = screen.getByLabelText("WAVE 答辩演示视频");
    expect(video).toHaveAttribute("src", "/media/wave-defense-demo-web-v1.mp4");
    expect(video).toHaveAttribute("preload", "metadata");
    expect(video).not.toHaveAttribute("autoplay");
    expect(screen.getByRole("link", { name: "查看原画视频" })).toHaveAttribute("href", "/media/wave-defense-demo.mp4");
  });

  it("renders just the active theme logo and updates it when the theme changes", () => {
    const { rerender } = render(demo());
    expect(screen.getAllByRole("img", { name: "WAVE" })).toHaveLength(1);
    expect(screen.getByRole("img", { name: "WAVE" })).toHaveAttribute("src", "/media/wave-logo-light-v1.webp");
    rerender(demo("dark"));
    expect(screen.getAllByRole("img", { name: "WAVE" })).toHaveLength(1);
    expect(screen.getByRole("img", { name: "WAVE" })).toHaveAttribute("src", "/media/wave-logo-dark-v1.webp");
  });

  it("lets viewers retry after a media error", () => {
    const load = vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
    render(demo());
    fireEvent.error(screen.getByLabelText("WAVE 答辩演示视频"));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重新加载" }));
    expect(load).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

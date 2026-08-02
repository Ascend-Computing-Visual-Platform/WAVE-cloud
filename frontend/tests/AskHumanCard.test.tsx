import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AskHumanCard } from "@/components/copilot/AskHumanCard";

describe("AskHumanCard", () => {
  it("renders descriptive recommended choices and returns the visible label", () => {
    const onAnswer = vi.fn();
    render(
      <AskHumanCard
        question="选择输入类型"
        options={[
          {
            label: "实时摄像头",
            value: "live_camera",
            description: "适合持续统计停留时长",
            recommended: true,
          },
          {
            label: "静态图片",
            value: "static_image",
            description: "只能统计区域占用",
          },
        ]}
        onAnswer={onAnswer}
      />,
    );

    expect(screen.getByText("推荐")).toBeInTheDocument();
    expect(screen.getByText("适合持续统计停留时长")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /实时摄像头/ }));
    expect(onAnswer).toHaveBeenCalledWith("实时摄像头");
  });
});

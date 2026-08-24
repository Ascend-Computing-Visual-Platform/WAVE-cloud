import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LabelClassesField } from "@/pages/Workflows/blocks/annotation/components/LabelClassesField";
import type { StepField } from "@/pages/Workflows/registry/types";

const field: StepField = {
  kind: "custom",
  name: "label_classes",
  label: "Label Classes",
  required: true,
  componentKey: "label_classes",
  placeholder: "person, car, dog",
};

describe("LabelClassesField", () => {
  it("writes typed classes to workflow state and normalizes them on blur", () => {
    const onChange = vi.fn();

    function Harness() {
      const [value, setValue] = useState("");
      return (
        <LabelClassesField
          field={field}
          value={value}
          onChange={(nextValue) => {
            onChange(nextValue);
            setValue(nextValue);
          }}
          onClear={vi.fn()}
        />
      );
    }

    render(<Harness />);

    const input = screen.getByRole("textbox", { name: "Label Classes" });
    fireEvent.change(input, { target: { value: "person, car, PERSON" } });

    expect(onChange).toHaveBeenLastCalledWith("person, car, PERSON");
    expect(screen.getByLabelText("Label Classes values").children).toHaveLength(2);

    fireEvent.blur(input);

    expect(onChange).toHaveBeenLastCalledWith("person, car");
    expect(input).toHaveValue("person, car");
  });
});

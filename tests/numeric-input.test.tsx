import { useState } from "react";
import { afterEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Numeric } from "../src/components/UI";

afterEach(cleanup);
function Height({ changed }: { changed: (n: number) => void }) {
  const [value, setValue] = useState(280);
  return (
    <>
      <Numeric
        label="Height"
        value={value}
        min={60}
        max={5000}
        onChange={(n) => {
          setValue(n);
          changed(n);
        }}
      />
      <button>Next</button>
    </>
  );
}
describe("Number field editing", () => {
  it("allows backspacing below the minimum, clearing, and typing before committing once with Enter", async () => {
    const user = userEvent.setup(),
      changed = vi.fn();
    render(<Height changed={changed} />);
    const input = screen.getByLabelText("Height");
    await user.click(input);
    await user.keyboard("{End}{Backspace}");
    expect(input).toHaveProperty("value", "28");
    expect(changed).not.toHaveBeenCalled();
    await user.clear(input);
    expect(input).toHaveProperty("value", "");
    await user.type(input, "420");
    expect(changed).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    expect(input).toHaveProperty("value", "420");
    expect(changed.mock.calls).toEqual([[420]]);
    await user.tab();
    expect(changed).toHaveBeenCalledTimes(1);
  });
  it("commits on Tab, clamps only after editing, and restores the previous value when left blank", async () => {
    const user = userEvent.setup(),
      changed = vi.fn();
    render(<Height changed={changed} />);
    const input = screen.getByLabelText("Height");
    await user.clear(input);
    await user.type(input, "4");
    expect(input).toHaveProperty("value", "4");
    expect(changed).not.toHaveBeenCalled();
    await user.tab();
    expect(input).toHaveProperty("value", "60");
    expect(changed.mock.calls).toEqual([[60]]);
    await user.clear(input);
    await user.tab();
    expect(input).toHaveProperty("value", "60");
    expect(changed).toHaveBeenCalledTimes(1);
    await user.clear(input);
    await user.type(input, "6000");
    expect(input).toHaveProperty("value", "6000");
    await user.tab();
    expect(input).toHaveProperty("value", "5000");
  });
  it("supports fractional values and Escape without leaking the key to the document editor", async () => {
    const user = userEvent.setup(),
      changed = vi.fn(),
      keys = vi.fn();
    render(
      <div onKeyDown={keys}>
        <Numeric
          label="Line height"
          value={1.6}
          min={1}
          max={3}
          onChange={changed}
        />
      </div>,
    );
    const input = screen.getByLabelText("Line height");
    await user.clear(input);
    await user.type(input, "1.25");
    await user.tab();
    expect(changed).toHaveBeenLastCalledWith(1.25);
    await user.clear(input);
    await user.type(input, "2.5");
    keys.mockClear();
    await user.keyboard("{Escape}");
    expect(input).toHaveProperty("value", "1.6");
    expect(keys).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledTimes(1);
  });
  it("reflects undo or pointer updates and does not retain a draft after the selected object changes", () => {
    const changed = vi.fn(),
      view = render(
        <Numeric
          key="a"
          label="Height"
          value={280}
          min={60}
          onChange={changed}
        />,
      );
    fireEvent.change(screen.getByLabelText("Height"), {
      target: { value: "2" },
    });
    view.rerender(
      <Numeric
        key="a"
        label="Height"
        value={400}
        min={60}
        onChange={changed}
      />,
    );
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "400");
    fireEvent.change(screen.getByLabelText("Height"), {
      target: { value: "" },
    });
    view.rerender(
      <Numeric
        key="b"
        label="Height"
        value={400}
        min={60}
        onChange={changed}
      />,
    );
    expect(screen.getByLabelText("Height")).toHaveProperty("value", "400");
    expect(changed).not.toHaveBeenCalled();
  });
});

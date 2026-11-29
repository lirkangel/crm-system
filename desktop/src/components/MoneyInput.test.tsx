import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { MoneyInput } from "./MoneyInput";

function Harness({ onValue }: { onValue: (n: number | null) => void }) {
  const [value, setValue] = useState<number | null>(null);
  return (
    <MoneyInput
      id="amount"
      aria-label="Amount"
      value={value}
      onChange={(n) => {
        setValue(n);
        onValue(n);
      }}
    />
  );
}

describe("MoneyInput", () => {
  it("MoneyInput_formats_as_typed", async () => {
    const seen: (number | null)[] = [];
    render(<Harness onValue={(n) => seen.push(n)} />);
    const input = screen.getByLabelText("Amount");

    await userEvent.type(input, "1500000");

    expect(input).toHaveValue("1.500.000");
    expect(seen[seen.length - 1]).toBe(1500000);

    await userEvent.clear(input);
    expect(input).toHaveValue("");
    expect(seen[seen.length - 1]).toBeNull();
  });

  it("MoneyInput_drops_zero_decimals_of_a_paste", async () => {
    const seen: (number | null)[] = [];
    render(<Harness onValue={(n) => seen.push(n)} />);
    const input = screen.getByLabelText("Amount");

    await userEvent.click(input);
    await userEvent.paste("VND 1,500,000.00");
    expect(input).toHaveValue("1.500.000");
    expect(seen[seen.length - 1]).toBe(1500000);

    await userEvent.clear(input);
    await userEvent.paste("1.500.000,00");
    expect(input).toHaveValue("1.500.000");
    expect(seen[seen.length - 1]).toBe(1500000);
  });

  it("MoneyInput_rejects_a_pasted_fractional_amount", async () => {
    const seen: (number | null)[] = [];
    render(<Harness onValue={(n) => seen.push(n)} />);
    const input = screen.getByLabelText("Amount");

    await userEvent.click(input);
    await userEvent.paste("1.500.000,50");
    expect(input).toHaveValue("1.500.000,50");
    expect(seen[seen.length - 1]).toBeNull();
  });

  it("MoneyInput_backspace_through_groups_is_not_read_as_decimals", async () => {
    const seen: (number | null)[] = [];
    render(<Harness onValue={(n) => seen.push(n)} />);
    const input = screen.getByLabelText("Amount");

    await userEvent.type(input, "1500000");
    await userEvent.type(input, "{Backspace}");
    expect(input).toHaveValue("150.000");
    expect(seen[seen.length - 1]).toBe(150000);
  });
});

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
});

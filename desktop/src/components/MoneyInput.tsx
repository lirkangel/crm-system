import * as React from "react";

import { Input } from "@/components/ui/input";
import { parseVnd } from "@/lib/format/money";

const grouping = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });

interface MoneyInputProps extends Omit<
  React.ComponentProps<"input">,
  "value" | "onChange" | "type"
> {
  value: number | null;
  onChange: (value: number | null) => void;
}

/** Whole-VND input that shows vi-VN grouping (1.000.000) as the user types. */
export function MoneyInput({ value, onChange, ...rest }: MoneyInputProps) {
  const [text, setText] = React.useState(value == null ? "" : grouping.format(value));

  // Adopt external value changes (e.g. form reset) without fighting the user's typing.
  const shown = parseVnd(text) === value ? text : value == null ? "" : grouping.format(value);

  return (
    <Input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={shown}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "").replace(/^0+/, "");
        // Cap what is displayed too: an over-limit amount is shown but reported as null.
        setText(digits === "" ? "" : grouping.format(Number(digits)));
        onChange(parseVnd(digits));
      }}
    />
  );
}

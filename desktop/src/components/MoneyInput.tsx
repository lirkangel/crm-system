import * as React from "react";

import { Input } from "@/components/ui/input";
import { parseVnd, vndDigits } from "@/lib/format/money";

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
        const raw = e.target.value;
        // A pasted amount may carry decimals ("1.500.000,00", "VND 1,500,000.00"): zero decimals are dropped, others
        // make it invalid. Typing can't add decimals (separators vanish as the field regroups), and a backspace
        // through "1.500.000" must not read "1.500.00" as decimals, so typed edits keep digits only, unless the
        // field already holds an invalid paste being fixed.
        const inputType = (e.nativeEvent as Partial<InputEvent>).inputType ?? "";
        const decimalAware = inputType === "insertFromPaste" || inputType === "insertFromDrop" || vndDigits(text) === null;
        const kept = decimalAware ? vndDigits(raw) : raw.replace(/\D/g, "");
        if (kept === null) {
          setText(raw);
          onChange(null);
          return;
        }
        const digits = kept.replace(/^0+/, "");
        // Cap what is displayed too: an over-limit amount is shown but reported as null.
        setText(digits === "" ? "" : grouping.format(Number(digits)));
        onChange(parseVnd(digits));
      }}
    />
  );
}

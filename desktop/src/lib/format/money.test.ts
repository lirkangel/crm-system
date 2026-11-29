import { describe, expect, it } from "vitest";

import { parseVnd, vndDigits } from "./money";

describe("parseVnd", () => {
  it("parseVnd_accepts_grouped_and_suffixed", () => {
    for (const input of ["1.000.000", "1,000,000", "1000000 đ", "1 000 000"]) {
      expect(parseVnd(input)).toBe(1000000);
    }
  });

  it("parseVnd_rejects_empty_zero_and_too_large", () => {
    expect(parseVnd("")).toBeNull();
    expect(parseVnd("abc")).toBeNull();
    expect(parseVnd("0")).toBeNull();
    expect(parseVnd("000")).toBeNull();
    expect(parseVnd("1.000.000.000.001")).toBeNull();
    expect(parseVnd("1.000.000.000.000")).toBe(1e12);
  });

  it("parseVnd_drops_zero_decimals_of_a_pasted_amount", () => {
    for (const input of ["1.500.000,00", "VND 1,500,000.00", "1.500.000,0", "1500000.00 đ", "₫1,500,000.00"]) {
      expect(parseVnd(input)).toBe(1500000);
    }
    expect(parseVnd("1.500.000")).toBe(1500000);
    expect(parseVnd("1,500")).toBe(1500);
  });

  it("parseVnd_rejects_fractional_dong", () => {
    for (const input of ["1.500.000,50", "1,500,000.5", "12,34", "1.5"]) {
      expect(parseVnd(input)).toBeNull();
    }
    expect(vndDigits("1.500.000,50")).toBeNull();
    expect(vndDigits("1.500.000,00")).toBe("1500000");
  });
});


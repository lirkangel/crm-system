import { describe, expect, it } from "vitest";

import { parseVnd } from "./money";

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
});

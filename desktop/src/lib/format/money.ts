/** Upper bound for a single money input, in whole đồng. */
export const MAX_VND = 1_000_000_000_000;

/**
 * The digits of a typed or pasted VND amount, or null when it carries fractional đồng. Grouping separators (`.`,
 * `,`, spaces), a currency word or sign (`VND`, `đ`, `₫`) are ignored. A trailing separator followed by one or two
 * digits is never VND grouping (groups have three digits): it is a decimal part, as in "1.500.000,00" or
 * "VND 1,500,000.00". All-zero decimals are dropped; anything else is not a whole-đồng amount, so null.
 */
export function vndDigits(input: string): string | null {
  const trimmed = input.trim().replace(/\D+$/, "");
  const decimals = /[.,](\d{1,2})$/.exec(trimmed);
  if (decimals) {
    if (!/^0+$/.test(decimals[1]!)) return null;
    return trimmed.slice(0, decimals.index).replace(/\D/g, "");
  }
  return trimmed.replace(/\D/g, "");
}

/**
 * Parses a user-typed VND amount (see {@link vndDigits}).
 * Returns null for empty input, 0, fractional đồng, or a value above 1e12.
 */
export function parseVnd(input: string): number | null {
  const digits = vndDigits(input);
  if (digits === null || digits === "") {
    return null;
  }
  const value = Number(digits);
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_VND) {
    return null;
  }
  return value;
}

/** Upper bound for a single money input, in whole đồng. */
export const MAX_VND = 1_000_000_000_000;

/**
 * Parses a user-typed VND amount. Keeps digits only, so grouping separators
 * (`.`, `,`, spaces) and a trailing `đ`/`₫` are ignored.
 * Returns null for empty input, 0, or a value above 1e12.
 */
export function parseVnd(input: string): number | null {
  const digits = input.replace(/\D/g, "");
  if (digits === "") {
    return null;
  }
  const value = Number(digits);
  if (!Number.isSafeInteger(value) || value <= 0 || value > MAX_VND) {
    return null;
  }
  return value;
}

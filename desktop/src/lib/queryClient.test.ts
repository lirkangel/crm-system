import { describe, expect, it } from "vitest";

import { createQueryClient } from "./queryClient";

describe("createQueryClient", () => {
  it("uses the front-desk defaults", () => {
    const q = createQueryClient().getDefaultOptions().queries;
    expect(q?.refetchOnWindowFocus).toBe(true);
    expect(q?.retry).toBe(1);
    expect(q?.staleTime).toBe(30_000);
  });
});

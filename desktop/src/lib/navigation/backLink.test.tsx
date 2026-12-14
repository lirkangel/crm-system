import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";

import { fromState, useBackTarget } from "./backLink";

function Detail() {
  return <span data-testid="target">{useBackTarget("/fallback")}</span>;
}

function renderDetail(state?: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/detail", state }]}>
      <Routes>
        <Route path="/detail" element={<Detail />} />
      </Routes>
    </MemoryRouter>,
  );
  const target = screen.getByTestId("target").textContent;
  cleanup();
  return target;
}

describe("backLink", () => {
  it("returns the page the detail was opened from", () => {
    expect(renderDetail({ from: "/hotel" })).toBe("/hotel");
  });

  it("returns the fallback without state", () => {
    expect(renderDetail()).toBe("/fallback");
  });

  it("returns the fallback for a from that is not an in-app path", () => {
    expect(renderDetail({ from: "https://x" })).toBe("/fallback");
    expect(renderDetail({ from: "//evil.example" })).toBe("/fallback");
    expect(renderDetail({ from: 42 })).toBe("/fallback");
  });

  it("builds state from a pathname and search", () => {
    expect(fromState("/hotel", "?d=1")).toEqual({ from: "/hotel?d=1" });
    expect(fromState("/hotel")).toEqual({ from: "/hotel" });
  });
});

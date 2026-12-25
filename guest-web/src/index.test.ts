import { expect, it } from "vitest";
import html from "../index.html?raw";
import vi from "./i18n/vi.json";

it("the page says it is loading before any script has run", () => {
  const page = new DOMParser().parseFromString(html, "text/html");
  expect(page.getElementById("root")).toHaveProperty("textContent", vi.common.loading);
});

import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const blob = vi.fn();
// A stable client, like the memoised one ApiProvider provides.
const api = { blob };
vi.mock("@/api/ApiProvider", () => ({ useApi: () => api }));

import i18n from "@/i18n";
import { AuthorizedImage } from "./AuthorizedImage";

describe("AuthorizedImage", () => {
  let n = 0;
  beforeEach(() => {
    n = 0;
    blob.mockReset().mockResolvedValue(new Blob(["x"]));
    URL.createObjectURL = vi.fn(() => `blob:url-${++n}`);
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => vi.restoreAllMocks());

  it("shows a placeholder, then the image", async () => {
    render(<AuthorizedImage path="/a" alt="scan" />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(await screen.findByAltText("scan")).toHaveAttribute("src", "blob:url-1");
  });

  it("shows an error text on failure", async () => {
    blob.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<AuthorizedImage path="/a" alt="scan" />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("does not download again when the language changes, but translates the error", async () => {
    await i18n.changeLanguage("vi");
    blob.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<AuthorizedImage path="/a" alt="scan" />);
    const vietnamese = (await screen.findByRole("alert")).textContent;

    await act(() => i18n.changeLanguage("en"));
    try {
      expect(screen.getByRole("alert").textContent).not.toBe(vietnamese);
      expect(blob).toHaveBeenCalledTimes(1);
    } finally {
      await act(() => i18n.changeLanguage("vi"));
    }
  });

  it("revokes_object_url_on_unmount", async () => {
    const { unmount } = render(<AuthorizedImage path="/a" alt="scan" />);
    await screen.findByAltText("scan");
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:url-1");
  });

  it("revokes_previous_url_when_path_changes", async () => {
    const { rerender } = render(<AuthorizedImage path="/a" alt="scan" />);
    await screen.findByAltText("scan");
    rerender(<AuthorizedImage path="/b" alt="scan" />);
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:url-1"));
    await waitFor(() => expect(screen.getByAltText("scan")).toHaveAttribute("src", "blob:url-2"));
    expect(blob).toHaveBeenLastCalledWith("/b");
  });
});

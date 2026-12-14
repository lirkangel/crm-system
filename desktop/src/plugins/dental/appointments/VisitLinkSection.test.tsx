import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const apiClient = vi.hoisted(() => ({ marker: "api" }));
vi.mock("@/api/ApiProvider", () => ({ useApi: () => apiClient }));
vi.mock("../api", () => ({
  getVisitLink: vi.fn(),
  createVisitLink: vi.fn(),
  revokeVisitLink: vi.fn(),
}));

import { ApiError } from "@/api/client";
import i18n from "@/i18n";
import * as dental from "../api";
import { VisitLinkSection } from "./VisitLinkSection";

const URL_TOKEN = "https://checkin.example/v/SECRET-TOKEN";

function renderSection(canWrite = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <VisitLinkSection appointmentId="a1" canWrite={canWrite} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
  return { view, qc };
}

function mockClipboard(writeText = vi.fn().mockResolvedValue(undefined)) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
}

describe("VisitLinkSection", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    vi.mocked(dental.getVisitLink).mockResolvedValue({ exists: false, createdAt: null, expiresAt: null });
  });

  it("shows_no_link_yet", async () => {
    renderSection();
    expect(await screen.findByText("Chưa có liên kết")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tạo liên kết" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thu hồi liên kết" })).not.toBeInTheDocument();
  });

  it("shows_the_expiry_in_clinic_time", async () => {
    vi.mocked(dental.getVisitLink).mockResolvedValue({
      exists: true,
      createdAt: "2099-12-18T01:00:00Z",
      expiresAt: "2099-12-20T02:00:00Z",
    });
    renderSection();
    expect(await screen.findByText(/hết hạn 20\/12\/2099 09:00/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tạo lại liên kết" })).toBeInTheDocument();
  });

  it("create_shows_the_url_once_copies_it_and_keeps_it_out_of_both_caches", async () => {
    vi.mocked(dental.createVisitLink).mockResolvedValue({ url: URL_TOKEN, expiresAt: "2099-12-20T02:00:00Z" });
    const u = userEvent.setup();
    const writeText = mockClipboard(); // after setup(): user-event installs its own clipboard stub
    const { qc } = renderSection();
    await u.click(await screen.findByRole("button", { name: "Tạo liên kết" }));

    expect(dental.createVisitLink).toHaveBeenCalledWith(apiClient, "a1");
    expect(await screen.findByDisplayValue(URL_TOKEN)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Sao chép liên kết" }));
    expect(writeText).toHaveBeenCalledWith(URL_TOKEN);
    expect(toast.success).toHaveBeenCalledWith("Đã sao chép liên kết");

    expect(JSON.stringify(qc.getQueryCache().getAll().map((q) => q.state.data))).not.toContain("SECRET-TOKEN");
    await waitFor(() => expect(qc.getMutationCache().getAll()).toHaveLength(0));
    expect(JSON.stringify(qc.getMutationCache().getAll().map((m) => m.state))).not.toContain("SECRET-TOKEN");
  });

  it("hiding_the_url_drops_it", async () => {
    vi.mocked(dental.createVisitLink).mockResolvedValue({ url: URL_TOKEN, expiresAt: "2099-12-20T02:00:00Z" });
    const u = userEvent.setup();
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Tạo liên kết" }));
    await screen.findByDisplayValue(URL_TOKEN);
    await u.click(screen.getByRole("button", { name: "Ẩn liên kết" }));
    expect(screen.queryByDisplayValue(URL_TOKEN)).not.toBeInTheDocument();
  });

  it("the_url_is_gone_after_the_section_unmounts", async () => {
    vi.mocked(dental.createVisitLink).mockResolvedValue({ url: URL_TOKEN, expiresAt: "2099-12-20T02:00:00Z" });
    const u = userEvent.setup();
    const { view, qc } = renderSection();
    await u.click(await screen.findByRole("button", { name: "Tạo liên kết" }));
    await screen.findByDisplayValue(URL_TOKEN);
    view.unmount();
    expect(JSON.stringify(qc.getQueryCache().getAll().map((q) => q.state.data))).not.toContain("SECRET-TOKEN");
    await waitFor(() => expect(qc.getMutationCache().getAll()).toHaveLength(0));
  });

  it("copy_failure_shows_an_error_toast", async () => {
    vi.mocked(dental.createVisitLink).mockResolvedValue({ url: URL_TOKEN, expiresAt: "2099-12-20T02:00:00Z" });
    const u = userEvent.setup();
    mockClipboard(vi.fn().mockRejectedValue(new Error("denied")));
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Tạo liên kết" }));
    await u.click(await screen.findByRole("button", { name: "Sao chép liên kết" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Không thể sao chép liên kết"));
  });

  it("revoke_asks_first_then_revokes_and_drops_the_url", async () => {
    vi.mocked(dental.getVisitLink).mockResolvedValue({ exists: true, createdAt: "2099-12-18T01:00:00Z", expiresAt: "2099-12-20T02:00:00Z" });
    vi.mocked(dental.createVisitLink).mockResolvedValue({ url: URL_TOKEN, expiresAt: "2099-12-20T02:00:00Z" });
    vi.mocked(dental.revokeVisitLink).mockResolvedValue(undefined);
    const u = userEvent.setup();
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Tạo lại liên kết" }));
    await screen.findByDisplayValue(URL_TOKEN);

    await u.click(screen.getByRole("button", { name: "Thu hồi liên kết" }));
    expect(dental.revokeVisitLink).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog");
    await u.click(within(dialog).getByRole("button", { name: "Thu hồi" }));
    await waitFor(() => expect(dental.revokeVisitLink).toHaveBeenCalledWith(apiClient, "a1"));
    await waitFor(() => expect(screen.queryByDisplayValue(URL_TOKEN)).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("Đã thu hồi liên kết");
  });

  it("keeping_the_link_in_the_revoke_dialog_does_not_revoke", async () => {
    vi.mocked(dental.getVisitLink).mockResolvedValue({ exists: true, createdAt: null, expiresAt: "2099-12-20T02:00:00Z" });
    const u = userEvent.setup();
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Thu hồi liên kết" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Giữ liên kết" }));
    expect(dental.revokeVisitLink).not.toHaveBeenCalled();
  });

  it("without_write_only_the_state_shows", async () => {
    vi.mocked(dental.getVisitLink).mockResolvedValue({ exists: true, createdAt: null, expiresAt: "2099-12-20T02:00:00Z" });
    renderSection(false);
    expect(await screen.findByText(/Đang có liên kết/)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("a_failed_create_is_shown_through_the_mapper", async () => {
    vi.mocked(dental.createVisitLink).mockRejectedValue(new ApiError(409, "DENTAL_INVALID_STATE", "x"));
    const u = userEvent.setup();
    renderSection();
    await u.click(await screen.findByRole("button", { name: "Tạo liên kết" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Trạng thái hiện tại không cho phép thao tác này");
  });

  it("a_failed_read_is_shown_through_the_mapper", async () => {
    vi.mocked(dental.getVisitLink).mockRejectedValue(new TypeError("Failed to fetch"));
    renderSection();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tạo liên kết" })).not.toBeInTheDocument();
  });
});

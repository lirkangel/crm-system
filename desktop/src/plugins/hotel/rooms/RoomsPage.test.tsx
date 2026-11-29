import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/ApiProvider", () => ({ useApi: () => ({ marker: "api" }) }));
vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../api", () => ({
  listRoomTypes: vi.fn(),
  listRooms: vi.fn(),
  createRoomType: vi.fn(),
  updateRoomType: vi.fn(),
  createRoom: vi.fn(),
  updateRoom: vi.fn(),
}));

import { ApiError } from "@/api/client";
import { useCurrentUser } from "@/auth/useCurrentUser";
import i18n from "@/i18n";
import * as hotel from "../api";
import type { RoomTypeView, RoomView } from "../types";
import { RoomsPage } from "./RoomsPage";

const deluxe: RoomTypeView = {
  id: "t1",
  code: "DLX",
  nameI18n: { vi: "Phòng Deluxe", en: "Deluxe" },
  maxGuests: 3,
  nightlyRateGrossVnd: 1_500_000,
  active: true,
  version: 4,
};
const room101: RoomView = { id: "r1", number: "101", roomTypeId: "t1", floor: 1, inService: true, version: 7 };

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <RoomsPage />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe("RoomsPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("vi");
    vi.mocked(hotel.listRoomTypes).mockResolvedValue([deluxe]);
    vi.mocked(hotel.listRooms).mockResolvedValue([room101]);
  });

  it("rooms_lists_types_and_rooms", async () => {
    user(["hotel.rooms.read"]);
    renderPage();

    const types = await screen.findByRole("table", { name: "Loại phòng" });
    expect(within(types).getByText("Phòng Deluxe")).toBeInTheDocument();
    expect(within(types).getByText("3")).toBeInTheDocument();
    expect(within(types).getByText("1.500.000 ₫")).toBeInTheDocument();
    const rooms = await screen.findByRole("table", { name: "Phòng" });
    expect(within(rooms).getByText("101")).toBeInTheDocument();
    expect(within(rooms).getByText("Phòng Deluxe")).toBeInTheDocument();
  });

  it("rooms_hides_manage_buttons_without_permission", async () => {
    user(["hotel.rooms.read"]);
    renderPage();
    await screen.findByText("101");

    expect(screen.queryByRole("button", { name: "Thêm loại phòng" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Thêm phòng" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sửa" })).not.toBeInTheDocument();
  });

  it("room_edit_conflict_shows_reload", async () => {
    user(["hotel.rooms.read", "hotel.rooms.manage"]);
    vi.mocked(hotel.updateRoom).mockRejectedValue(new ApiError(409, "CONFLICT", "conflict"));
    const u = userEvent.setup();
    renderPage();
    await screen.findByText("101");

    const roomsTable = screen.getByRole("table", { name: "Phòng" });
    await u.click(within(roomsTable).getByRole("button", { name: "Sửa" }));
    await u.click(screen.getByRole("button", { name: "Lưu" }));

    expect(hotel.updateRoom).toHaveBeenCalledWith(
      { marker: "api" },
      "r1",
      { number: "101", roomTypeId: "t1", floor: 1, inService: true },
      7,
    );
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("đã được người khác thay đổi");
    const before = vi.mocked(hotel.listRooms).mock.calls.length;
    await u.click(within(alert).getByRole("button", { name: "Tải lại" }));
    await waitFor(() => expect(vi.mocked(hotel.listRooms).mock.calls.length).toBeGreaterThan(before));
  });

  it("room_dialog_unmapped_field_error_shows_banner_without_reload", async () => {
    user(["hotel.rooms.read", "hotel.rooms.manage"]);
    vi.mocked(hotel.updateRoom).mockRejectedValue(
      new ApiError(400, "VALIDATION", "bad", null, "unexpected field problem", "mystery"),
    );
    const u = userEvent.setup();
    renderPage();
    await screen.findByText("101");

    await u.click(within(screen.getByRole("table", { name: "Phòng" })).getByRole("button", { name: "Sửa" }));
    await u.click(screen.getByRole("button", { name: "Lưu" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("unexpected field problem");
    expect(within(alert).queryByRole("button", { name: "Tải lại" })).not.toBeInTheDocument();
  });

  it("room_type_create_sends_whole_number_rate", async () => {
    user(["hotel.rooms.read", "hotel.rooms.manage"]);
    vi.mocked(hotel.createRoomType).mockResolvedValue(deluxe);
    const u = userEvent.setup();
    renderPage();
    await screen.findByText("101");

    await u.click(screen.getByRole("button", { name: "Thêm loại phòng" }));
    await u.type(screen.getByLabelText("Mã"), "STD");
    await u.type(screen.getByLabelText("Tên (tiếng Việt)"), "Tiêu chuẩn");
    await u.type(screen.getByLabelText("Giá mỗi đêm"), "1200000");
    await u.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(hotel.createRoomType).toHaveBeenCalledWith(
        { marker: "api" },
        { code: "STD", nameI18n: { vi: "Tiêu chuẩn" }, maxGuests: 2, nightlyRateGrossVnd: 1_200_000, active: true },
      ),
    );
  });

  it("room_type_unmapped_name_field_shows_inline_and_edit_conflict_reloads", async () => {
    user(["hotel.rooms.read", "hotel.rooms.manage"]);
    vi.mocked(hotel.updateRoomType).mockRejectedValueOnce(
      new ApiError(400, "VALIDATION", "bad", null, "name is too long", "nameI18n.vi"),
    );
    vi.mocked(hotel.updateRoomType).mockRejectedValueOnce(new ApiError(409, "CONFLICT", "conflict"));
    const u = userEvent.setup();
    renderPage();
    await screen.findByText("101");

    await u.click(within(screen.getByRole("table", { name: "Loại phòng" })).getByRole("button", { name: "Sửa" }));
    await u.click(screen.getByRole("button", { name: "Lưu" }));
    expect(await screen.findByText("name is too long")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await u.click(screen.getByRole("button", { name: "Lưu" }));
    expect(hotel.updateRoomType).toHaveBeenLastCalledWith(
      { marker: "api" },
      "t1",
      { code: "DLX", nameI18n: { vi: "Phòng Deluxe", en: "Deluxe" }, maxGuests: 3, nightlyRateGrossVnd: 1_500_000, active: true },
      4,
    );
    const alert = await screen.findByRole("alert");
    const before = vi.mocked(hotel.listRoomTypes).mock.calls.length;
    await u.click(within(alert).getByRole("button", { name: "Tải lại" }));
    await waitFor(() => expect(vi.mocked(hotel.listRoomTypes).mock.calls.length).toBeGreaterThan(before));
  });
});

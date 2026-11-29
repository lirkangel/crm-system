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
});

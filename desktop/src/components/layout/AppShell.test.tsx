import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));

import { useCurrentUser } from "@/auth/useCurrentUser";
import { AuthContext, type AuthContextValue } from "@/auth/AuthContext";
import type { CurrentUser } from "@/auth/types";
import i18n from "@/i18n";
import { AppShell } from "./AppShell";

const baseValue: AuthContextValue = {
  status: null,
  isAuthenticated: true,
  accessToken: "access.jwt",
  loading: false,
  adoptStatus: () => {},
  clearSession: () => {},
  logout: vi.fn(async () => {}),
};

function renderShell(value: AuthContextValue = baseValue) {
  return render(
    <I18nextProvider i18n={i18n}>
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/" element={<div>page content marker</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </I18nextProvider>,
  );
}

const adminUser: CurrentUser = {
  id: "u1",
  username: "admin",
  roles: ["admin"],
  permissions: ["core.users.read", "core.roles.read"],
};

const viewerUser: CurrentUser = {
  id: "u2",
  username: "viewer",
  roles: ["viewer"],
  permissions: [],
};

describe("AppShell", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
    // Default: no current user (no permissions)
    vi.mocked(useCurrentUser).mockReturnValue({ currentUser: null, loading: false });
  });

  it("renders the brand and nav alongside the routed page content", () => {
    renderShell();

    expect(screen.getByText("Hệ thống CRM")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Bảng điều khiển" })).toBeInTheDocument();
    expect(screen.getByText("page content marker")).toBeInTheDocument();
  });

  it("renders the sync status pill and language toggle", () => {
    renderShell();

    expect(screen.getByText("Đã đồng bộ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "English" })).toBeInTheDocument();
  });

  it("calls logout from the header when the sign-out button is clicked", async () => {
    const logout = vi.fn(async () => {});
    renderShell({ ...baseValue, logout });

    await userEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));

    expect(logout).toHaveBeenCalledTimes(1);
  });

  it("always shows nav items that require no permission", () => {
    renderShell();

    expect(screen.getByRole("link", { name: "Bảng điều khiển" })).toBeInTheDocument();
  });

  it("shows the logged-in username when the current user is known", () => {
    vi.mocked(useCurrentUser).mockReturnValue({ currentUser: adminUser, loading: false });
    renderShell();

    expect(screen.getByText("admin")).toBeInTheDocument();
  });

  it("does not render a username element when current user is null", () => {
    renderShell();

    // There's no username text visible when the user profile hasn't loaded
    expect(screen.queryByTestId("user-display")).not.toBeInTheDocument();
  });

  it("shows admin nav items when the user holds the required permissions", () => {
    vi.mocked(useCurrentUser).mockReturnValue({ currentUser: adminUser, loading: false });
    renderShell();

    expect(screen.getByRole("link", { name: "Người dùng" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Vai trò" })).toBeInTheDocument();
  });

  it("hides admin nav items when the user lacks the required permissions", () => {
    vi.mocked(useCurrentUser).mockReturnValue({ currentUser: viewerUser, loading: false });
    renderShell();

    expect(screen.queryByRole("link", { name: "Người dùng" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Vai trò" })).not.toBeInTheDocument();
  });

  it("sidebar_groups_by_plugin", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: { ...adminUser, permissions: [...adminUser.permissions, "hotel.reservations.read", "hotel.rooms.read"] },
      loading: false,
    });
    renderShell();

    const nav = screen.getByRole("navigation", { name: "Điều hướng" });
    const links = within(nav).getAllByRole("link").map((l) => l.textContent);
    expect(links).toEqual(["Bảng điều khiển", "Người dùng", "Vai trò", "Lễ tân", "Đặt phòng", "Phòng"]);
    const group = within(nav).getByRole("region", { name: "Khách sạn" });
    expect(within(group).getAllByRole("link").map((l) => l.textContent)).toEqual(["Lễ tân", "Đặt phòng", "Phòng"]);
  });

  it("main_is_the_scroll_container_so_header_and_sidebar_stay", () => {
    renderShell();

    const main = screen.getByText("page content marker").closest("main")!;
    expect(main).toHaveClass("overflow-y-auto");
    expect(main).toHaveClass("min-h-0");
  });

  it("lists_hotel_before_dental_and_a_dental_only_user_sees_only_dental", () => {
    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: { ...viewerUser, permissions: ["hotel.rooms.read", "dental.appointments.read", "dental.patients.read"] },
      loading: false,
    });
    const first = renderShell();
    const nav = screen.getByRole("navigation", { name: "Điều hướng" });
    const headings = within(nav).getAllByRole("heading").map((h) => h.textContent);
    expect(headings).toEqual(["Khách sạn", "Nha khoa"]);
    expect(within(within(nav).getByRole("region", { name: "Nha khoa" })).getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Lịch hẹn",
      "Bệnh nhân",
    ]);
    first.unmount();

    vi.mocked(useCurrentUser).mockReturnValue({
      currentUser: { ...viewerUser, permissions: ["dental.appointments.read", "dental.bookings.read"] },
      loading: false,
    });
    renderShell();
    const nav2 = screen.getByRole("navigation", { name: "Điều hướng" });
    expect(within(nav2).getAllByRole("heading").map((h) => h.textContent)).toEqual(["Nha khoa"]);
    expect(within(nav2).queryByRole("region", { name: "Khách sạn" })).toBeNull();
    expect(within(nav2).getByRole("link", { name: "Yêu cầu đặt lịch" })).toBeInTheDocument();
  });

  it("omits a plugin group the user has no keys for", () => {
    vi.mocked(useCurrentUser).mockReturnValue({ currentUser: adminUser, loading: false });
    renderShell();

    expect(screen.queryByRole("heading", { name: "Khách sạn" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Lễ tân" })).not.toBeInTheDocument();
  });
});

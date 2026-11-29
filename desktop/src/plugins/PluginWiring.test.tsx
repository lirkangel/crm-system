import { render, screen } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/auth/useCurrentUser", () => ({ useCurrentUser: vi.fn() }));
vi.mock("@/plugins/registry", () => ({
  plugins: [
    {
      id: "demo",
      nav: [
        { to: "/demo/open", labelKey: "demo.open", permission: "demo.read" },
        { to: "/demo/secret", labelKey: "demo.secret", permission: "demo.manage" },
      ],
      routes: [
        { path: "/demo/open", permission: "demo.read", element: <div>open page</div> },
        { path: "/demo/secret", permission: "demo.manage", element: <div>secret page</div> },
      ],
    },
  ],
}));

import { AuthContext, type AuthContextValue } from "@/auth/AuthContext";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { AppShell } from "@/components/layout/AppShell";
import i18n from "@/i18n";
import { pluginRoutes } from "./pluginRoutes";
import { plugins } from "./registry";

const authValue: AuthContextValue = {
  status: null,
  isAuthenticated: true,
  accessToken: "t",
  loading: false,
  adoptStatus: () => {},
  clearSession: () => {},
  logout: vi.fn(async () => {}),
};

function user(permissions: string[]) {
  vi.mocked(useCurrentUser).mockReturnValue({
    currentUser: { id: "u", username: "u", roles: [], permissions },
    loading: false,
  });
}

function renderAt(path: string) {
  return render(
    <I18nextProvider i18n={i18n}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/" element={<div>home</div>} />
              {pluginRoutes(plugins)}
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </I18nextProvider>,
  );
}

describe("plugin wiring", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
    i18n.addResourceBundle(
      "vi",
      "translation",
      { demo: { open: "Mở", secret: "Bí mật" } },
      true,
      true,
    );
  });

  it("shell_shows_plugin_nav_by_permission", () => {
    user(["demo.read"]);
    renderAt("/");

    expect(screen.getByRole("link", { name: "Mở" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Bí mật" })).not.toBeInTheDocument();
  });

  it("plugin_route_requires_permission", () => {
    user(["demo.read"]);
    renderAt("/demo/secret");
    expect(screen.queryByText("secret page")).not.toBeInTheDocument();
    expect(screen.getByText("home")).toBeInTheDocument();
  });

  it("plugin_route_renders_with_permission", () => {
    user(["demo.read"]);
    renderAt("/demo/open");
    expect(screen.getByText("open page")).toBeInTheDocument();
  });
});

import { LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router";

import { useAuth } from "@/auth/AuthContext";
import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SyncStatusPill } from "@/components/layout/SyncStatusPill";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { plugins } from "@/plugins/registry";

interface NavItem {
  to: string;
  labelKey: string;
  end?: boolean;
  permission?: string;
}

const coreNavItems: NavItem[] = [
  { to: "/", labelKey: "nav.dashboard", end: true },
  { to: "/admin/users", labelKey: "nav.admin.users", permission: "core.users.read" },
  { to: "/admin/roles", labelKey: "nav.admin.roles", permission: "core.roles.read" },
];

function SidebarLink({ to, labelKey, end }: NavItem) {
  const { t } = useTranslation();
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          "text-muted-foreground hover:text-foreground block rounded-md px-2 py-1.5 transition-colors",
          isActive && "bg-muted text-foreground font-medium",
        )
      }
    >
      {t(labelKey)}
    </NavLink>
  );
}

/** Persistent authenticated shell: header (brand, sync pill, user menu) over a sidebar of core items and one group per plugin, wrapping routed pages. */
export function AppShell() {
  const { t } = useTranslation();
  const { logout } = useAuth();
  const { currentUser } = useCurrentUser();

  const visible = (items: NavItem[]) =>
    items.filter((item) => !item.permission || hasPermission(currentUser, item.permission));
  const coreItems = visible(coreNavItems);
  const groups = plugins
    .map((p) => ({ id: p.id, labelKey: p.labelKey, items: visible(p.nav) }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="bg-background text-foreground flex h-screen flex-col">
      <header className="border-b">
        <div className="flex h-14 items-center gap-6 px-6">
          <span className="font-semibold tracking-tight">{t("app.title")}</span>
          <div className="ml-auto flex items-center gap-3">
            <SyncStatusPill />
            <LanguageToggle />
            {currentUser && (
              <span data-testid="user-display" className="text-muted-foreground text-sm">
                {currentUser.username}
              </span>
            )}
            <Button variant="outline" size="sm" onClick={() => void logout()}>
              <LogOut />
              {t("common.logout")}
            </Button>
          </div>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <nav
          aria-label={t("nav.label")}
          className="flex w-56 shrink-0 flex-col gap-4 overflow-y-auto border-r p-3 text-sm"
        >
          <div className="grid gap-0.5">
            {coreItems.map((item) => (
              <SidebarLink key={item.to} {...item} />
            ))}
          </div>
          {groups.map((g) => (
            <section key={g.id} aria-labelledby={`nav-group-${g.id}`} className="grid gap-0.5">
              <h2
                id={`nav-group-${g.id}`}
                className="text-muted-foreground px-2 pb-1 text-xs font-semibold tracking-wide uppercase"
              >
                {t(g.labelKey)}
              </h2>
              {g.items.map((item) => (
                <SidebarLink key={item.to} {...item} />
              ))}
            </section>
          ))}
        </nav>
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

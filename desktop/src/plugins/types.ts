import type { ReactNode } from "react";

export interface PluginNavItem {
  to: string;
  labelKey: string;
  permission: string;
  end?: boolean;
}

export interface PluginRoute {
  path: string;
  permission: string;
  element: ReactNode;
}

export interface DesktopPlugin {
  id: string;
  nav: PluginNavItem[];
  routes: PluginRoute[];
}

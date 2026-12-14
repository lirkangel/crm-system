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
  /** i18n key of the plugin's sidebar group heading. */
  labelKey: string;
  nav: PluginNavItem[];
  routes: PluginRoute[];
}

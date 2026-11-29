import { Route } from "react-router";

import { PermissionRoute } from "@/auth/PermissionRoute";
import { RouteErrorBoundary } from "@/components/RouteErrorBoundary";
import type { DesktopPlugin } from "@/plugins/types";

/** Builds the guarded <Route> elements for every plugin route. */
export function pluginRoutes(list: DesktopPlugin[]) {
  return list.flatMap((plugin) =>
    plugin.routes.map((r) => (
      <Route
        key={`${plugin.id}:${r.path}`}
        path={r.path}
        element={
          <RouteErrorBoundary>
            <PermissionRoute permission={r.permission}>{r.element}</PermissionRoute>
          </RouteErrorBoundary>
        }
      />
    )),
  );
}

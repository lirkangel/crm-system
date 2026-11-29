import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router";

import { hasPermission } from "./permissions";
import { useCurrentUser } from "./useCurrentUser";

interface PermissionRouteProps {
  permission: string;
  children: ReactNode;
  redirectTo?: string;
}

/**
 * Renders children only when the current user holds the required permission. Shows a loading placeholder while the
 * user's first answer is pending (so a deep link is not bounced before /auth/me replies), and redirects to
 * `redirectTo` (default "/") when the user is missing or lacks the permission (fail-closed).
 */
export function PermissionRoute({ permission, children, redirectTo = "/" }: PermissionRouteProps) {
  const { t } = useTranslation();
  const { currentUser, loading } = useCurrentUser();

  if (loading && !currentUser) {
    return (
      <div role="status" className="text-muted-foreground p-6 text-sm">
        {t("common.loading")}
      </div>
    );
  }
  if (!hasPermission(currentUser, permission)) {
    return <Navigate to={redirectTo} replace />;
  }

  return <>{children}</>;
}

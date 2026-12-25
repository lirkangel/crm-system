import type { ReactNode } from "react";
import { Navigate } from "react-router";

import { LoadingNotice } from "@/components/LoadingNotice";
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
  const { currentUser, loading } = useCurrentUser();

  if (loading && !currentUser) {
    return <LoadingNotice className="p-6" />;
  }
  if (!hasPermission(currentUser, permission)) {
    return <Navigate to={redirectTo} replace />;
  }

  return <>{children}</>;
}

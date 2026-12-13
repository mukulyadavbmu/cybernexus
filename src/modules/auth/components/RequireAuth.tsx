import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { resolveSafeRedirectPath } from "@/modules/auth/services/authService";
import { LoadingState } from "@/shared/components/loading-state";
import { ROUTES } from "@/shared/constants/navigation";

export interface RequireAuthProps {
  children: ReactNode;
}

/**
 * Route guard permitting access only to authenticated sessions.
 * Anonymous users are redirected to /login with a safe relative redirect parameter.
 */
export function RequireAuth({ children }: RequireAuthProps): React.JSX.Element {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <LoadingState label="Verifying authentication session..." />;
  }

  if (status !== "authenticated") {
    const returnTo = resolveSafeRedirectPath(`${location.pathname}${location.search}`, ROUTES.HOME);
    const loginTarget = `${ROUTES.LOGIN}?redirect=${encodeURIComponent(returnTo)}`;
    return <Navigate to={loginTarget} replace />;
  }

  return <>{children}</>;
}

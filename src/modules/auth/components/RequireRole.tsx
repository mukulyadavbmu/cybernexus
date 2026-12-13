import type { ReactNode } from "react";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { Link, Navigate, useLocation } from "react-router";
import type { AppRoleKey } from "@/lib/supabase";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { resolveSafeRedirectPath } from "@/modules/auth/services/authService";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { Button } from "@/shared/components/ui/button";
import { ROUTES } from "@/shared/constants/navigation";

export interface RequireRoleProps {
  requiredRole: AppRoleKey;
  children: ReactNode;
}

/**
 * Route guard enforcing authentication and database-backed role membership.
 * Never exposes protected content while session or role lookups are loading.
 */
export function RequireRole({ requiredRole, children }: RequireRoleProps): React.JSX.Element {
  const { status, hasRole } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <LoadingState label="Verifying access permissions..." />;
  }

  if (status !== "authenticated") {
    const returnTo = resolveSafeRedirectPath(`${location.pathname}${location.search}`, ROUTES.HOME);
    const loginTarget = `${ROUTES.LOGIN}?redirect=${encodeURIComponent(returnTo)}`;
    return <Navigate to={loginTarget} replace />;
  }

  if (!hasRole(requiredRole)) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Access Denied (403)"
          message={`This area requires the "${requiredRole}" role. Your current account does not hold the required database-assigned permissions.`}
          action={
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-destructive" aria-hidden="true" />
              <Button variant="outline" size="sm" asChild>
                <Link to={ROUTES.HOME}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Return to Overview
                </Link>
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  return <>{children}</>;
}

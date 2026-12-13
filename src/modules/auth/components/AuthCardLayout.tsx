import { AlertTriangle, Shield } from "lucide-react";
import type { ReactNode } from "react";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { NetworkRequirementNotice } from "@/modules/offline/components/OfflineStatusBanner";
import { PageHeader } from "@/shared/components/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

export interface AuthCardLayoutProps {
  title: string;
  description: string;
  cardTitle: string;
  cardDescription: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Shared layout shell for authentication forms with graceful unconfigured-environment notices.
 */
export function AuthCardLayout({
  title,
  description,
  cardTitle,
  cardDescription,
  children,
  footer,
}: AuthCardLayoutProps): React.JSX.Element {
  const { isConfigured } = useAuth();

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} badge="Phase 4.2 · Supabase Auth" />

      <div className="mx-auto w-full max-w-md space-y-4">
        <NetworkRequirementNotice
          featureName="Authentication"
          description="Signing in, registering, or resetting your password requires an active connection to Supabase."
        />
        {!isConfigured ? (
          <div
            role="status"
            className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium text-foreground">Local Supabase not configured</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Set <code className="font-mono">VITE_SUPABASE_URL</code> and{" "}
                <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> in{" "}
                <code className="font-mono">.env.local</code> after starting local Supabase.
              </p>
            </div>
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
              {cardTitle}
            </CardTitle>
            <CardDescription>{cardDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {children}
            {footer ? <div className="border-t border-border pt-4">{footer}</div> : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

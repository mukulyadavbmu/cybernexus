import { LogOut, Menu, Shield, Terminal, UserRound } from "lucide-react";
import { Suspense, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { env } from "@/app/config/env";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { Breadcrumb } from "@/shared/components/breadcrumb";
import { ErrorBoundary } from "@/shared/components/error-boundary";
import { LoadingState } from "@/shared/components/loading-state";
import { NavigationItem } from "@/shared/components/navigation-item";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import {
  AppUpdateNoticeBar,
  ConnectivityStatusPill,
} from "@/modules/offline/components/OfflineStatusBanner";
import { GlobalSearchInput } from "@/modules/search/components/GlobalSearchInput";
import { NAV_ITEMS, ROUTES } from "@/shared/constants/navigation";
import { buildBreadcrumbs } from "@/shared/utilities/navigation";

function SidebarNavigation({ onNavigate }: { onNavigate?: () => void }): React.JSX.Element {
  const { isConfigured, status, roles } = useAuth();
  const platformItems = NAV_ITEMS.filter((item) => item.section === "platform");
  const governanceItems = NAV_ITEMS.filter((item) => item.section === "governance");

  return (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <p className="px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Knowledge & Tools
          </p>
          <ul className="space-y-1">
            {platformItems.map((item) => (
              <li key={item.id}>
                <NavigationItem
                  item={item}
                  onNavigate={onNavigate}
                  trailing={
                    item.stage === "planned" ? (
                      <span className="text-[11px] text-muted-foreground/80">
                        {item.plannedPhase.replace("Phase ", "")}
                      </span>
                    ) : null
                  }
                />
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-1.5">
          <p className="px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Access & Governance
          </p>
          <ul className="space-y-1">
            {governanceItems.map((item) => (
              <li key={item.id}>
                <NavigationItem
                  item={item}
                  onNavigate={onNavigate}
                  trailing={
                    item.stage === "planned" ? (
                      <span className="text-[11px] text-muted-foreground/80">
                        {item.plannedPhase.replace("Phase ", "")}
                      </span>
                    ) : null
                  }
                />
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card/60 p-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-2 font-medium text-foreground">
          <Terminal className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>Phase 4.2 · Identity & RLS</span>
        </div>
        <p className="mt-1 leading-relaxed">
          {!isConfigured
            ? "Local Supabase env vars are not set. Public pages remain accessible."
            : status === "authenticated"
              ? `Signed in (${roles.join(", ") || "no role"}).`
              : "Anonymous session. Sign in to access personal learning routes."}
        </p>
        <Link
          to={ROUTES.OFFLINE}
          onClick={onNavigate}
          className="mt-2 inline-block font-medium text-primary hover:underline"
        >
          Manage Offline Library →
        </Link>
      </div>
    </div>
  );
}

/**
 * Responsive application shell providing primary header, desktop sidebar,
 * accessible mobile navigation drawer, breadcrumb bar, and main content region.
 */
export function AppShell(): React.JSX.Element {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { status, isConfigured, user, profile, roles, signOut } = useAuth();
  const breadcrumbs = buildBreadcrumbs(location.pathname);

  const accountLabel =
    status === "authenticated"
      ? (profile?.display_name ?? user?.email ?? "Account")
      : status === "loading"
        ? "Checking..."
        : "Sign In";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Open navigation menu"
              aria-expanded={mobileNavOpen}
              onClick={() => {
                setMobileNavOpen(true);
              }}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </Button>

            <Link
              to={ROUTES.HOME}
              className="flex items-center gap-2.5 rounded-md px-1 py-1 text-foreground transition-colors hover:text-primary"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-md border border-primary/30 bg-primary/10 text-primary">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="flex flex-col leading-none">
                <span className="text-sm font-semibold tracking-tight">{env.VITE_APP_NAME}</span>
                <span className="text-[11px] text-muted-foreground">Knowledge Platform</span>
              </span>
            </Link>

            <Badge variant="outline" className="hidden sm:inline-flex">
              v{env.VITE_APP_VERSION} · {env.VITE_APP_ENV}
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <GlobalSearchInput className="hidden sm:block sm:w-60 lg:w-80" />
            <ConnectivityStatusPill />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" aria-label="Account and session menu">
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden max-w-36 truncate sm:inline">{accountLabel}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                {status === "authenticated" && user ? (
                  <>
                    <DropdownMenuLabel>
                      <span className="block truncate text-foreground">
                        {profile?.display_name ?? user.email}
                      </span>
                      {user.email ? (
                        <span className="block truncate text-[11px] font-normal text-muted-foreground">
                          {user.email}
                        </span>
                      ) : null}
                    </DropdownMenuLabel>
                    <div className="flex flex-wrap gap-1 px-2.5 pb-2">
                      {roles.map((role) => (
                        <Badge key={role} variant="secondary" className="text-[10px]">
                          {role}
                        </Badge>
                      ))}
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link to={ROUTES.LEARNING}>Personal Learning</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to={ROUTES.OFFLINE}>Offline Library</Link>
                    </DropdownMenuItem>
                    {roles.includes("administrator") ? (
                      <DropdownMenuItem asChild>
                        <Link to={ROUTES.ADMIN}>Administration</Link>
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => {
                        void signOut().then(() => {
                          void navigate(ROUTES.HOME, { replace: true });
                        });
                      }}
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      <span>Sign Out</span>
                    </DropdownMenuItem>
                  </>
                ) : (
                  <>
                    <DropdownMenuLabel>
                      {isConfigured ? "Guest Session" : "Supabase Unconfigured"}
                    </DropdownMenuLabel>
                    <div className="px-2.5 pb-1.5 text-xs text-muted-foreground">
                      {isConfigured
                        ? "Sign in or register to access protected routes."
                        : "Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY locally."}
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link to={ROUTES.OFFLINE}>Offline Library</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to={ROUTES.LOGIN}>Sign In</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to={ROUTES.REGISTER}>Create Account</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to={ROUTES.FORGOT_PASSWORD}>Forgot Password</Link>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <Dialog open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <DialogContent className="top-0 left-0 h-full max-h-screen w-72 max-w-[85vw] translate-x-0 translate-y-0 rounded-none border-r border-border p-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Shield className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{env.VITE_APP_NAME}</span>
            </DialogTitle>
            <DialogDescription>Primary platform navigation</DialogDescription>
          </DialogHeader>
          <nav aria-label="Mobile navigation" className="mt-4 flex-1 overflow-y-auto">
            <SidebarNavigation
              onNavigate={() => {
                setMobileNavOpen(false);
              }}
            />
          </nav>
        </DialogContent>
      </Dialog>

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 sm:px-6">
        <aside aria-label="Primary sidebar" className="hidden w-60 shrink-0 lg:block">
          <nav
            aria-label="Primary navigation"
            className="sticky top-20 h-[calc(100vh-6.5rem)] overflow-y-auto pr-2"
          >
            <SidebarNavigation />
          </nav>
        </aside>

        <div className="min-w-0 flex-1 space-y-5">
          <Breadcrumb items={breadcrumbs} />
          <AppUpdateNoticeBar />
          <main id="main-content" className="min-w-0">
            <ErrorBoundary>
              <Suspense fallback={<LoadingState />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </div>
  );
}

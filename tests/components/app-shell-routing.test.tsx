import type { Session, User } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/router/routes";
import type { AppRoleKey } from "@/lib/supabase";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  const roles: readonly AppRoleKey[] = overrides.roles ?? [];
  return {
    status: "anonymous",
    isConfigured: true,
    user: null,
    session: null,
    profile: null,
    roles,
    error: null,
    hasRole: (role: AppRoleKey) => roles.includes(role),
    signOut: vi.fn().mockResolvedValue(undefined),
    refreshAccount: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function renderWithAuth(initialPath: string, authOverrides: Partial<AuthContextValue> = {}): void {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(appRoutes, {
    initialEntries: [initialPath],
  });
  const authValue = createAuthValue(authOverrides);

  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

function createAuthenticatedOverrides(roles: readonly AppRoleKey[]): Partial<AuthContextValue> {
  return {
    status: "authenticated",
    isConfigured: true,
    user: { id: "user-1", email: "user@example.com" } as User,
    session: { access_token: "token" } as Session,
    profile: {
      id: "user-1",
      display_name: "Test User",
      timezone: "UTC",
      avatar_path: null,
      created_at: "2026-12-03T00:00:00Z",
      updated_at: "2026-12-03T00:00:00Z",
    },
    roles,
  };
}

describe("application startup, layout, routing, and route guards", () => {
  it("renders the home overview and main application shell at /", () => {
    renderWithAuth("/");

    expect(screen.getByRole("link", { name: "Skip to main content" })).toBeInTheDocument();
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Primary navigation" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "CyberNexus Platform Foundation" })
    ).toBeInTheDocument();
  });

  it("navigates across public sidebar routes cleanly", async () => {
    const user = userEvent.setup();
    renderWithAuth("/");

    const sidebar = screen.getByRole("navigation", { name: "Primary navigation" });

    await user.click(within(sidebar).getByRole("link", { name: /Explore/i }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Explore Knowledge" })
    ).toBeInTheDocument();

    await user.click(within(sidebar).getByRole("link", { name: /Search/i }));
    expect(screen.getByRole("heading", { level: 1, name: "Global Search" })).toBeInTheDocument();

    await user.click(within(sidebar).getByRole("link", { name: /Toolkit/i }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Practical Cybersecurity Toolkit" })
    ).toBeInTheDocument();
  });

  it.each([
    ["/explore", "Explore Knowledge"],
    ["/search", "Global Search"],
    ["/resources", "Learning Resources"],
    ["/tools", "Practical Cybersecurity Toolkit"],
    ["/login", "Account Sign In"],
    ["/register", "Create Account"],
    ["/forgot-password", "Forgot Password"],
    ["/reset-password", "Reset Password"],
  ])("renders public route %s without authentication", (path, expectedHeading) => {
    renderWithAuth(path, { isConfigured: false });
    expect(screen.getByRole("heading", { level: 1, name: expectedHeading })).toBeInTheDocument();
  });

  it("redirects anonymous users from /learning to /login", () => {
    renderWithAuth("/learning");
    expect(screen.getByRole("heading", { level: 1, name: "Account Sign In" })).toBeInTheDocument();
  });

  it("redirects anonymous users from /admin to /login", () => {
    renderWithAuth("/admin");
    expect(screen.getByRole("heading", { level: 1, name: "Account Sign In" })).toBeInTheDocument();
  });

  it("shows loading state while auth status is loading on protected routes", () => {
    renderWithAuth("/admin", { status: "loading" });
    expect(screen.getByRole("status")).toHaveTextContent(/Verifying access permissions/i);
    expect(
      screen.queryByRole("heading", { level: 1, name: "Administration & Governance" })
    ).not.toBeInTheDocument();
  });

  it("allows authenticated learner on /learning but denies /admin with 403", () => {
    renderWithAuth("/learning", createAuthenticatedOverrides(["learner"]));
    expect(
      screen.getByRole("heading", { level: 1, name: "Personal Learning Workspace" })
    ).toBeInTheDocument();

    renderWithAuth("/admin", createAuthenticatedOverrides(["learner"]));
    expect(screen.getByRole("alert")).toHaveTextContent("Access Denied (403)");
    expect(
      screen.queryByRole("heading", { level: 1, name: "Administration & Governance" })
    ).not.toBeInTheDocument();
  });

  it("allows authenticated administrator on /admin", () => {
    renderWithAuth("/admin", createAuthenticatedOverrides(["learner", "administrator"]));
    expect(
      screen.getByRole("heading", { level: 1, name: "Administration & Governance" })
    ).toBeInTheDocument();
  });

  it("invokes signOut from the header session menu when authenticated", async () => {
    const user = userEvent.setup();
    const signOut = vi.fn().mockResolvedValue(undefined);
    renderWithAuth("/", {
      ...createAuthenticatedOverrides(["learner"]),
      signOut,
    });

    await user.click(screen.getByRole("button", { name: "Account and session menu" }));
    await user.click(screen.getByRole("menuitem", { name: /Sign Out/i }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("handles unknown routes with a clear 404 fallback page", () => {
    renderWithAuth("/this-route-does-not-exist");

    expect(screen.getByRole("heading", { level: 1, name: "Page Not Found" })).toBeInTheDocument();
    expect(screen.getByText(/\/this-route-does-not-exist/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Return to Overview" })).toHaveAttribute("href", "/");
  });

  it("opens and closes the accessible mobile navigation drawer", async () => {
    const user = userEvent.setup();
    renderWithAuth("/");

    await user.click(screen.getByRole("button", { name: "Open navigation menu" }));

    const mobileNav = screen.getByRole("navigation", { name: "Mobile navigation" });
    expect(mobileNav).toBeInTheDocument();

    await user.click(within(mobileNav).getByRole("link", { name: /Resources/i }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Learning Resources" })
    ).toBeInTheDocument();
  });
});

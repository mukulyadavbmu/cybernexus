import type { Session, User } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/router/routes";
import * as supabaseLib from "@/lib/supabase";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";
import { resetSearchProvider, setSearchProvider } from "@/modules/search/services/searchService";
import type {
  SearchProvider,
  SearchQuery,
  SearchResult,
} from "@/modules/search/types/search.types";

function createAnonAuth(configured = false): AuthContextValue {
  return {
    status: "anonymous",
    isConfigured: configured,
    user: null,
    session: null,
    profile: null,
    roles: [],
    error: null,
    hasRole: () => false,
    signOut: vi.fn().mockResolvedValue(undefined),
    refreshAccount: vi.fn().mockResolvedValue(undefined),
  };
}

function renderToolkitRoute(initialPath: string, auth = createAnonAuth(false)): void {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(appRoutes, { initialEntries: [initialPath] });

  render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </AuthContext.Provider>
  );
}

describe("Phase 9 Practical Toolkit Pages & Search Integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetSearchProvider();
  });

  it("renders /tools with 20 built-in utilities, 26 external tools, search, and execution distinction", async () => {
    const user = userEvent.setup();
    renderToolkitRoute("/tools");

    expect(
      screen.getByRole("heading", { level: 1, name: "Practical Cybersecurity Toolkit" })
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Built-in Utilities \(20\)/i })).toBeInTheDocument();
    expect(
      screen.getByRole("tab", { name: /External Tools Directory \(26\)/i })
    ).toBeInTheDocument();

    const filterInput = screen.getByLabelText("Filter toolkit utilities and external tools");
    await user.type(filterInput, "Wireshark");

    expect(await screen.findByRole("link", { name: "Wireshark" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "JWT Decoder" })).not.toBeInTheDocument();
  });

  it("renders /tools/utilities/subnet-calculator interactively and updates calculations", async () => {
    const user = userEvent.setup();
    renderToolkitRoute("/tools/utilities/subnet-calculator");

    expect(
      screen.getByRole("heading", { level: 1, name: "Subnet Calculator" })
    ).toBeInTheDocument();
    const input = screen.getByLabelText("IPv4 CIDR Block");
    await user.clear(input);
    await user.type(input, "192.168.50.10/26");

    expect(await screen.findByText("192.168.50.0")).toBeInTheDocument();
    expect(screen.getByText("192.168.50.63")).toBeInTheDocument();
    expect(screen.getByText("62")).toBeInTheDocument();
  });

  it("renders /tools/utilities/jwt-decoder with explicit signature non-verification notice and connected published/verified links", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    const conceptResult: SearchResult = {
      id: "c-1",
      entityType: "concept",
      entityId: "11111111-1111-4111-8111-111111111111",
      title: "JSON Web Token Security",
      slug: "jwt-security",
      canonicalIdentifier: "CON-JWT",
      aliases: ["JWT"],
      summary: "Token signing and claim verification controls.",
      snippet: "Token signing controls.",
      matchContext: "exact_title",
      difficulty: "intermediate",
      resourceTypeKey: null,
      resourceTypeLabel: null,
      accessType: null,
      domains: [],
      destinationRoute: "/concepts/jwt-security",
      relevanceScore: 100,
      entityUpdatedAt: "2026-12-04T00:00:00Z",
    };
    const resourceResult: SearchResult = {
      id: "r-1",
      entityType: "resource",
      entityId: "22222222-2222-4222-8222-222222222222",
      title: "RFC 8725 JWT Best Practices",
      slug: "rfc-8725",
      canonicalIdentifier: null,
      aliases: [],
      summary: "IETF RFC for secure JWT validation.",
      snippet: "JWT Best Practices",
      matchContext: "title_match",
      difficulty: "intermediate",
      resourceTypeKey: "rfc_document",
      resourceTypeLabel: "RFC & Internet Standards",
      accessType: "free",
      domains: [],
      destinationRoute: "/resources/rfc-8725",
      relevanceScore: 90,
      entityUpdatedAt: "2026-12-04T00:00:00Z",
    };

    const mockProvider: SearchProvider = {
      id: "mock-toolkit-search",
      label: "Mock Toolkit Search",
      search: vi.fn((q: SearchQuery) =>
        Promise.resolve({
          query: q.query,
          normalizedQuery: q.query,
          results: q.filters?.entityTypes?.includes("concept") ? [conceptResult] : [resourceResult],
          totalCount: 1,
          page: 1,
          pageSize: 3,
          totalPages: 1,
        })
      ),
      suggest: vi.fn().mockResolvedValue([]),
      getFilterFacets: vi.fn().mockResolvedValue({
        domains: [],
        resourceCategories: [],
        difficulties: [],
        accessTypes: [],
      }),
    };
    setSearchProvider(mockProvider);

    renderToolkitRoute("/tools/utilities/jwt-decoder", {
      ...createAnonAuth(true),
      user: { id: "u1" } as User,
      session: { access_token: "t" } as Session,
    });

    expect(screen.getByRole("heading", { level: 1, name: "JWT Decoder" })).toBeInTheDocument();
    expect(screen.getByText(/Signature NOT Verified/i)).toBeInTheDocument();

    expect(await screen.findByText("JSON Web Token Security")).toBeInTheDocument();
    expect(screen.getByText("RFC 8725 JWT Best Practices")).toBeInTheDocument();
  });

  it("renders /tools/directory/wireshark with official links, OS support, CLI guidance, and non-execution notice", () => {
    renderToolkitRoute("/tools/directory/wireshark");

    expect(screen.getByRole("heading", { level: 1, name: "Wireshark" })).toBeInTheDocument();
    expect(screen.getByText(/NOT execute inside CyberNexus/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Official Website/i })).toHaveAttribute(
      "href",
      "https://www.wireshark.org/"
    );
    expect(screen.getByRole("link", { name: /Official Documentation/i })).toHaveAttribute(
      "href",
      "https://www.wireshark.org/docs/"
    );
  });

  it("surfaces matching toolkit utilities and external tools inside /search", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    setSearchProvider({
      id: "mock-toolkit-search-2",
      label: "Mock Toolkit Search 2",
      search: vi.fn().mockResolvedValue({
        query: "nmap",
        normalizedQuery: "nmap",
        results: [],
        totalCount: 0,
        page: 1,
        pageSize: 10,
        totalPages: 1,
      }),
      suggest: vi.fn().mockResolvedValue([]),
      getFilterFacets: vi.fn().mockResolvedValue({
        domains: [],
        resourceCategories: [],
        difficulties: [],
        accessTypes: [],
      }),
    });

    renderToolkitRoute("/search?q=nmap", createAnonAuth(true));

    expect(await screen.findByRole("region", { name: "Toolkit matches" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Nmap/i })).toHaveAttribute(
      "href",
      "/tools/directory/nmap"
    );
  });
});

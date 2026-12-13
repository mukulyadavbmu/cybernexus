import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/router/routes";
import * as supabaseLib from "@/lib/supabase";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";
import { HighlightedSnippet } from "@/modules/search/components/HighlightedSnippet";
import { resetSearchProvider, setSearchProvider } from "@/modules/search/services/searchService";
import type {
  SearchProvider,
  SearchQuery,
  SearchResponse,
} from "@/modules/search/types/search.types";
import { clearRecentSearches, recordRecentSearch } from "@/modules/search/utilities/recentSearches";

const SAMPLE_DOMAIN_ID = "11111111-1111-4111-8111-111111111111";

function createAuthValue(): AuthContextValue {
  return {
    status: "anonymous",
    isConfigured: true,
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

function renderSearchApp(initialPath: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(appRoutes, {
    initialEntries: [initialPath],
  });

  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={createAuthValue()}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </QueryClientProvider>
  );

  return router;
}

describe("Phase 4.5 Search Components & Discovery Workspace", () => {
  beforeEach(() => {
    clearRecentSearches();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetSearchProvider();
    clearRecentSearches();
  });

  it("renders HighlightedSnippet safely using <mark> without HTML injection", () => {
    const { container } = render(
      <HighlightedSnippet
        snippet={
          'Prevent <<HL>>XSS<</HL>> and ignore <<HL>><script>alert("xss")</script><</HL>> payloads'
        }
      />
    );

    const marks = container.querySelectorAll("mark");
    expect(marks).toHaveLength(2);
    expect(marks[0]).toHaveTextContent("XSS");
    expect(marks[1]).toHaveTextContent('<script>alert("xss")</script>');
    expect(container.querySelector("script")).toBeNull();
  });

  it("shows honest unconfigured state when local Supabase is missing", () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(false);
    renderSearchApp("/search?q=cryptography");

    expect(screen.getByRole("heading", { level: 1, name: "Global Search" })).toBeInTheDocument();
    expect(screen.getByText(/Local Supabase not configured/i)).toBeInTheDocument();
  });

  it("supports debounced global combobox autocomplete and keyboard navigation", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);

    const suggestMock = vi.fn().mockResolvedValue([
      {
        entityType: "concept",
        entityId: "22222222-2222-4222-8222-222222222222",
        title: "Broken Object Level Authorization",
        slug: "bola",
        subtitle: "Alias: BOLA",
        destinationRoute: "/concepts/bola",
        matchKind: "exact_alias",
      },
    ]);

    const mockProvider: SearchProvider = {
      id: "mock",
      label: "Mock",
      search: vi.fn().mockResolvedValue({
        query: "bola",
        normalizedQuery: "bola",
        results: [],
        totalCount: 0,
        page: 1,
        pageSize: 12,
        totalPages: 0,
      }),
      suggest: suggestMock,
      getFilterFacets: vi.fn().mockResolvedValue({ domains: [], resourceCategories: [] }),
    };
    setSearchProvider(mockProvider);

    const user = userEvent.setup();
    const router = renderSearchApp("/");

    const combobox = screen.getByRole("combobox", { name: "Global search" });
    await user.click(combobox);
    await user.paste("bo");

    await waitFor(() => {
      expect(suggestMock).toHaveBeenCalledWith("bo", 6);
    });

    const option = await screen.findByText("Broken Object Level Authorization");
    expect(option).toBeInTheDocument();

    await user.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/concepts/bola");
    });
  });

  it("executes full search, entity tabs, domain filters, sorting, and pagination", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);

    const searchMock = vi.fn<(input: SearchQuery) => Promise<SearchResponse>>((input) =>
      Promise.resolve({
        query: input.query,
        normalizedQuery: input.query,
        totalCount: 14,
        page: input.page ?? 1,
        pageSize: input.pageSize ?? 12,
        totalPages: 2,
        results: [
          {
            id: "doc-1",
            entityType: "concept",
            entityId: "concept-1",
            title:
              input.page === 2
                ? "TLS Session Resumption Security"
                : "Cross-Site Scripting Prevention",
            slug: input.page === 2 ? "tls-resumption" : "xss-prevention",
            canonicalIdentifier: input.page === 2 ? "CWE-300" : "CWE-79",
            summary: "Canonical security engineering reference",
            snippet: "Mitigate <<HL>>XSS<</HL>> with strict output encoding.",
            aliases: ["XSS", "Script Injection"],
            domains: [
              {
                id: SAMPLE_DOMAIN_ID,
                slug: "web-and-api-security",
                name: "Web and API Security",
              },
            ],
            difficulty: "intermediate",
            resourceTypeKey: null,
            resourceTypeLabel: null,
            accessType: null,
            destinationRoute: "/concepts/xss-prevention",
            relevanceScore: 950,
            matchContext: "exact_alias",
            entityUpdatedAt: "2026-12-04T00:00:00Z",
          },
        ],
      })
    );

    setSearchProvider({
      id: "mock",
      label: "Mock",
      search: searchMock,
      suggest: vi.fn().mockResolvedValue([]),
      getFilterFacets: vi.fn().mockResolvedValue({
        domains: [
          {
            id: SAMPLE_DOMAIN_ID,
            slug: "web-and-api-security",
            name: "Web and API Security",
          },
        ],
        resourceCategories: [{ key: "documentation", label: "Documentation" }],
      }),
    });

    const user = userEvent.setup();
    renderSearchApp("/search?q=XSS");

    expect(
      await screen.findByRole("link", { name: /Cross-Site Scripting Prevention/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Found/i)).toHaveTextContent("Found 14 results for");
    expect(screen.getByText("Aliases: XSS, Script Injection")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Resources" }));
    await waitFor(() => {
      const lastCall = searchMock.mock.calls.at(-1)?.[0];
      expect(lastCall?.query).toBe("XSS");
      expect(lastCall?.filters?.entityTypes).toEqual(["resource"]);
    });

    await user.selectOptions(screen.getByLabelText("Knowledge Domain"), SAMPLE_DOMAIN_ID);
    await waitFor(() => {
      const lastCall = searchMock.mock.calls.at(-1)?.[0];
      expect(lastCall?.filters?.domainIds).toEqual([SAMPLE_DOMAIN_ID]);
    });

    await user.selectOptions(screen.getByLabelText("Sort Order"), "alphabetical");
    await waitFor(() => {
      const lastCall = searchMock.mock.calls.at(-1)?.[0];
      expect(lastCall?.sortBy).toBe("alphabetical");
    });

    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(
      await screen.findByRole("link", { name: /TLS Session Resumption Security/i })
    ).toBeInTheDocument();
  });

  it("displays recent searches and handles error + empty states cleanly", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    recordRecentSearch("Zero Trust");

    const searchMock = vi
      .fn<(input: SearchQuery) => Promise<SearchResponse>>()
      .mockRejectedValueOnce(new Error("Search connection unavailable"))
      .mockResolvedValueOnce({
        query: "Zero Trust",
        normalizedQuery: "Zero Trust",
        results: [],
        totalCount: 0,
        page: 1,
        pageSize: 12,
        totalPages: 0,
      });

    setSearchProvider({
      id: "mock",
      label: "Mock",
      search: searchMock,
      suggest: vi.fn().mockResolvedValue([]),
      getFilterFacets: vi.fn().mockResolvedValue({ domains: [], resourceCategories: [] }),
    });

    const user = userEvent.setup();
    renderSearchApp("/search");

    expect(screen.getByText(/Enter a search query to discover CyberNexus/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Zero Trust" }));

    expect(await screen.findByText(/Search request failed/i)).toBeInTheDocument();
    expect(screen.getByText(/Search connection unavailable/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Try again/i }));
    expect(
      await screen.findByText(/No published or verified matches for "Zero Trust"/i)
    ).toBeInTheDocument();
  });
});

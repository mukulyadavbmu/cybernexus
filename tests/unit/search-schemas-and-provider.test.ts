import { describe, expect, it, vi } from "vitest";
import type { TypedSupabaseClient } from "@/lib/supabase";
import {
  buildEmptySearchFilters,
  normalizeSearchText,
  searchQuerySchema,
  suggestQuerySchema,
} from "@/modules/search/schemas/search.schemas";
import { createPostgresSearchProvider } from "@/modules/search/services/postgresSearchProvider";
import {
  getSearchProvider,
  resetSearchProvider,
  setSearchProvider,
} from "@/modules/search/services/searchService";
import type { SearchProvider } from "@/modules/search/types/search.types";
import {
  clearRecentSearches,
  getRecentSearches,
  recordRecentSearch,
  removeRecentSearch,
} from "@/modules/search/utilities/recentSearches";

describe("Search schemas & technical query preservation", () => {
  it("normalizes whitespace while preserving technical punctuation", () => {
    expect(normalizeSearchText("  C++   memory   safety  ")).toBe("C++ memory safety");
    expect(normalizeSearchText("C#   .NET")).toBe("C# .NET");
    expect(normalizeSearchText("CVE-2026-9999   HTTP/2")).toBe("CVE-2026-9999 HTTP/2");
    expect(normalizeSearchText("  ../  --  &&  ")).toBe("../ -- &&");
  });

  it("validates allowed and rejected search queries", () => {
    expect(searchQuerySchema.safeParse({ query: "   " }).success).toBe(false);
    expect(searchQuerySchema.safeParse({ query: "x".repeat(201) }).success).toBe(false);

    const valid = searchQuerySchema.parse({
      query: "  C++ '; DROP TABLE concepts;--  ",
      page: 2,
      pageSize: 20,
      sortBy: "recent",
    });
    expect(valid.query).toBe("C++ '; DROP TABLE concepts;--");
    expect(valid.page).toBe(2);
    expect(valid.pageSize).toBe(20);
    expect(valid.sortBy).toBe("recent");
  });

  it("rejects invalid filter UUIDs and oversized pageSize", () => {
    expect(
      searchQuerySchema.safeParse({
        query: "tls",
        filters: { domainIds: ["not-a-uuid"] },
      }).success
    ).toBe(false);

    expect(
      searchQuerySchema.safeParse({
        query: "tls",
        pageSize: 100,
      }).success
    ).toBe(false);
  });

  it("enforces minimum and maximum lengths for autocomplete suggestions", () => {
    expect(suggestQuerySchema.safeParse({ query: "a" }).success).toBe(false);
    expect(suggestQuerySchema.safeParse({ query: "a".repeat(121) }).success).toBe(false);

    const ok = suggestQuerySchema.parse({ query: "  crypt  " });
    expect(ok.query).toBe("crypt");
    expect(ok.limit).toBe(8);
  });
});

describe("Recent search storage helpers", () => {
  it("records, deduplicates case-insensitively, removes, and clears recent terms", () => {
    clearRecentSearches();
    expect(getRecentSearches()).toEqual([]);

    recordRecentSearch("XSS");
    recordRecentSearch("C++");
    recordRecentSearch("xss");
    expect(getRecentSearches()).toEqual(["xss", "C++"]);

    for (let i = 1; i <= 10; i += 1) {
      recordRecentSearch(`Topic ${String(i)}`);
    }
    expect(getRecentSearches()).toHaveLength(8);
    expect(getRecentSearches()[0]).toBe("Topic 10");

    removeRecentSearch("Topic 10");
    expect(getRecentSearches()[0]).toBe("Topic 9");

    clearRecentSearches();
    expect(getRecentSearches()).toEqual([]);
  });

  it("handles localStorage failures gracefully", () => {
    const getItemSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage disabled");
    });

    expect(getRecentSearches()).toEqual([]);
    getItemSpy.mockRestore();
  });
});

describe("PostgresSearchProvider & swappable abstraction", () => {
  it("maps validated filters to search_knowledge RPC arguments and parses rows safely", async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: [
        {
          id: "11111111-1111-1111-1111-111111111111",
          entity_type: "concept",
          entity_id: "22222222-2222-2222-2222-222222222222",
          title: "Broken Object Level Authorization",
          slug: "bola",
          canonical_identifier: "API1:2023",
          summary: "Authorization bypass on object identifiers",
          snippet: "<<HL>>BOLA<</HL>> vulnerability summary",
          aliases_list: ["BOLA", "IDOR"],
          domain_labels: [
            {
              id: "33333333-3333-4333-8333-333333333333",
              slug: "web-and-api-security",
              name: "Web and API Security",
            },
            { invalid: true },
          ],
          difficulty: "intermediate",
          resource_type_key: null,
          resource_type_label: null,
          access_type: null,
          destination_route: "/concepts/bola",
          relevance_score: 912.5,
          match_context: "exact_alias",
          entity_updated_at: "2026-12-04T00:00:00Z",
          total_count: 15,
        },
      ],
      error: null,
    });

    const mockClient = {
      rpc: rpcMock,
    } as unknown as TypedSupabaseClient;

    const provider = createPostgresSearchProvider(() => mockClient);
    const domainUuid = "33333333-3333-4333-8333-333333333333";

    const response = await provider.search({
      query: "BOLA",
      filters: {
        ...buildEmptySearchFilters(),
        entityTypes: ["concept"],
        domainIds: [domainUuid],
      },
      sortBy: "relevance",
      page: 1,
      pageSize: 12,
    });

    expect(rpcMock).toHaveBeenCalledWith("search_knowledge", {
      p_query: "BOLA",
      p_sort_by: "relevance",
      p_page: 1,
      p_page_size: 12,
      p_entity_types: ["concept"],
      p_domain_ids: [domainUuid],
    });

    expect(response.totalCount).toBe(15);
    expect(response.totalPages).toBe(2);
    expect(response.results).toHaveLength(1);
    expect(response.results[0]).toMatchObject({
      entityType: "concept",
      canonicalIdentifier: "API1:2023",
      aliases: ["BOLA", "IDOR"],
      domains: [
        {
          id: domainUuid,
          slug: "web-and-api-security",
          name: "Web and API Security",
        },
      ],
      difficulty: "intermediate",
      resourceTypeKey: null,
      matchContext: "exact_alias",
    });
  });

  it("maps timeout and permission errors clearly", async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: null,
      error: { message: "canceling statement due to statement timeout" },
    });
    const mockClient = { rpc: rpcMock } as unknown as TypedSupabaseClient;
    const provider = createPostgresSearchProvider(() => mockClient);

    await expect(provider.search({ query: "cryptography" })).rejects.toThrow(
      /timed out because the query was too broad/i
    );
  });

  it("supports swapping active SearchProvider implementations cleanly", async () => {
    const customProvider: SearchProvider = {
      id: "custom-mock",
      label: "Custom Search Backend",
      search: (input) =>
        Promise.resolve({
          query: input.query,
          normalizedQuery: normalizeSearchText(input.query),
          results: [],
          totalCount: 0,
          page: 1,
          pageSize: 12,
          totalPages: 0,
        }),
      suggest: () => Promise.resolve([]),
      getFilterFacets: () => Promise.resolve({ domains: [], resourceCategories: [] }),
    };

    try {
      setSearchProvider(customProvider);
      expect(getSearchProvider().id).toBe("custom-mock");
      const res = await getSearchProvider().search({ query: "  C++  " });
      expect(res.normalizedQuery).toBe("C++");
    } finally {
      resetSearchProvider();
    }

    expect(getSearchProvider().id).toBe("postgres-fts-trgm");
  });
});

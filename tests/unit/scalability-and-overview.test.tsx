import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as supabaseLib from "@/lib/supabase";
import type { ConceptRow, DomainRow, ResourceRow, TypedSupabaseClient } from "@/lib/supabase";
import { HomeOverviewPage } from "@/modules/knowledge/pages/HomeOverviewPage";
import {
  createKnowledgeService,
  knowledgeService,
} from "@/modules/knowledge/services/knowledgeService";
import { createResourceService } from "@/modules/resources/services/resourceService";

function makeConcept(index: number): ConceptRow {
  const id = `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
  return {
    id,
    canonical_id: `CNX:NET:C-${String(index)}`,
    slug: `concept-${String(index)}`,
    name: `Concept ${String(index).padStart(4, "0")}`,
    short_description: "Published technical summary",
    parent_concept_id: null,
    primary_domain_id: "dom-1",
    published_revision_id: `rev-${String(index)}`,
    status: "published",
    difficulty: "beginner",
    estimated_minutes: 20,
    created_by: null,
    updated_by: null,
    created_at: "2026-12-13T00:00:00Z",
    updated_at: "2026-12-13T00:00:00Z",
  };
}

function makeResource(index: number): ResourceRow {
  const id = `10000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
  return {
    id,
    slug: `resource-${String(index)}`,
    url: `https://www.rfc-editor.org/rfc/rfc${String(9000 + index)}`,
    canonical_url: `https://www.rfc-editor.org/rfc/rfc${String(9000 + index)}`,
    resource_type_key: "rfc_document",
    current_revision_id: null,
    title: `RFC ${String(9000 + index)}`,
    description: "Verified technical standard",
    publisher: "IETF",
    author: "IETF Authors",
    difficulty: "intermediate",
    access_type: "free",
    language: "en",
    estimated_minutes: 30,
    publication_date: null,
    source_updated_at: null,
    license: null,
    thumbnail_url: null,
    type_metadata: {},
    normalized_doi: null,
    normalized_isbn: null,
    normalized_repo_key: null,
    status: "verified",
    last_verified_at: "2026-12-13T00:00:00Z",
    last_verified_by: null,
    last_verification_method: "automated_http_check",
    last_verification_notes: "Live HTTP 200 verified",
    last_http_status: 200,
    next_review_at: null,
    created_by: null,
    updated_by: null,
    created_at: "2026-12-13T00:00:00Z",
    updated_at: "2026-12-13T00:00:00Z",
  };
}

describe("M12.1 frontend scalability beyond 1,000 rows & live overview metrics", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retrieves >1,150 concepts for a domain via batched membership ranges and <=100-item IN chunks", async () => {
    const concepts = Array.from({ length: 1150 }, (_, idx) => makeConcept(idx + 1));
    const memberships = concepts.map((c, idx) => ({
      concept_id: c.id,
      domain_id: "dom-1",
      membership_type: idx % 5 === 0 ? "secondary" : "primary",
    }));

    const observedInChunkSizes: number[] = [];
    const observedRangeSizes: number[] = [];

    const mockClient = {
      from: (table: string) => {
        const filters: { inIds?: string[] } = {};
        const builder = {
          select: () => builder,
          eq: () => builder,
          not: () => builder,
          order: () => builder,
          in: (col: string, vals: string[]) => {
            if (table === "concepts" && col === "id") {
              observedInChunkSizes.push(vals.length);
              filters.inIds = vals;
            }
            return builder;
          },
          range: (from: number, to: number) => {
            observedRangeSizes.push(to - from + 1);
            if (table === "concept_domain_memberships") {
              return Promise.resolve({
                data: memberships.slice(from, to + 1),
                error: null,
              });
            }
            if (table === "concepts") {
              return Promise.resolve({
                data: concepts.slice(from, to + 1),
                error: null,
              });
            }
            return Promise.resolve({ data: [], error: null });
          },
          then: (resolve: (res: { data: ConceptRow[]; error: null }) => void) => {
            const matched = filters.inIds
              ? concepts.filter((c) => filters.inIds?.includes(c.id))
              : concepts;
            resolve({ data: matched, error: null });
          },
        };
        return builder;
      },
    } as unknown as TypedSupabaseClient;

    const svc = createKnowledgeService(() => mockClient);
    const domainResult = await svc.listConceptsForDomain("dom-1");
    expect(domainResult.totalCount).toBe(1150);
    expect(domainResult.tree).toHaveLength(1150);
    expect(observedInChunkSizes.length).toBe(12); // 11 * 100 + 1 * 50
    expect(Math.max(...observedInChunkSizes)).toBeLessThanOrEqual(100);
    expect(Math.max(...observedRangeSizes)).toBeLessThanOrEqual(1000);

    const allAdminConcepts = await svc.listAllConcepts();
    expect(allAdminConcepts).toHaveLength(1150);

    // Ensure requested page size is clamped cleanly below PostgREST api.max_rows = 1000
    const paged = await svc.listAdminConceptsPaginated({ page: 2, pageSize: 5000 });
    expect(paged.pageSize).toBe(100);
  });

  it("paginates admin resources safely past 1,150 records and clamps paginated page sizes", async () => {
    const resources = Array.from({ length: 1150 }, (_, idx) => makeResource(idx + 1));
    const observedRanges: [number, number][] = [];

    const mockClient = {
      from: () => {
        const builder = {
          select: (_cols?: string, opts?: { count?: string }) => {
            const countRequested = opts?.count === "exact";
            const inner = {
              eq: () => inner,
              in: () => inner,
              lte: () => inner,
              or: () => inner,
              order: () => inner,
              range: (from: number, to: number) => {
                observedRanges.push([from, to]);
                return Promise.resolve({
                  data: resources.slice(from, to + 1),
                  count: countRequested ? resources.length : null,
                  error: null,
                });
              },
            };
            return inner;
          },
        };
        return builder;
      },
    } as unknown as TypedSupabaseClient;

    const svc = createResourceService(() => mockClient);
    const allResources = await svc.listAdminResources();
    expect(allResources).toHaveLength(1150);
    expect(observedRanges).toEqual([
      [0, 499],
      [500, 999],
      [1000, 1499],
    ]);

    const pageRes = await svc.listAdminResourcesPaginated({ page: 3, pageSize: 2500 });
    expect(pageRes.pageSize).toBe(100);
    expect(pageRes.totalCount).toBe(1150);
    expect(pageRes.items).toHaveLength(100);
  });

  it("renders live database-backed catalogue counts and featured domains on HomeOverviewPage", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);

    const featuredDomain: DomainRow = {
      id: "dom-net",
      name: "Networking and Network Security",
      slug: "networking-and-network-security",
      description: "Protocols, transport security, packet analysis, and defenses.",
      icon: "network",
      display_order: 4,
      status: "published",
      created_by: null,
      updated_by: null,
      created_at: "2026-12-03T00:00:00Z",
      updated_at: "2026-12-03T00:00:00Z",
    };

    vi.spyOn(knowledgeService, "getOverviewMetrics").mockResolvedValue({
      publishedDomains: 30,
      publishedConcepts: 185,
      verifiedResources: 52,
      featuredDomains: [featuredDomain],
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <HomeOverviewPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("185")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("52")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Networking and Network Security/i })).toHaveAttribute(
      "href",
      "/domains/networking-and-network-security"
    );
    expect(screen.queryByText(/placeholder routes/i)).not.toBeInTheDocument();
  });
});

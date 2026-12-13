import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/router/routes";
import * as supabaseLib from "@/lib/supabase";
import type { ResourceRow } from "@/lib/supabase";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";
import { ResourceAdminPanel } from "@/modules/admin/components/ResourceAdminPanel";
import * as knowledgeQueries from "@/modules/knowledge/hooks/useKnowledgeQueries";
import { ResourceStatusBadge } from "@/modules/resources/components/ResourceBadges";
import { ResourceCard } from "@/modules/resources/components/ResourceCard";
import { ConceptResourcesSection } from "@/modules/resources/components/ConceptResourcesSection";
import { resourceService } from "@/modules/resources/services/resourceService";

function makeResource(overrides: Partial<ResourceRow> & { id: string; slug: string }): ResourceRow {
  return {
    access_type: "free",
    author: "IETF Authors",
    canonical_url: `https://datatracker.ietf.org/${overrides.slug}`,
    created_at: "2026-12-03T00:00:00Z",
    created_by: null,
    current_revision_id: null,
    description: "Transport Layer Security specification",
    difficulty: "advanced",
    estimated_minutes: 60,
    language: "en",
    last_http_status: null,
    last_verification_method: "manual_admin_review",
    last_verification_notes: "Verified against ietf.org",
    last_verified_at: "2026-12-03T00:00:00Z",
    last_verified_by: null,
    license: "IETF Trust",
    next_review_at: null,
    normalized_doi: null,
    normalized_isbn: null,
    normalized_repo_key: null,
    publication_date: "2018-08-01",
    publisher: "IETF",
    resource_type_key: "rfc_document",
    source_updated_at: null,
    status: "verified",
    thumbnail_url: null,
    title: "RFC 8446: TLS 1.3",
    type_metadata: { issuing_organization: "IETF", standard_identifier: "RFC 8446" },
    updated_at: "2026-12-03T00:00:00Z",
    updated_by: null,
    url: `https://datatracker.ietf.org/${overrides.slug}`,
    ...overrides,
  };
}

function createAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    status: "anonymous",
    isConfigured: true,
    user: null,
    session: null,
    profile: null,
    roles: [],
    error: null,
    hasRole: (role) => (overrides.roles ?? []).includes(role),
    signOut: vi.fn().mockResolvedValue(undefined),
    refreshAccount: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("Phase 4.4 resource components and discovery routes", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("displays distinct badges for unverified, verified, needs_review, broken, and archived states", () => {
    render(
      <div>
        <ResourceStatusBadge status="unverified" />
        <ResourceStatusBadge status="verified" />
        <ResourceStatusBadge status="needs_review" />
        <ResourceStatusBadge status="broken" />
        <ResourceStatusBadge status="archived" />
      </div>
    );

    expect(screen.getByText("Unverified")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("Needs Review")).toBeInTheDocument();
    expect(screen.getByText("Broken")).toBeInTheDocument();
    expect(screen.getByText("Archived")).toBeInTheDocument();
  });

  it("renders ResourceCard with safe external link and detail route link", () => {
    const resource = makeResource({ id: "r1", slug: "rfc-8446" });
    render(
      <MemoryRouter>
        <ResourceCard resource={resource} categoryLabel="RFC & Internet Standards" />
      </MemoryRouter>
    );

    expect(screen.getByRole("link", { name: "RFC 8446: TLS 1.3" })).toHaveAttribute(
      "href",
      "/resources/rfc-8446"
    );
    expect(screen.getByRole("link", { name: /Open Source/i })).toHaveAttribute(
      "href",
      resource.url
    );
  });

  it("explicitly indicates when a concept has no verified resources per SRS FR-042", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(resourceService, "listResourcesForConcept").mockResolvedValue([]);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ConceptResourcesSection conceptId="c-1" />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(
      await screen.findByText(
        /No verified learning resources are currently linked to this concept/i
      )
    ).toBeInTheDocument();
  });

  it("renders paginated /resources directory, supports filters, and renders /resources/:slug details", async () => {
    const user = userEvent.setup();
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);

    const rfc = makeResource({ id: "r1", slug: "rfc-8446", title: "RFC 8446: TLS 1.3" });
    vi.spyOn(resourceService, "listCategories").mockResolvedValue([
      {
        key: "rfc_document",
        label: "RFC & Internet Standards",
        description: "IETF RFCs",
        display_order: 12,
        is_active: true,
        created_at: "2026-12-03T00:00:00Z",
      },
    ]);
    const listSpy = vi.spyOn(resourceService, "listVerifiedResources").mockResolvedValue({
      items: [rfc],
      totalCount: 1,
      page: 1,
      pageSize: 12,
      totalPages: 1,
    });
    vi.spyOn(resourceService, "getVerifiedResourceBySlug").mockResolvedValue({
      resource: rfc,
      category: {
        key: "rfc_document",
        label: "RFC & Internet Standards",
        description: "IETF RFCs",
        display_order: 12,
        is_active: true,
        created_at: "2026-12-03T00:00:00Z",
      },
      concepts: [
        {
          association: {
            concept_id: "c1",
            resource_id: "r1",
            association_type: "specification",
            relevance_description: "Primary normative specification",
            display_order: 0,
            created_by: null,
            created_at: "2026-12-03T00:00:00Z",
          },
          concept: {
            id: "c1",
            slug: "tls-13",
            name: "TLS 1.3",
            short_description: "Encrypted transport",
            status: "published",
          },
        },
      ],
    });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter(appRoutes, { initialEntries: ["/resources"] });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={createAuthValue()}>
          <RouterProvider router={router} />
        </AuthContext.Provider>
      </QueryClientProvider>
    );

    expect(await screen.findByRole("link", { name: "RFC 8446: TLS 1.3" })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Category"), "rfc_document");
    expect(listSpy).toHaveBeenCalledWith(
      expect.objectContaining({ resourceTypeKey: "rfc_document" })
    );

    await user.click(screen.getByRole("link", { name: "RFC 8446: TLS 1.3" }));
    expect(await screen.findByText("Category-Specific Metadata")).toBeInTheDocument();
    expect(screen.getByText("Primary normative specification")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "TLS 1.3" })).toHaveAttribute(
      "href",
      "/concepts/tls-13"
    );
  });

  it("renders unconfigured empty state cleanly on /resources and /resources/:slug", () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(false);
    for (const path of ["/resources", "/resources/rfc-8446"]) {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
      const { unmount } = render(
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={createAuthValue({ isConfigured: false })}>
            <RouterProvider router={router} />
          </AuthContext.Provider>
        </QueryClientProvider>
      );
      expect(screen.getByText(/Local Supabase not configured/i)).toBeInTheDocument();
      unmount();
    }
  });

  it("renders error & loading states cleanly on /resources", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(resourceService, "listCategories").mockResolvedValue([]);
    vi.spyOn(resourceService, "listVerifiedResources").mockRejectedValue(
      new Error("Database offline")
    );

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const router = createMemoryRouter(appRoutes, { initialEntries: ["/resources"] });
    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={createAuthValue()}>
          <RouterProvider router={router} />
        </AuthContext.Provider>
      </QueryClientProvider>
    );

    expect(await screen.findByText(/Unable to load learning resources/i)).toBeInTheDocument();
    expect(screen.getByText(/Database offline/i)).toBeInTheDocument();
  });

  it("supports admin resource creation, duplicate detection, and verification workflows", async () => {
    const user = userEvent.setup();
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(knowledgeQueries, "useAdminConceptsPaginatedQuery").mockReturnValue({
      data: {
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 25,
        totalPages: 1,
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof knowledgeQueries.useAdminConceptsPaginatedQuery>);

    vi.spyOn(resourceService, "listCategories").mockResolvedValue([
      {
        key: "book",
        label: "Books",
        description: "Textbooks",
        display_order: 2,
        is_active: true,
        created_at: "2026-12-03T00:00:00Z",
      },
    ]);

    const unverifiedRes = makeResource({
      id: "res-draft",
      slug: "crypto-book",
      title: "Crypto Book",
      status: "unverified",
      resource_type_key: "book",
    });

    vi.spyOn(resourceService, "listAdminResourcesPaginated").mockResolvedValue({
      items: [unverifiedRes],
      totalCount: 1,
      page: 1,
      pageSize: 25,
      totalPages: 1,
    });
    vi.spyOn(resourceService, "findDuplicateCandidates").mockResolvedValue([
      {
        resource_id: "existing-id",
        slug: "existing-crypto",
        title: "Existing Crypto Mirror",
        url: "https://example.org/crypto-book",
        canonical_url: "https://example.org/crypto-book",
        status: "verified",
        resource_type_key: "book",
        match_reason: "same_isbn",
      },
    ]);
    vi.spyOn(resourceService, "createResource").mockResolvedValue(unverifiedRes);
    vi.spyOn(resourceService, "getAdminResourceDetail").mockResolvedValue({
      resource: unverifiedRes,
      category: null,
      revisions: [],
      verifications: [],
      concepts: [],
    });
    const verifySpy = vi
      .spyOn(resourceService, "verifyResource")
      .mockResolvedValue({ ...unverifiedRes, status: "verified" });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ResourceAdminPanel />
      </QueryClientProvider>
    );

    await user.click(await screen.findByRole("button", { name: /New Resource/i }));
    await user.click(screen.getByLabelText("Title"));
    await user.paste("Crypto Book");
    await user.click(screen.getByLabelText("Destination URL"));
    await user.paste("https://example.org/crypto-book");

    await user.click(screen.getByRole("button", { name: /Check Duplicates/i }));
    expect(await screen.findByText(/Existing Crypto Mirror/i)).toBeInTheDocument();
    expect(screen.getByText("same_isbn")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Create Resource/i }));
    await screen.findByText(/Verification & Lifecycle Controls/i);

    await user.click(screen.getByLabelText("Verification Notes"));
    await user.paste("Checked publisher authority");
    await user.click(screen.getByRole("button", { name: "Verify Resource" }));

    expect(verifySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        resourceId: "res-draft",
        targetStatus: "verified",
        verificationNotes: "Checked publisher authority",
      })
    );
  });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/router/routes";
import * as supabaseLib from "@/lib/supabase";
import type { ConceptRevisionRow, ConceptRow } from "@/lib/supabase";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";
import { RevisionDiffViewer } from "@/modules/content/components/RevisionDiffViewer";
import { ConceptTree } from "@/modules/knowledge/components/ConceptTree";
import { buildConceptTree } from "@/modules/knowledge/services/knowledgeService";
import { SafeMarkdownView } from "@/shared/components/safe-markdown-view";

function makeConcept(overrides: Partial<ConceptRow> & { id: string; name: string }): ConceptRow {
  return {
    canonical_id: `cn.${overrides.id}`,
    created_at: "2026-12-03T00:00:00Z",
    created_by: null,
    difficulty: "intermediate",
    estimated_minutes: 15,
    parent_concept_id: null,
    primary_domain_id: "dom-1",
    published_revision_id: null,
    short_description: "Concept summary",
    slug: overrides.id,
    status: "published",
    updated_at: "2026-12-03T00:00:00Z",
    updated_by: null,
    ...overrides,
  };
}

function makeRevision(
  overrides: Partial<ConceptRevisionRow> & { id: string; revision_number: number }
): ConceptRevisionRow {
  return {
    author_id: "admin-1",
    based_on_revision_id: null,
    body_markdown: "# Heading\nParagraph text",
    change_summary: "Initial",
    concept_id: "c1",
    created_at: "2026-12-03T00:00:00Z",
    difficulty: "beginner",
    estimated_minutes: 10,
    examples: [],
    learning_objectives: [],
    published_at: null,
    published_by: null,
    review_notes: "",
    reviewed_at: null,
    reviewed_by: null,
    sections: [],
    status: "draft",
    submitted_at: null,
    submitted_by: null,
    summary: "Summary",
    title: "Title",
    ...overrides,
  };
}

describe("Phase 4.3 knowledge & content components", () => {
  it("renders arbitrary-depth recursive ConceptTree with deep nesting collapsed by default and toggles cleanly", async () => {
    const user = userEvent.setup();
    const nodes = buildConceptTree([
      makeConcept({ id: "root", name: "Authentication" }),
      makeConcept({ id: "child-1", name: "Multi-Factor Auth", parent_concept_id: "root" }),
      makeConcept({ id: "child-2", name: "FIDO2 WebAuthn", parent_concept_id: "child-1" }),
      makeConcept({ id: "child-3", name: "CTAP2 Protocol", parent_concept_id: "child-2" }),
    ]);

    render(
      <MemoryRouter>
        <ConceptTree nodes={nodes} />
      </MemoryRouter>
    );

    expect(screen.getByRole("link", { name: "Authentication" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Multi-Factor Auth" })).toBeInTheDocument();
    // Depth >= 1 nodes stay collapsed initially so huge nested hierarchies do not overwhelm the page
    expect(screen.queryByRole("link", { name: "FIDO2 WebAuthn" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "CTAP2 Protocol" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Expand All" }));
    expect(screen.getByRole("link", { name: "CTAP2 Protocol" })).toBeInTheDocument();

    const collapseRoot = screen.getByRole("button", { name: "Collapse Authentication" });
    await user.click(collapseRoot);
    expect(screen.queryByRole("link", { name: "Multi-Factor Auth" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Expand Authentication" }));
    expect(screen.getByRole("link", { name: "CTAP2 Protocol" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Collapse All" }));
    expect(screen.queryByRole("link", { name: "Multi-Factor Auth" })).not.toBeInTheDocument();
  });

  it("renders SafeMarkdownView without dangerouslySetInnerHTML and strips unsafe URLs", () => {
    const markdown = [
      "# Security Model",
      "",
      "Click [Safe Link](https://example.org/docs) or [Unsafe Link](javascript:alert(1)).",
      "",
      "<script>window.__xss = true;</script>",
    ].join("\n");

    render(<SafeMarkdownView markdown={markdown} />);

    expect(screen.getByRole("heading", { level: 2, name: "Security Model" })).toBeInTheDocument();
    const safeLink = screen.getByRole("link", { name: "Safe Link" });
    expect(safeLink).toHaveAttribute("href", "https://example.org/docs");
    expect(screen.queryByRole("link", { name: "Unsafe Link" })).not.toBeInTheDocument();
    expect(screen.getByText(/Unsafe Link/)).toBeInTheDocument();
    expect(document.querySelector("script")).toBeNull();
  });

  it("renders RevisionDiffViewer with field and line diffs", () => {
    const base = makeRevision({
      id: "r1",
      revision_number: 1,
      title: "PKI Basics",
      body_markdown: "Line A\nLine B",
    });
    const target = makeRevision({
      id: "r2",
      revision_number: 2,
      status: "published",
      title: "PKI Architecture",
      body_markdown: "Line A\nLine B Revised\nLine C",
    });

    render(<RevisionDiffViewer baseRevision={base} targetRevision={target} />);

    expect(screen.getByText(/Revision Comparison: v1 vs v2/)).toBeInTheDocument();
    expect(screen.getByText("Changes detected")).toBeInTheDocument();
    expect(screen.getByText("PKI Basics")).toBeInTheDocument();
    expect(screen.getByText("PKI Architecture")).toBeInTheDocument();
    expect(screen.getByText(/\+ Line C/)).toBeInTheDocument();
  });

  it("renders unconfigured empty states cleanly on /explore, /domains/:slug, and /concepts/:slug", () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(false);
    const authValue: AuthContextValue = {
      status: "anonymous",
      isConfigured: false,
      user: null,
      session: null,
      profile: null,
      roles: [],
      error: null,
      hasRole: () => false,
      signOut: vi.fn().mockResolvedValue(undefined),
      refreshAccount: vi.fn().mockResolvedValue(undefined),
    };
    const paths = ["/explore", "/domains/cryptography", "/concepts/zero-trust"];
    for (const path of paths) {
      const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
      const { unmount } = render(
        <QueryClientProvider client={queryClient}>
          <AuthContext.Provider value={authValue}>
            <RouterProvider router={router} />
          </AuthContext.Provider>
        </QueryClientProvider>
      );

      expect(screen.getByText(/Local Supabase not configured/i)).toBeInTheDocument();
      unmount();
    }
    vi.restoreAllMocks();
  });
});

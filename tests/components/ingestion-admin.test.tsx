import type { Session, User } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/router/routes";
import * as supabaseLib from "@/lib/supabase";
import type { IngestionItemRow, IngestionJobRow } from "@/lib/supabase";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";
import { ingestionService } from "@/modules/ingestion/services/ingestionService";
import { knowledgeService } from "@/modules/knowledge/services/knowledgeService";
import { resourceService } from "@/modules/resources/services/resourceService";

const JOB_ID = "99999999-1111-4111-8111-111111111111";
const ITEM_AWAITING_ID = "aaaa1111-1111-4111-8111-111111111111";
const ITEM_APPROVED_ID = "bbbb2222-2222-4222-8222-222222222222";
const ITEM_FAILED_ID = "cccc3333-3333-4333-8333-333333333333";

function createAuthState(role: "learner" | "administrator"): AuthContextValue {
  return {
    status: "authenticated",
    isConfigured: true,
    user: { id: "88888888-bbbb-4888-8888-888888888888", email: `${role}@example.invalid` } as User,
    session: { access_token: "test" } as Session,
    profile: {
      id: "88888888-bbbb-4888-8888-888888888888",
      display_name: role === "administrator" ? "Admin User" : "Learner User",
      timezone: "UTC",
      avatar_path: null,
      created_at: "2026-12-03T00:00:00Z",
      updated_at: "2026-12-04T00:00:00Z",
    },
    roles: [role],
    error: null,
    hasRole: (r) => r === role,
    signOut: vi.fn().mockResolvedValue(undefined),
    refreshAccount: vi.fn().mockResolvedValue(undefined),
  };
}

function renderAdminRoute(auth: AuthContextValue): void {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(appRoutes, { initialEntries: ["/admin"] });

  render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </AuthContext.Provider>
  );
}

const sampleJob: IngestionJobRow = {
  id: JOB_ID,
  source_type: "json_import",
  target_entity_type: "mixed",
  source_name: "seed-import.json",
  source_mime_type: "application/json",
  source_size_bytes: 1024,
  source_checksum_sha256: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  submitted_url: null,
  ai_provider_label: null,
  status: "partially_approved",
  total_items: 3,
  valid_items: 2,
  invalid_items: 1,
  approved_items: 1,
  rejected_items: 0,
  published_items: 0,
  failed_items: 1,
  error_summary: null,
  metadata: {},
  submitted_by: "88888888-bbbb-4888-8888-888888888888",
  reviewed_by: "88888888-bbbb-4888-8888-888888888888",
  created_at: "2026-12-04T12:00:00Z",
  updated_at: "2026-12-04T12:05:00Z",
};

const sampleItems: IngestionItemRow[] = [
  {
    id: ITEM_AWAITING_ID,
    job_id: JOB_ID,
    row_index: 0,
    target_type: "concept",
    source_type: "json_import",
    title_preview: "Mutual TLS Authentication",
    slug_candidate: "mutual-tls-authentication",
    submitted_url: null,
    canonical_url: null,
    raw_payload: {},
    normalized_payload: {},
    validation_status: "valid",
    validation_errors: [],
    duplicate_candidates: [],
    has_duplicates: false,
    workflow_status: "awaiting_review",
    submitted_by: "88888888-bbbb-4888-8888-888888888888",
    reviewed_by: null,
    reviewed_at: null,
    review_notes: "",
    published_concept_id: null,
    published_revision_id: null,
    published_resource_id: null,
    published_at: null,
    publish_error: null,
    created_at: "2026-12-04T12:00:00Z",
    updated_at: "2026-12-04T12:00:00Z",
  },
  {
    id: ITEM_APPROVED_ID,
    job_id: JOB_ID,
    row_index: 1,
    target_type: "resource",
    source_type: "ai_generated",
    title_preview: "RFC 8446 Walkthrough",
    slug_candidate: "rfc-8446-walkthrough",
    submitted_url: "https://datatracker.ietf.org/doc/html/rfc8446",
    canonical_url: "https://datatracker.ietf.org/doc/html/rfc8446",
    raw_payload: {},
    normalized_payload: {},
    validation_status: "valid",
    validation_errors: [],
    duplicate_candidates: [],
    has_duplicates: false,
    workflow_status: "approved",
    submitted_by: "88888888-bbbb-4888-8888-888888888888",
    reviewed_by: "88888888-bbbb-4888-8888-888888888888",
    reviewed_at: "2026-12-04T12:04:00Z",
    review_notes: "Verified authoritative link.",
    published_concept_id: null,
    published_revision_id: null,
    published_resource_id: null,
    published_at: null,
    publish_error: null,
    created_at: "2026-12-04T12:00:00Z",
    updated_at: "2026-12-04T12:04:00Z",
  },
  {
    id: ITEM_FAILED_ID,
    job_id: JOB_ID,
    row_index: 2,
    target_type: "resource",
    source_type: "csv_import",
    title_preview: "Blocked Metadata Target",
    slug_candidate: "blocked-metadata-target",
    submitted_url: null,
    canonical_url: null,
    raw_payload: {},
    normalized_payload: {},
    validation_status: "invalid",
    validation_errors: [
      "Destination URL is missing or rejected by SSRF/external HTTP(S) validation.",
    ],
    duplicate_candidates: [],
    has_duplicates: false,
    workflow_status: "failed",
    submitted_by: "88888888-bbbb-4888-8888-888888888888",
    reviewed_by: null,
    reviewed_at: null,
    review_notes: "",
    published_concept_id: null,
    published_revision_id: null,
    published_resource_id: null,
    published_at: null,
    publish_error: null,
    created_at: "2026-12-04T12:00:00Z",
    updated_at: "2026-12-04T12:00:00Z",
  },
];

describe("Admin Ingestion & Staging Workspace", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("denies learner accounts from /admin dashboard", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    renderAdminRoute(createAuthState("learner"));

    expect(await screen.findByText(/Access Denied \(403\)/i)).toBeInTheDocument();
    expect(screen.getByText(/requires the "administrator" role/i)).toBeInTheDocument();
  });

  it("renders status summary bar, ingestion queue, batch import preview, and controlled URL SSRF rejection", async () => {
    const user = userEvent.setup();
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);

    vi.spyOn(knowledgeService, "listAllDomains").mockResolvedValue([]);
    vi.spyOn(knowledgeService, "listAllConcepts").mockResolvedValue([]);
    vi.spyOn(resourceService, "listCategories").mockResolvedValue([
      {
        key: "official_documentation",
        label: "Official Documentation",
        description: "Docs",
        display_order: 1,
        is_active: true,
        created_at: "2026-12-03T00:00:00Z",
      },
    ]);

    vi.spyOn(ingestionService, "getAdminActivitySummary").mockResolvedValue({
      domains_published: 30,
      concepts_published: 12,
      concepts_draft: 2,
      revisions_pending: 1,
      resources_verified: 8,
      resources_unverified: 1,
      ingestion_jobs_total: 1,
      ingestion_items_awaiting_review: 1,
      ingestion_items_approved: 1,
      ingestion_items_rejected: 0,
      ingestion_items_failed: 1,
      ingestion_items_published: 0,
    });
    vi.spyOn(ingestionService, "listJobs").mockResolvedValue([sampleJob]);
    vi.spyOn(ingestionService, "listItems").mockResolvedValue(sampleItems);
    vi.spyOn(ingestionService, "listJobEvents").mockResolvedValue([]);

    const awaitingItem = sampleItems[0];
    if (!awaitingItem) throw new Error("Expected sample item");
    const reviewSpy = vi.spyOn(ingestionService, "reviewItems").mockResolvedValue([awaitingItem]);
    const publishSpy = vi.spyOn(ingestionService, "publishApprovedItems").mockResolvedValue({
      succeededIds: [ITEM_APPROVED_ID],
      failedItems: [],
      items: [],
    });

    renderAdminRoute(createAuthState("administrator"));

    expect(await screen.findByText(/30 domains/i)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Ingestion & Staging" }));

    expect(await screen.findByText("Mutual TLS Authentication")).toBeInTheDocument();
    expect(screen.getByText("RFC 8446 Walkthrough")).toBeInTheDocument();
    expect(screen.getByText("Blocked Metadata Target")).toBeInTheDocument();

    // Only approved item shows Publish Live; failed item never offers Approve/Publish
    const publishLiveButtons = screen.getAllByRole("button", { name: "Publish Live" });
    expect(publishLiveButtons).toHaveLength(1);
    const publishBtn = publishLiveButtons[0];
    if (!publishBtn) throw new Error("Expected Publish Live button");

    await user.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => {
      expect(reviewSpy).toHaveBeenCalledWith([ITEM_AWAITING_ID], "approved", "");
    });

    await user.click(publishBtn);
    await waitFor(() => {
      expect(publishSpy).toHaveBeenCalledWith([ITEM_APPROVED_ID], "published", false);
    });

    // Switch to Batch Import tab and verify preview isolates sample JSON cleanly
    await user.click(screen.getByRole("button", { name: "JSON / CSV Batch Import" }));
    await user.click(screen.getByRole("button", { name: "Load Sample Concept JSON" }));
    expect(await screen.findByText("Least Privilege Access Control")).toBeInTheDocument();

    // Switch to Controlled URL Submission and verify client SSRF rejection message
    await user.click(screen.getByRole("button", { name: "Controlled URL Submission" }));
    const urlInput = screen.getByLabelText("Destination URL");
    await user.type(urlInput, "http://127.0.0.1:8080/admin");
    expect(await screen.findByText(/IPv4 addresses are blocked/i)).toBeInTheDocument();
  });
});

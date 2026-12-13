import { describe, expect, it, vi } from "vitest";
import type { ResourceRow, TypedSupabaseClient } from "@/lib/supabase";
import {
  ALLOWED_RESOURCE_TRANSITIONS,
  resourceInputSchema,
  validateResourceTypeMetadata,
  verifyResourceInputSchema,
} from "@/modules/resources/schemas/resource.schemas";
import { createResourceService } from "@/modules/resources/services/resourceService";
import {
  extractRepositoryIdentity,
  normalizeCanonicalUrl,
  normalizeDoi,
  normalizeIsbn,
  validateExternalResourceUrl,
} from "@/modules/resources/utilities/urlSecurity";

function makeResource(overrides: Partial<ResourceRow> & { id: string; slug: string }): ResourceRow {
  return {
    access_type: "free",
    author: "E. Rescorla",
    canonical_url: `https://example.org/${overrides.slug}`,
    created_at: "2026-12-03T00:00:00Z",
    created_by: null,
    current_revision_id: null,
    description: "Authoritative reference",
    difficulty: "intermediate",
    estimated_minutes: 45,
    language: "en",
    last_http_status: null,
    last_verification_method: "manual_admin_review",
    last_verification_notes: "Verified by admin",
    last_verified_at: "2026-12-03T00:00:00Z",
    last_verified_by: null,
    license: "MIT",
    next_review_at: null,
    normalized_doi: null,
    normalized_isbn: null,
    normalized_repo_key: null,
    publication_date: "2024-01-01",
    publisher: "IETF",
    resource_type_key: "rfc_document",
    source_updated_at: null,
    status: "verified",
    thumbnail_url: null,
    title: "RFC Resource",
    type_metadata: {},
    updated_at: "2026-12-03T00:00:00Z",
    updated_by: null,
    url: `https://example.org/${overrides.slug}`,
    ...overrides,
  };
}

describe("URL security, canonical normalization, and resource schemas", () => {
  it("accepts public external URLs and rejects SSRF, credentials, and private hosts", () => {
    expect(validateExternalResourceUrl("https://datatracker.ietf.org/doc/html/rfc8446").valid).toBe(
      true
    );
    expect(validateExternalResourceUrl("http://localhost:3000/test").valid).toBe(false);
    expect(validateExternalResourceUrl("http://127.0.0.1:54321/api").valid).toBe(false);
    expect(validateExternalResourceUrl("http://169.254.169.254/latest/meta-data/").valid).toBe(
      false
    );
    expect(validateExternalResourceUrl("http://10.0.0.10/").valid).toBe(false);
    expect(validateExternalResourceUrl("http://172.16.0.1/").valid).toBe(false);
    expect(validateExternalResourceUrl("http://192.168.1.1/").valid).toBe(false);
    expect(validateExternalResourceUrl("http://[::1]/").valid).toBe(false);
    expect(validateExternalResourceUrl("http://2130706433/").valid).toBe(false);
    expect(validateExternalResourceUrl("https://admin:secret@example.org/").valid).toBe(false);
    expect(validateExternalResourceUrl("javascript:alert(1)").valid).toBe(false);
  });

  it("normalizes canonical URLs conservatively while keeping identifying query params", () => {
    expect(
      normalizeCanonicalUrl("https://OWASP.org:443/www-project-top-ten/?utm_source=x&id=42")
    ).toBe("https://owasp.org/www-project-top-ten?id=42");
    expect(normalizeCanonicalUrl("http://Example.COM:80/")).toBe("http://example.com/");
    expect(normalizeDoi("https://doi.org/10.1145/1234.5678")).toBe("10.1145/1234.5678");
    expect(normalizeIsbn("978-0-470-47424-2")).toBe("9780470474242");
    expect(extractRepositoryIdentity("https://github.com/OWASP/ASVS.git")).toBe(
      "github.com/owasp/asvs"
    );
  });

  it("validates category-specific metadata and verification workflow rules", () => {
    expect(
      validateResourceTypeMetadata("book", {
        isbn: "978-0-470-47424-2",
        edition: "1st",
        series: "",
      })
    ).toEqual({
      isbn: "978-0-470-47424-2",
      edition: "1st",
    });

    expect(() => validateResourceTypeMetadata("research_paper", { doi: "not-a-doi" })).toThrow();

    expect(() =>
      validateResourceTypeMetadata("tool_reference", { official_website: "http://127.0.0.1/tool" })
    ).toThrow();

    const validInput = resourceInputSchema.safeParse({
      slug: "tls-13-rfc",
      url: "https://datatracker.ietf.org/doc/html/rfc8446",
      resourceTypeKey: "rfc_document",
      title: "RFC 8446 TLS 1.3",
      accessType: "free",
    });
    expect(validInput.success).toBe(true);

    const missingVerifyNotes = verifyResourceInputSchema.safeParse({
      resourceId: "11111111-1111-4111-8111-111111111111",
      targetStatus: "verified",
      verificationNotes: "   ",
    });
    expect(missingVerifyNotes.success).toBe(false);

    expect(ALLOWED_RESOURCE_TRANSITIONS.archived).not.toContain("verified");
    expect(ALLOWED_RESOURCE_TRANSITIONS.archived).toContain("needs_review");
  });

  it("executes paginated discovery, duplicate checks, verification, and associations cleanly", async () => {
    const sample = makeResource({ id: "res-1", slug: "rfc-8446" });
    const range = vi.fn().mockResolvedValue({ data: [sample], count: 1, error: null });
    const order = vi.fn().mockReturnValue({ range });
    const eqStatus = vi.fn().mockReturnValue({ eq: vi.fn(), order, range });
    const select = vi.fn().mockReturnValue({ eq: eqStatus });
    const upsert = vi.fn().mockResolvedValue({ error: null });
    const deleteEq2 = vi.fn().mockResolvedValue({ error: null });
    const deleteEq1 = vi.fn().mockReturnValue({ eq: deleteEq2 });

    const rpc = vi.fn().mockResolvedValue({ data: sample, error: null });
    const fakeClient = {
      from: vi.fn((table: string) => {
        if (table === "concept_resources") {
          return {
            upsert,
            delete: vi.fn().mockReturnValue({ eq: deleteEq1 }),
          };
        }
        return { select };
      }),
      rpc,
    } as unknown as TypedSupabaseClient;

    const service = createResourceService(() => fakeClient);

    const pageResult = await service.listVerifiedResources({ page: 1, pageSize: 12 });
    expect(pageResult.items).toHaveLength(1);
    expect(pageResult.totalCount).toBe(1);
    expect(range).toHaveBeenCalledWith(0, 11);

    await service.verifyResource({
      resourceId: "11111111-1111-4111-8111-111111111111",
      targetStatus: "verified",
      verificationMethod: "manual_admin_review",
      verificationNotes: "Checked authoritative publisher",
      checkOutcome: "manual",
      nextReviewAt: null,
    });
    expect(rpc).toHaveBeenCalledWith(
      "verify_resource",
      expect.objectContaining({ p_target_status: "verified" })
    );

    await service.associateConcept({
      conceptId: "22222222-2222-4222-8222-222222222222",
      resourceId: "11111111-1111-4111-8111-111111111111",
      associationType: "specification",
      relevanceDescription: "Core RFC",
      displayOrder: 1,
    });
    expect(upsert).toHaveBeenCalled();

    await service.removeConceptAssociation(
      "22222222-2222-4222-8222-222222222222",
      "11111111-1111-4111-8111-111111111111"
    );
    expect(deleteEq2).toHaveBeenCalledWith("resource_id", "11111111-1111-4111-8111-111111111111");
  });
});

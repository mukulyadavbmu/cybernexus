import { describe, expect, it } from "vitest";
import type { ConceptRow } from "@/lib/supabase";
import {
  aliasInputSchema,
  conceptInputSchema,
  domainInputSchema,
  relationshipInputSchema,
} from "@/modules/knowledge/schemas/knowledge.schemas";
import { buildConceptTree } from "@/modules/knowledge/services/knowledgeService";
import { formatEstimatedMinutes, slugify } from "@/shared/utilities/slug";

function makeConcept(overrides: Partial<ConceptRow> & { id: string; name: string }): ConceptRow {
  return {
    canonical_id: `cn.${overrides.id}`,
    created_at: "2026-12-03T00:00:00Z",
    created_by: null,
    difficulty: "intermediate",
    estimated_minutes: 15,
    parent_concept_id: null,
    primary_domain_id: "00000000-0000-0000-0000-000000000001",
    published_revision_id: null,
    short_description: "Concept summary",
    slug: overrides.id,
    status: "published",
    updated_at: "2026-12-03T00:00:00Z",
    updated_by: null,
    ...overrides,
  };
}

describe("knowledge schemas, slug utilities, and recursive tree builder", () => {
  it("normalizes slugs and formats estimated study durations", () => {
    expect(slugify("Zero Trust Architecture (ZTA)!")).toBe("zero-trust-architecture-zta");
    expect(slugify("  TLS 1.3 & mTLS  ")).toBe("tls-1-3-mtls");
    expect(formatEstimatedMinutes(null)).toBe("Unestimated");
    expect(formatEstimatedMinutes(45)).toBe("45 min");
    expect(formatEstimatedMinutes(90)).toBe("1h 30m");
    expect(formatEstimatedMinutes(120)).toBe("2h");
  });

  it("validates domain, concept, alias, and relationship Zod schemas", () => {
    const validDomain = domainInputSchema.safeParse({
      name: "Quantum Security",
      slug: "quantum-security",
      description: "Post-quantum cryptography and key distribution.",
      displayOrder: 31,
      status: "draft",
    });
    expect(validDomain.success).toBe(true);

    const invalidConcept = conceptInputSchema.safeParse({
      canonicalId: "bad id with spaces",
      slug: "Invalid Slug",
      name: "A",
      primaryDomainId: "not-a-uuid",
    });
    expect(invalidConcept.success).toBe(false);

    const validAlias = aliasInputSchema.safeParse({
      conceptId: "11111111-1111-4111-8111-111111111111",
      alias: "ZTA",
      aliasType: "acronym",
    });
    expect(validAlias.success).toBe(true);

    const selfRelationship = relationshipInputSchema.safeParse({
      sourceConceptId: "11111111-1111-4111-8111-111111111111",
      targetConceptId: "11111111-1111-4111-8111-111111111111",
      relationshipType: "prerequisite",
    });
    expect(selfRelationship.success).toBe(false);
  });

  it("builds arbitrary 5-level recursive concept hierarchies without fixed depth limits", () => {
    const concepts: ConceptRow[] = [
      makeConcept({ id: "c1", name: "Level 1 Security" }),
      makeConcept({ id: "c2", name: "Level 2 Network", parent_concept_id: "c1" }),
      makeConcept({ id: "c3", name: "Level 3 TLS", parent_concept_id: "c2" }),
      makeConcept({ id: "c4", name: "Level 4 Handshake", parent_concept_id: "c3" }),
      makeConcept({ id: "c5", name: "Level 5 Key Schedule", parent_concept_id: "c4" }),
    ];

    const tree = buildConceptTree(concepts);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.depth).toBe(0);
    expect(tree[0]?.children[0]?.children[0]?.children[0]?.children[0]?.concept.id).toBe("c5");
    expect(tree[0]?.children[0]?.children[0]?.children[0]?.children[0]?.depth).toBe(4);
  });

  it("promotes concepts with out-of-domain parents to domain roots cleanly", () => {
    const concepts: ConceptRow[] = [
      makeConcept({
        id: "cross-domain-child",
        name: "PKI in Cloud IAM",
        parent_concept_id: "missing-parent-in-this-domain",
      }),
    ];
    const memberships = new Map<string, "primary" | "secondary">([
      ["cross-domain-child", "secondary"],
    ]);

    const tree = buildConceptTree(concepts, memberships);
    expect(tree).toHaveLength(1);
    expect(tree[0]?.concept.id).toBe("cross-domain-child");
    expect(tree[0]?.membershipType).toBe("secondary");
    expect(tree[0]?.depth).toBe(0);
  });
});

import { describe, expect, it, vi } from "vitest";
import type { ConceptRevisionRow, TypedSupabaseClient } from "@/lib/supabase";
import { ALLOWED_REVISION_TRANSITIONS } from "@/modules/content/schemas/content.schemas";
import {
  computeLineDiff,
  computeRevisionDiff,
  createContentService,
  parseConceptRevision,
} from "@/modules/content/services/contentService";

function makeRevision(
  overrides: Partial<ConceptRevisionRow> & { id: string; revision_number: number }
): ConceptRevisionRow {
  return {
    author_id: "user-admin",
    based_on_revision_id: null,
    body_markdown: "# Line One\nLine Two",
    change_summary: "Initial draft",
    concept_id: "11111111-1111-4111-8111-111111111111",
    created_at: "2026-12-03T00:00:00Z",
    difficulty: "beginner",
    estimated_minutes: 20,
    examples: [],
    learning_objectives: ["Understand Line One"],
    published_at: null,
    published_by: null,
    review_notes: "",
    reviewed_at: null,
    reviewed_by: null,
    sections: [],
    status: "draft",
    submitted_at: null,
    submitted_by: null,
    summary: "Baseline summary",
    title: "Baseline Concept",
    ...overrides,
  };
}

describe("content revision parsing, diffing, workflow rules, and RPC delegation", () => {
  it("parses JSONB revision sections in explicit order and handles malformed payloads", () => {
    const rev = makeRevision({
      id: "rev-1",
      revision_number: 1,
      sections: [
        { id: "s2", heading: "Second", bodyMarkdown: "B", order: 2 },
        { id: "s1", heading: "First", bodyMarkdown: "A", order: 1 },
      ],
      learning_objectives: ["Obj 1", "Obj 2"],
      examples: [{ title: "Ex 1", description: "Desc", code: "echo hi", language: "bash" }],
    });

    const parsed = parseConceptRevision(rev);
    expect(parsed.sections.map((s) => s.heading)).toEqual(["First", "Second"]);
    expect(parsed.learningObjectives).toEqual(["Obj 1", "Obj 2"]);
    expect(parsed.examples).toHaveLength(1);

    const malformed = makeRevision({
      id: "rev-bad",
      revision_number: 2,
      sections: "invalid-json-shape",
      learning_objectives: null as unknown as ConceptRevisionRow["learning_objectives"],
    });
    expect(parseConceptRevision(malformed).sections).toEqual([]);
    expect(parseConceptRevision(malformed).learningObjectives).toEqual([]);
  });

  it("computes line-level and metadata diffs accurately", () => {
    const lineDiff = computeLineDiff("Alpha\nBeta\nGamma", "Alpha\nBeta Updated\nGamma\nDelta");
    expect(lineDiff).toEqual([
      { type: "unchanged", line: "Alpha" },
      { type: "removed", line: "Beta" },
      { type: "added", line: "Beta Updated" },
      { type: "unchanged", line: "Gamma" },
      { type: "added", line: "Delta" },
    ]);

    const rev1 = makeRevision({ id: "r1", revision_number: 1 });
    const rev2 = makeRevision({
      id: "r2",
      revision_number: 2,
      title: "Updated Concept",
      body_markdown: "# Line One\nLine Two\nLine Three",
      estimated_minutes: 35,
    });

    const diff = computeRevisionDiff(rev1, rev2);
    expect(diff.hasChanges).toBe(true);
    expect(diff.fieldDiffs.find((f) => f.field === "title")?.changed).toBe(true);
    expect(diff.fieldDiffs.find((f) => f.field === "summary")?.changed).toBe(false);
    expect(
      diff.bodyLineDiffs.some((seg) => seg.type === "added" && seg.line === "Line Three")
    ).toBe(true);

    const identicalDiff = computeRevisionDiff(rev1, rev1);
    expect(identicalDiff.hasChanges).toBe(false);
  });

  it("enforces human verification workflow transitions", () => {
    expect(ALLOWED_REVISION_TRANSITIONS.draft).toContain("under_review");
    expect(ALLOWED_REVISION_TRANSITIONS.draft).not.toContain("published");
    expect(ALLOWED_REVISION_TRANSITIONS.verified).toContain("published");
    expect(ALLOWED_REVISION_TRANSITIONS.archived).toEqual([]);
  });

  it("delegates create, transition, publish, and rollback calls to Supabase RPCs", async () => {
    const returnedRevision = makeRevision({ id: "rev-out", revision_number: 1 });
    const rpc = vi.fn().mockResolvedValue({ data: returnedRevision, error: null });
    const fakeClient = { rpc } as unknown as TypedSupabaseClient;
    const service = createContentService(() => fakeClient);

    await service.createRevision({
      conceptId: "11111111-1111-4111-8111-111111111111",
      title: "Zero Trust",
      summary: "Summary",
      bodyMarkdown: "# Body",
      sections: [],
      learningObjectives: ["Explain trust boundaries"],
      examples: [],
      difficulty: "intermediate",
      estimatedMinutes: 25,
      changeSummary: "Created initial draft",
    });

    await service.transitionRevisionStatus({
      revisionId: "22222222-2222-4222-8222-222222222222",
      targetStatus: "under_review",
      comment: "Ready for review",
    });

    await service.publishRevision("22222222-2222-4222-8222-222222222222", "Verified and approved");

    await service.rollbackRevision({
      sourceRevisionId: "33333333-3333-4333-8333-333333333333",
      changeSummary: "Revert to v1",
    });

    expect(rpc).toHaveBeenNthCalledWith(
      1,
      "create_concept_revision",
      expect.objectContaining({ p_title: "Zero Trust" })
    );
    expect(rpc).toHaveBeenNthCalledWith(2, "transition_revision_status", {
      p_revision_id: "22222222-2222-4222-8222-222222222222",
      p_target_status: "under_review",
      p_comment: "Ready for review",
    });
    expect(rpc).toHaveBeenNthCalledWith(3, "publish_concept_revision", {
      p_revision_id: "22222222-2222-4222-8222-222222222222",
      p_comment: "Verified and approved",
    });
    expect(rpc).toHaveBeenNthCalledWith(4, "rollback_concept_revision", {
      p_source_revision_id: "33333333-3333-4333-8333-333333333333",
      p_change_summary: "Revert to v1",
    });
  });
});

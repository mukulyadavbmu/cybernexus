import type {
  ConceptRevisionRow,
  ConceptRow,
  RevisionStatus,
  RevisionWorkflowEventRow,
} from "@/lib/supabase";
import type { RevisionExample, RevisionSection } from "@/modules/content/schemas/content.schemas";

export interface ParsedConceptRevision {
  raw: ConceptRevisionRow;
  sections: RevisionSection[];
  learningObjectives: string[];
  examples: RevisionExample[];
}

export interface ReviewQueueItem {
  revision: ConceptRevisionRow;
  concept: Pick<ConceptRow, "id" | "slug" | "name" | "status"> | null;
}

export interface FieldDiff {
  field: string;
  label: string;
  before: string;
  after: string;
  changed: boolean;
}

export interface LineDiffSegment {
  type: "unchanged" | "added" | "removed";
  line: string;
}

export interface RevisionDiffResult {
  baseRevision: ConceptRevisionRow;
  targetRevision: ConceptRevisionRow;
  fieldDiffs: FieldDiff[];
  bodyLineDiffs: LineDiffSegment[];
  hasChanges: boolean;
}

export type { ConceptRevisionRow, RevisionStatus, RevisionWorkflowEventRow };

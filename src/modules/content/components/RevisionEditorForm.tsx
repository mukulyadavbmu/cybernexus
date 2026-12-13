import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { ConceptDifficulty, ConceptRevisionRow } from "@/lib/supabase";
import {
  useCreateRevisionMutation,
  useUpdateDraftRevisionMutation,
} from "@/modules/content/hooks/useContentQueries";
import {
  revisionContentInputSchema,
  type RevisionSection,
} from "@/modules/content/schemas/content.schemas";
import { parseConceptRevision } from "@/modules/content/services/contentService";
import { CONCEPT_DIFFICULTY_VALUES } from "@/modules/knowledge/schemas/knowledge.schemas";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";

interface RevisionEditorFormProps {
  conceptId: string;
  conceptName: string;
  editingRevision?: ConceptRevisionRow | null;
  basedOnRevision?: ConceptRevisionRow | null;
  onSaved?: (revision: ConceptRevisionRow) => void;
  onCancel?: () => void;
}

const EDITABLE_STATUSES = new Set(["draft", "needs_updating", "rejected"]);

/**
 * Accessible form for authoring a new draft revision or updating an editable revision.
 */
export function RevisionEditorForm({
  conceptId,
  conceptName,
  editingRevision = null,
  basedOnRevision = null,
  onSaved,
  onCancel,
}: RevisionEditorFormProps): React.JSX.Element {
  const seedRevision = editingRevision ?? basedOnRevision;
  const parsedSeed = seedRevision ? parseConceptRevision(seedRevision) : null;
  const editableRevision =
    editingRevision !== null && EDITABLE_STATUSES.has(editingRevision.status)
      ? editingRevision
      : null;
  const isEditingExisting = editableRevision !== null;

  const [title, setTitle] = useState(seedRevision?.title ?? conceptName);
  const [summary, setSummary] = useState(seedRevision?.summary ?? "");
  const [bodyMarkdown, setBodyMarkdown] = useState(seedRevision?.body_markdown ?? "");
  const [objectivesText, setObjectivesText] = useState(
    parsedSeed ? parsedSeed.learningObjectives.join("\n") : ""
  );
  const [sections, setSections] = useState<RevisionSection[]>(parsedSeed?.sections ?? []);
  const [difficulty, setDifficulty] = useState<ConceptDifficulty | "">(
    (seedRevision?.difficulty as ConceptDifficulty | null) ?? ""
  );
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    seedRevision?.estimated_minutes !== null && seedRevision?.estimated_minutes !== undefined
      ? String(seedRevision.estimated_minutes)
      : ""
  );
  const [changeSummary, setChangeSummary] = useState(
    isEditingExisting ? (seedRevision?.change_summary ?? "") : ""
  );
  const [formError, setFormError] = useState<string | null>(null);

  const createMutation = useCreateRevisionMutation();
  const updateMutation = useUpdateDraftRevisionMutation();
  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleAddSection = () => {
    setSections((prev) => [
      ...prev,
      {
        id: `sec-${String(prev.length + 1)}`,
        heading: `Section ${String(prev.length + 1)}`,
        bodyMarkdown: "",
        order: prev.length,
      },
    ]);
  };

  const handleUpdateSection = (index: number, patch: Partial<RevisionSection>) => {
    setSections((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch, order: idx } : item))
    );
  };

  const handleRemoveSection = (index: number) => {
    setSections((prev) =>
      prev.filter((_, idx) => idx !== index).map((item, idx) => ({ ...item, order: idx }))
    );
  };

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsedMinutes =
      estimatedMinutes.trim().length > 0 ? Number.parseInt(estimatedMinutes.trim(), 10) : null;

    if (parsedMinutes !== null && Number.isNaN(parsedMinutes)) {
      setFormError("Estimated minutes must be a valid integer.");
      return;
    }

    const payload = {
      title,
      summary,
      bodyMarkdown,
      sections: sections.map((sec, idx) => ({ ...sec, order: idx })),
      learningObjectives: objectivesText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
      examples: parsedSeed?.examples ?? [],
      difficulty: difficulty.length > 0 ? difficulty : null,
      estimatedMinutes: parsedMinutes,
      changeSummary,
    };

    const validated = revisionContentInputSchema.safeParse(payload);
    if (!validated.success) {
      setFormError(validated.error.issues[0]?.message ?? "Please check revision fields.");
      return;
    }

    try {
      const saved =
        editableRevision !== null
          ? await updateMutation.mutateAsync({
              revisionId: editableRevision.id,
              conceptId,
              input: validated.data,
            })
          : await createMutation.mutateAsync({
              ...validated.data,
              conceptId,
              basedOnRevisionId: basedOnRevision?.id ?? null,
            });
      onSaved?.(saved);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Failed to save revision.");
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">
          {editableRevision !== null
            ? `Edit Draft Revision v${String(editableRevision.revision_number)}`
            : basedOnRevision !== null
              ? `Create Draft Revision (from v${String(basedOnRevision.revision_number)})`
              : `Create Initial Revision for ${conceptName}`}
        </CardTitle>
        <CardDescription>
          Published revisions are immutable. Any modification after publication creates a new draft
          revision requiring review before publication.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="rev-title" className="text-sm font-medium">
                Revision Title
              </label>
              <Input
                id="rev-title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                }}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="rev-difficulty" className="text-sm font-medium">
                Difficulty
              </label>
              <select
                id="rev-difficulty"
                value={difficulty}
                onChange={(e) => {
                  setDifficulty(e.target.value as ConceptDifficulty | "");
                }}
                className="flex h-9 w-full rounded-md border border-slate-200 bg-transparent px-3 py-1 text-sm shadow-xs dark:border-slate-800"
              >
                <option value="">Inherit / Unspecified</option>
                {CONCEPT_DIFFICULTY_VALUES.map((val) => (
                  <option key={val} value={val}>
                    {val}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="rev-minutes" className="text-sm font-medium">
                Estimated Study Minutes
              </label>
              <Input
                id="rev-minutes"
                type="number"
                min={0}
                value={estimatedMinutes}
                onChange={(e) => {
                  setEstimatedMinutes(e.target.value);
                }}
                placeholder="e.g. 20"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rev-summary" className="text-sm font-medium">
              Summary
            </label>
            <textarea
              id="rev-summary"
              rows={2}
              value={summary}
              onChange={(e) => {
                setSummary(e.target.value);
              }}
              className="w-full rounded-md border border-slate-200 bg-transparent px-3 py-2 text-sm shadow-xs dark:border-slate-800"
              placeholder="Concise summary shown at the top of the concept page..."
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rev-objectives" className="text-sm font-medium">
              Learning Objectives (one per line)
            </label>
            <textarea
              id="rev-objectives"
              rows={3}
              value={objectivesText}
              onChange={(e) => {
                setObjectivesText(e.target.value);
              }}
              className="w-full rounded-md border border-slate-200 bg-transparent px-3 py-2 text-sm shadow-xs dark:border-slate-800"
              placeholder="Explain trust boundaries across protocol layers&#10;Identify privilege escalation paths"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rev-body" className="text-sm font-medium">
              Core Markdown Content
            </label>
            <textarea
              id="rev-body"
              rows={8}
              value={bodyMarkdown}
              onChange={(e) => {
                setBodyMarkdown(e.target.value);
              }}
              className="w-full rounded-md border border-slate-200 bg-transparent px-3 py-2 font-mono text-sm shadow-xs dark:border-slate-800"
              placeholder="# Technical Overview&#10;&#10;Write verified technical explanation using Markdown..."
            />
          </div>

          <div className="space-y-3 rounded-md border border-slate-200 p-3 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Structured Sections ({sections.length})</span>
              <Button type="button" variant="outline" size="sm" onClick={handleAddSection}>
                <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Add Section
              </Button>
            </div>
            {sections.map((section, index) => (
              <div
                key={`${section.id}-${String(index)}`}
                className="space-y-2 rounded border border-slate-200 p-3 dark:border-slate-800"
              >
                <div className="flex items-center gap-2">
                  <Input
                    aria-label={`Section ${String(index + 1)} heading`}
                    value={section.heading}
                    onChange={(e) => {
                      handleUpdateSection(index, { heading: e.target.value });
                    }}
                    placeholder="Section heading"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      handleRemoveSection(index);
                    }}
                    aria-label={`Remove section ${section.heading}`}
                  >
                    <Trash2 className="h-4 w-4 text-rose-500" aria-hidden="true" />
                  </Button>
                </div>
                <textarea
                  aria-label={`Section ${String(index + 1)} markdown`}
                  rows={3}
                  value={section.bodyMarkdown}
                  onChange={(e) => {
                    handleUpdateSection(index, { bodyMarkdown: e.target.value });
                  }}
                  className="w-full rounded-md border border-slate-200 bg-transparent px-3 py-2 font-mono text-xs shadow-xs dark:border-slate-800"
                  placeholder="Section Markdown content..."
                />
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="rev-change-summary" className="text-sm font-medium">
              Change Summary
            </label>
            <Input
              id="rev-change-summary"
              value={changeSummary}
              onChange={(e) => {
                setChangeSummary(e.target.value);
              }}
              placeholder="Describe what changed in this revision"
            />
          </div>

          {formError ? (
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
              {formError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Saving..."
                : isEditingExisting
                  ? "Save Draft Changes"
                  : "Create Draft Revision"}
            </Button>
            {onCancel ? (
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

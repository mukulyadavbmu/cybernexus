import { Edit3, ExternalLink, Lock, NotebookPen, Plus, Tag, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { usePublishedDomainsQuery } from "@/modules/knowledge/hooks/useKnowledgeQueries";
import {
  ConceptSearchPicker,
  type SelectedConceptOption,
} from "@/modules/learning/components/ConceptSearchPicker";
import { LearningSubnav } from "@/modules/learning/components/LearningSubnav";
import {
  useLearningPlansQuery,
  useUserNoteMutations,
  useUserNotesQuery,
} from "@/modules/learning/hooks/useLearningQueries";
import {
  normalizeNoteTags,
  userNoteInputSchema,
} from "@/modules/learning/schemas/learning.schemas";
import type {
  NoteAssociationType,
  UserNoteWithEntity,
} from "@/modules/learning/types/learning.types";
import { useVerifiedResourcesQuery } from "@/modules/resources/hooks/useResourceQueries";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { PageHeader } from "@/shared/components/page-header";
import { SafeMarkdownView } from "@/shared/components/safe-markdown-view";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

export function LearningNotesPage(): React.JSX.Element {
  useDocumentTitle("Private Notes");
  const configured = isSupabaseConfigured();

  const notesQuery = useUserNotesQuery();
  const domainsQuery = usePublishedDomainsQuery();
  const plansQuery = useLearningPlansQuery();
  const resourcesQuery = useVerifiedResourcesQuery({ page: 1, pageSize: 50 });
  const { createNote, updateNote, deleteNote } = useUserNoteMutations();

  const [editingNote, setEditingNote] = useState<UserNoteWithEntity | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState("");
  const [bodyMarkdown, setBodyMarkdown] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [associationType, setAssociationType] = useState<NoteAssociationType>("none");
  const [associationId, setAssociationId] = useState<string>("");
  const [selectedConcept, setSelectedConcept] = useState<SelectedConceptOption | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [tagFilter, setTagFilter] = useState("");
  const [conceptFilter, setConceptFilter] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!configured) {
    return (
      <div className="space-y-6">
        <PageHeader title="Private Notes" description="Author private Markdown notes." />
        <EmptyState
          title="Local Supabase not configured"
          description="Set local Supabase env vars to manage private notes."
        />
      </div>
    );
  }

  const resetForm = () => {
    setEditingNote(null);
    setTitle("");
    setBodyMarkdown("");
    setTagsText("");
    setAssociationType("none");
    setAssociationId("");
    setSelectedConcept(null);
    setFormError(null);
    setShowForm(false);
  };

  const openEdit = (note: UserNoteWithEntity) => {
    setEditingNote(note);
    setTitle(note.title);
    setBodyMarkdown(note.bodyMarkdown);
    setTagsText(note.tags.join(", "));
    setAssociationType(note.associationType);
    setAssociationId(note.associationId ?? "");
    if (note.associationType === "concept" && note.conceptId) {
      setSelectedConcept({
        id: note.conceptId,
        name: note.associationLabel ?? "Selected concept",
        slug: "",
        canonicalIdentifier: null,
      });
    } else {
      setSelectedConcept(null);
    }
    setShowForm(true);
  };

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const resolvedEntityId =
      associationType === "none"
        ? null
        : associationType === "concept"
          ? (selectedConcept?.id ?? null)
          : associationId || null;

    const parsed = userNoteInputSchema.safeParse({
      title,
      bodyMarkdown,
      tags: normalizeNoteTags(tagsText.split(",")),
      associationType,
      associationId: resolvedEntityId,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check personal note inputs.");
      return;
    }

    try {
      if (editingNote) {
        await updateNote.mutateAsync({ noteId: editingNote.id, input: parsed.data });
      } else {
        await createNote.mutateAsync(parsed.data);
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save note.");
    }
  };

  const notes = notesQuery.data ?? [];
  const allTags = Array.from(new Set(notes.flatMap((n) => n.tags))).sort();
  const conceptOptions = Array.from(
    new Map(
      notes
        .filter((n) => n.conceptId && n.associationLabel)
        .map((n) => [n.conceptId ?? "", n.associationLabel ?? ""])
    ).entries()
  );

  const filteredNotes = notes.filter((note) => {
    if (tagFilter && !note.tags.includes(tagFilter)) {
      return false;
    }
    if (conceptFilter && note.conceptId !== conceptFilter) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Private Personal Notes"
        description="Author private Markdown notes attached to domains, concepts, verified resources, or learning plans. Notes remain strictly isolated to your account."
        badge="Owner-Only RLS"
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => {
              if (showForm) {
                resetForm();
              } else {
                setShowForm(true);
              }
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showForm ? "Close Editor" : "New Private Note"}
          </Button>
        }
      />

      <LearningSubnav />

      {showForm ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{editingNote ? "Edit Private Note" : "Create Private Note"}</span>
            </CardTitle>
            <CardDescription>
              Rendered cleanly via safe Markdown without executing HTML. Never published to global
              knowledge or search.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                void handleSubmit(e);
              }}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="note-title" className="text-xs font-medium text-muted-foreground">
                    Note Title
                  </label>
                  <Input
                    id="note-title"
                    required
                    maxLength={200}
                    value={title}
                    placeholder="e.g. HTTP/2 Framing Attack Checklist"
                    onChange={(e) => {
                      setTitle(e.target.value);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="note-tags" className="text-xs font-medium text-muted-foreground">
                    Tags (comma separated)
                  </label>
                  <Input
                    id="note-tags"
                    value={tagsText}
                    placeholder="http, smuggling, lab-notes"
                    onChange={(e) => {
                      setTagsText(e.target.value);
                    }}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="note-assoc-type"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Link To Entity (Optional)
                  </label>
                  <select
                    id="note-assoc-type"
                    value={associationType}
                    onChange={(e) => {
                      const nextType = e.target.value as NoteAssociationType;
                      setAssociationType(nextType);
                      setAssociationId("");
                      setSelectedConcept(null);
                    }}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
                  >
                    <option value="none">Standalone personal note</option>
                    <option value="concept">Published Concept</option>
                    <option value="domain">Knowledge Domain</option>
                    <option value="resource">Verified Resource</option>
                    <option value="plan">Learning Plan</option>
                  </select>
                </div>

                {associationType === "domain" ? (
                  <div className="space-y-1">
                    <label
                      htmlFor="note-domain-select"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Select Domain
                    </label>
                    <select
                      id="note-domain-select"
                      value={associationId}
                      onChange={(e) => {
                        setAssociationId(e.target.value);
                      }}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
                    >
                      <option value="">Choose a domain...</option>
                      {(domainsQuery.data ?? []).map((dom) => (
                        <option key={dom.id} value={dom.id}>
                          {dom.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : associationType === "resource" ? (
                  <div className="space-y-1">
                    <label
                      htmlFor="note-resource-select"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Select Verified Resource
                    </label>
                    <select
                      id="note-resource-select"
                      value={associationId}
                      onChange={(e) => {
                        setAssociationId(e.target.value);
                      }}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
                    >
                      <option value="">Choose a verified resource...</option>
                      {(resourcesQuery.data?.items ?? []).map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.title}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : associationType === "plan" ? (
                  <div className="space-y-1">
                    <label
                      htmlFor="note-plan-select"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Select Learning Plan
                    </label>
                    <select
                      id="note-plan-select"
                      value={associationId}
                      onChange={(e) => {
                        setAssociationId(e.target.value);
                      }}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
                    >
                      <option value="">Choose a plan...</option>
                      {(plansQuery.data ?? []).map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.title}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : associationType === "concept" ? (
                  <ConceptSearchPicker
                    label="Select Concept"
                    selectedConcept={selectedConcept}
                    onSelect={setSelectedConcept}
                  />
                ) : null}
              </div>

              <div className="space-y-1">
                <label htmlFor="note-body" className="text-xs font-medium text-muted-foreground">
                  Markdown Body
                </label>
                <textarea
                  id="note-body"
                  rows={6}
                  maxLength={50_000}
                  value={bodyMarkdown}
                  placeholder="Write technical notes in Markdown (`# headings`, code blocks, lists)..."
                  onChange={(e) => {
                    setBodyMarkdown(e.target.value);
                  }}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm text-foreground"
                />
              </div>

              {formError ? (
                <p role="alert" className="text-xs text-destructive">
                  {formError}
                </p>
              ) : null}

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={resetForm}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={createNote.isPending || updateNote.isPending}
                >
                  {createNote.isPending || updateNote.isPending ? "Saving..." : "Save Note"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="grid gap-3 pt-5 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="filter-note-tag" className="text-xs font-medium text-muted-foreground">
              Filter by Tag
            </label>
            <select
              id="filter-note-tag"
              value={tagFilter}
              onChange={(e) => {
                setTagFilter(e.target.value);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
            >
              <option value="">All Tags</option>
              {allTags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label
              htmlFor="filter-note-concept"
              className="text-xs font-medium text-muted-foreground"
            >
              Filter by Linked Concept
            </label>
            <select
              id="filter-note-concept"
              value={conceptFilter}
              onChange={(e) => {
                setConceptFilter(e.target.value);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
            >
              <option value="">All Concepts</option>
              {conceptOptions.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {notesQuery.isLoading ? (
        <LoadingState label="Loading private notes..." />
      ) : notesQuery.isError ? (
        <ErrorState
          title="Unable to load private notes"
          message={notesQuery.error.message}
          onRetry={() => {
            void notesQuery.refetch();
          }}
        />
      ) : filteredNotes.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title="No private notes match this view"
          description="Create private Markdown study notes attached to concepts, resources, or plans."
        />
      ) : (
        <div className="space-y-4">
          {filteredNotes.map((note) => (
            <Card key={note.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <CardTitle className="text-base">{note.title}</CardTitle>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {note.associationType !== "none" ? (
                        note.associationRoute && note.associationAvailable ? (
                          <Link
                            to={note.associationRoute}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <span className="capitalize">{note.associationType}:</span>
                            <span>{note.associationLabel}</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        ) : (
                          <span>
                            {note.associationType}: {note.associationLabel}
                          </span>
                        )
                      ) : (
                        <span>Standalone note</span>
                      )}
                      <span>·</span>
                      <span>Updated {new Date(note.updatedAt).toLocaleDateString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        openEdit(note);
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                    {confirmDeleteId === note.id ? (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          void deleteNote.mutateAsync(note.id).then(() => {
                            setConfirmDeleteId(null);
                          });
                        }}
                      >
                        Confirm Delete
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete note ${note.title}`}
                        onClick={() => {
                          setConfirmDeleteId(note.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3">
                {note.bodyMarkdown ? (
                  <div className="rounded-md border border-border bg-background/50 p-3">
                    <SafeMarkdownView markdown={note.bodyMarkdown} />
                  </div>
                ) : null}

                {note.tags.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                    {note.tags.map((tag) => (
                      <Badge key={tag} variant="secondary" className="text-[11px]">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

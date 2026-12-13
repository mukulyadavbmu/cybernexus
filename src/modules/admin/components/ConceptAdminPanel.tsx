import { GitBranch, Network, Plus, Search, Tag, Trash2 } from "lucide-react";
import { useState } from "react";
import type {
  AliasType,
  ConceptDifficulty,
  ConceptRow,
  ConceptStatus,
  RelationshipType,
} from "@/lib/supabase";
import { AdminConceptSelector } from "@/modules/admin/components/AdminConceptSelector";
import { ConceptTree } from "@/modules/knowledge/components/ConceptTree";
import {
  useAddConceptAliasMutation,
  useAddConceptRelationshipMutation,
  useAddDomainMembershipMutation,
  useAdminConceptDetailQuery,
  useAdminConceptsPaginatedQuery,
  useAdminDomainsQuery,
  useCreateConceptMutation,
  useRemoveConceptAliasMutation,
  useRemoveConceptRelationshipMutation,
  useRemoveDomainMembershipMutation,
  useUpdateConceptMutation,
} from "@/modules/knowledge/hooks/useKnowledgeQueries";
import {
  ALIAS_TYPE_VALUES,
  aliasInputSchema,
  CONCEPT_DIFFICULTY_VALUES,
  CONCEPT_STATUS_VALUES,
  conceptInputSchema,
  RELATIONSHIP_LABELS,
  RELATIONSHIP_TYPE_VALUES,
  relationshipInputSchema,
} from "@/modules/knowledge/schemas/knowledge.schemas";
import { buildConceptTree } from "@/modules/knowledge/services/knowledgeService";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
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
import { slugify } from "@/shared/utilities/slug";

interface ConceptAdminPanelProps {
  onOpenRevisions?: (conceptId: string) => void;
}

interface ConceptFormProps {
  initialConcept: ConceptRow | null;
  domains: readonly { id: string; name: string }[];
  onSaved: (concept: ConceptRow) => void;
  onCancel?: () => void;
}

function ConceptForm({
  initialConcept,
  domains,
  onSaved,
  onCancel,
}: ConceptFormProps): React.JSX.Element {
  const createMutation = useCreateConceptMutation();
  const updateMutation = useUpdateConceptMutation();

  const [name, setName] = useState(initialConcept?.name ?? "");
  const [slug, setSlug] = useState(initialConcept?.slug ?? "");
  const [slugManual, setSlugManual] = useState(initialConcept !== null);
  const [canonicalId, setCanonicalId] = useState(initialConcept?.canonical_id ?? "");
  const [canonicalManual, setCanonicalManual] = useState(initialConcept !== null);
  const [shortDescription, setShortDescription] = useState(initialConcept?.short_description ?? "");
  const [primaryDomainId, setPrimaryDomainId] = useState(
    initialConcept?.primary_domain_id ?? domains[0]?.id ?? ""
  );
  const [parentConceptId, setParentConceptId] = useState(initialConcept?.parent_concept_id ?? "");
  const [difficulty, setDifficulty] = useState<ConceptDifficulty | "">(
    (initialConcept?.difficulty as ConceptDifficulty | null | undefined) ?? ""
  );
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    initialConcept?.estimated_minutes !== null && initialConcept?.estimated_minutes !== undefined
      ? String(initialConcept.estimated_minutes)
      : ""
  );
  const [status, setStatus] = useState<ConceptStatus>(
    (initialConcept?.status as ConceptStatus | undefined) ?? "draft"
  );
  const [formError, setFormError] = useState<string | null>(null);

  const isSaving = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsedMinutes =
      estimatedMinutes.trim().length > 0 ? Number.parseInt(estimatedMinutes.trim(), 10) : null;
    if (parsedMinutes !== null && Number.isNaN(parsedMinutes)) {
      setFormError("Estimated minutes must be a valid integer.");
      return;
    }

    const parsed = conceptInputSchema.safeParse({
      name,
      slug,
      canonicalId,
      shortDescription,
      primaryDomainId,
      parentConceptId: parentConceptId || undefined,
      difficulty: difficulty || null,
      estimatedMinutes: parsedMinutes,
      status,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Please inspect concept fields.");
      return;
    }

    try {
      const saved = initialConcept
        ? await updateMutation.mutateAsync({
            conceptId: initialConcept.id,
            input: parsed.data,
          })
        : await createMutation.mutateAsync(parsed.data);
      onSaved(saved);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Failed to save concept.");
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="concept-name" className="text-sm font-medium">
            Concept Name
          </label>
          <Input
            id="concept-name"
            value={name}
            onChange={(e) => {
              const next = e.target.value;
              setName(next);
              const autoSlug = slugify(next);
              if (!slugManual && !initialConcept) {
                setSlug(autoSlug);
              }
              if (!canonicalManual && !initialConcept && autoSlug.length > 0) {
                setCanonicalId(`cn.${autoSlug}`);
              }
            }}
            required
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="concept-slug" className="text-sm font-medium">
            Slug
          </label>
          <Input
            id="concept-slug"
            value={slug}
            onChange={(e) => {
              setSlugManual(true);
              setSlug(e.target.value);
            }}
            required
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="concept-canonical" className="text-sm font-medium">
            Canonical ID
          </label>
          <Input
            id="concept-canonical"
            value={canonicalId}
            onChange={(e) => {
              setCanonicalManual(true);
              setCanonicalId(e.target.value);
            }}
            placeholder="cn.zero-trust"
            required
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="concept-status" className="text-sm font-medium">
            Status
          </label>
          <select
            id="concept-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as ConceptStatus);
            }}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
          >
            {CONCEPT_STATUS_VALUES.map((val) => (
              <option key={val} value={val}>
                {val}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="concept-primary-domain" className="text-sm font-medium">
            Primary Domain
          </label>
          <select
            id="concept-primary-domain"
            value={primaryDomainId}
            onChange={(e) => {
              setPrimaryDomainId(e.target.value);
            }}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
            required
          >
            {domains.map((domain) => (
              <option key={domain.id} value={domain.id}>
                {domain.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1 sm:col-span-2">
          <label htmlFor="concept-parent" className="text-sm font-medium">
            Structural Parent (Optional)
          </label>
          <AdminConceptSelector
            id="concept-parent"
            ariaLabel="Structural Parent"
            value={parentConceptId}
            domainId={primaryDomainId || undefined}
            excludeConceptId={initialConcept?.id}
            emptyLabel="None (Root Concept)"
            onChange={(nextId) => {
              setParentConceptId(nextId);
            }}
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="concept-difficulty" className="text-sm font-medium">
            Difficulty
          </label>
          <select
            id="concept-difficulty"
            value={difficulty}
            onChange={(e) => {
              setDifficulty(e.target.value as ConceptDifficulty | "");
            }}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
          >
            <option value="">Unspecified</option>
            {CONCEPT_DIFFICULTY_VALUES.map((val) => (
              <option key={val} value={val}>
                {val}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="concept-minutes" className="text-sm font-medium">
            Estimated Minutes
          </label>
          <Input
            id="concept-minutes"
            type="number"
            min={0}
            value={estimatedMinutes}
            onChange={(e) => {
              setEstimatedMinutes(e.target.value);
            }}
            placeholder="15"
          />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="concept-short-desc" className="text-sm font-medium">
          Short Description
        </label>
        <textarea
          id="concept-short-desc"
          rows={2}
          value={shortDescription}
          onChange={(e) => {
            setShortDescription(e.target.value);
          }}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs"
        />
      </div>

      {formError ? (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
          {formError}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSaving}>
          {isSaving ? "Saving..." : initialConcept ? "Save Concept Metadata" : "Create Concept"}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

/**
 * Administrator workspace for recursive concepts, multi-domain memberships, aliases, and relationships.
 */
export function ConceptAdminPanel({ onOpenRevisions }: ConceptAdminPanelProps): React.JSX.Element {
  const [searchTerm, setSearchTerm] = useState("");
  const [domainFilter, setDomainFilter] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "tree">("list");
  const [page, setPage] = useState(1);

  const domainsQuery = useAdminDomainsQuery();
  const conceptsQuery = useAdminConceptsPaginatedQuery({
    search: searchTerm,
    domainId: domainFilter || undefined,
    page: viewMode === "tree" && domainFilter ? 1 : page,
    pageSize: viewMode === "tree" && domainFilter ? 100 : 25,
  });

  const [selectedConceptId, setSelectedConceptId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [secondaryDomainId, setSecondaryDomainId] = useState("");
  const [aliasText, setAliasText] = useState("");
  const [aliasType, setAliasType] = useState<AliasType>("synonym");
  const [relTargetId, setRelTargetId] = useState("");
  const [relType, setRelType] = useState<RelationshipType>("prerequisite");
  const [relDesc, setRelDesc] = useState("");
  const [subError, setSubError] = useState<string | null>(null);

  const detailQuery = useAdminConceptDetailQuery(isCreating ? null : selectedConceptId);

  const addMembershipMutation = useAddDomainMembershipMutation();
  const removeMembershipMutation = useRemoveDomainMembershipMutation();
  const addAliasMutation = useAddConceptAliasMutation();
  const removeAliasMutation = useRemoveConceptAliasMutation();
  const addRelationshipMutation = useAddConceptRelationshipMutation();
  const removeRelationshipMutation = useRemoveConceptRelationshipMutation();

  if (domainsQuery.isLoading || conceptsQuery.isLoading) {
    return <LoadingState label="Loading concept hierarchy..." />;
  }

  if (domainsQuery.isError || conceptsQuery.isError) {
    return (
      <ErrorState
        message="Unable to load administrative concept data."
        onRetry={() => {
          void domainsQuery.refetch();
          void conceptsQuery.refetch();
        }}
      />
    );
  }

  const domains = domainsQuery.data ?? [];
  const paginatedConcepts = conceptsQuery.data;
  const concepts = paginatedConcepts?.items ?? [];
  const totalConceptsCount = paginatedConcepts?.totalCount ?? concepts.length;
  const totalPages = paginatedConcepts?.totalPages ?? 1;
  const treeNodes = buildConceptTree(concepts);
  const domainMap = new Map(domains.map((d) => [d.id, d]));

  const selectedDetail = detailQuery.data ?? null;
  const relatedNamesMap = selectedDetail?.relatedConceptNames ?? {};

  const handleAddMembership = async () => {
    if (!selectedConceptId || !secondaryDomainId) return;
    setSubError(null);
    try {
      await addMembershipMutation.mutateAsync({
        conceptId: selectedConceptId,
        domainId: secondaryDomainId,
      });
      setSecondaryDomainId("");
    } catch (error) {
      setSubError(error instanceof Error ? error.message : "Failed to add domain membership.");
    }
  };

  const handleAddAlias = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedConceptId) return;
    setSubError(null);
    const parsed = aliasInputSchema.safeParse({
      conceptId: selectedConceptId,
      alias: aliasText,
      aliasType,
    });
    if (!parsed.success) {
      setSubError(parsed.error.issues[0]?.message ?? "Invalid alias.");
      return;
    }
    try {
      await addAliasMutation.mutateAsync(parsed.data);
      setAliasText("");
    } catch (error) {
      setSubError(error instanceof Error ? error.message : "Failed to add alias.");
    }
  };

  const handleAddRelationship = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedConceptId) return;
    setSubError(null);
    const parsed = relationshipInputSchema.safeParse({
      sourceConceptId: selectedConceptId,
      targetConceptId: relTargetId,
      relationshipType: relType,
      description: relDesc,
    });
    if (!parsed.success) {
      setSubError(parsed.error.issues[0]?.message ?? "Invalid relationship.");
      return;
    }
    try {
      await addRelationshipMutation.mutateAsync(parsed.data);
      setRelTargetId("");
      setRelDesc("");
    } catch (error) {
      setSubError(error instanceof Error ? error.message : "Failed to add relationship.");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-5">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <GitBranch className="h-4 w-4 text-primary" aria-hidden="true" />
                Concept Directory ({totalConceptsCount})
              </CardTitle>
              <CardDescription>Server-paginated recursive concept browser.</CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setIsCreating(true);
                setSelectedConceptId(null);
                setSubError(null);
              }}
            >
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              New Concept
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Search admin concepts"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Search concepts by name, slug, or canonical ID..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter admin concepts by domain"
              value={domainFilter}
              onChange={(e) => {
                const next = e.target.value;
                setDomainFilter(next);
                setPage(1);
                if (!next) {
                  setViewMode("list");
                }
              }}
              className="flex h-8 flex-1 rounded-md border border-input bg-transparent px-2 text-xs"
            >
              <option value="">All Domains</option>
              {domains.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            {domainFilter ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 px-2 text-xs"
                onClick={() => {
                  setViewMode((prev) => (prev === "list" ? "tree" : "list"));
                }}
              >
                {viewMode === "list" ? "Tree View" : "List View"}
              </Button>
            ) : null}
          </div>

          {concepts.length === 0 ? (
            <EmptyState
              icon={GitBranch}
              title="No matching concepts"
              description="Adjust domain/search filters or create a new canonical concept."
            />
          ) : viewMode === "tree" && domainFilter ? (
            <ConceptTree
              nodes={treeNodes}
              showStatusBadge
              selectedConceptId={isCreating ? null : selectedConceptId}
              onSelectConcept={(conceptId) => {
                setIsCreating(false);
                setSelectedConceptId(conceptId);
                setSubError(null);
              }}
            />
          ) : (
            <>
              <div className="max-h-[540px] space-y-1.5 overflow-y-auto">
                {concepts.map((concept) => {
                  const active = !isCreating && selectedConceptId === concept.id;
                  const domName = domainMap.get(concept.primary_domain_id)?.name ?? "";
                  return (
                    <button
                      key={concept.id}
                      type="button"
                      onClick={() => {
                        setIsCreating(false);
                        setSelectedConceptId(concept.id);
                        setSubError(null);
                      }}
                      className={`w-full rounded-md border p-2 text-left text-xs transition-colors ${
                        active ? "border-primary bg-primary/10" : "border-border hover:bg-accent/50"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-semibold text-foreground">{concept.name}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {concept.status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
                        {concept.canonical_id} · {domName}
                      </p>
                    </button>
                  );
                })}
              </div>

              {totalPages > 1 ? (
                <div className="flex items-center justify-between gap-2 border-t border-border pt-2 text-xs">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                    }}
                  >
                    Previous
                  </Button>
                  <span className="text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1));
                    }}
                  >
                    Next
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-7">
        {isCreating ? (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Create Canonical Concept</CardTitle>
              <CardDescription>
                Assign a primary domain and optional structural parent at any hierarchy depth.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ConceptForm
                key="create-concept"
                initialConcept={null}
                domains={domains}
                onSaved={(created) => {
                  setIsCreating(false);
                  setSelectedConceptId(created.id);
                }}
                onCancel={() => {
                  setIsCreating(false);
                }}
              />
            </CardContent>
          </Card>
        ) : !selectedConceptId ? (
          <EmptyState
            icon={Network}
            title="Select a concept to manage"
            description="Choose a concept from the hierarchy tree on the left or click New Concept."
          />
        ) : detailQuery.isLoading ? (
          <LoadingState label="Loading concept details..." />
        ) : detailQuery.isError ? (
          <ErrorState
            message={
              detailQuery.error instanceof Error
                ? detailQuery.error.message
                : "Failed to load concept detail."
            }
            onRetry={() => void detailQuery.refetch()}
          />
        ) : selectedDetail ? (
          <>
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{selectedDetail.concept.name}</CardTitle>
                    <CardDescription>
                      Canonical ID: <code>{selectedDetail.concept.canonical_id}</code>
                    </CardDescription>
                  </div>
                  {onOpenRevisions ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        onOpenRevisions(selectedDetail.concept.id);
                      }}
                    >
                      Manage Revisions &amp; Publish
                    </Button>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent>
                <ConceptForm
                  key={`edit-${selectedDetail.concept.id}-${selectedDetail.concept.updated_at}`}
                  initialConcept={selectedDetail.concept}
                  domains={domains}
                  onSaved={() => {
                    void detailQuery.refetch();
                  }}
                />
              </CardContent>
            </Card>

            {subError ? (
              <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
                {subError}
              </p>
            ) : null}

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Domain Memberships</CardTitle>
                <CardDescription>
                  Associate this canonical concept across multiple domains without duplicating
                  content.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {selectedDetail.memberships.map((mem) => {
                    const domain = domainMap.get(mem.domain_id);
                    return (
                      <Badge
                        key={`${mem.concept_id}-${mem.domain_id}`}
                        variant="outline"
                        className="gap-1.5 py-1"
                      >
                        <span>{domain?.name ?? mem.domain_id}</span>
                        <span className="text-[10px] text-muted-foreground">
                          ({mem.membership_type})
                        </span>
                        {mem.membership_type === "secondary" ? (
                          <button
                            type="button"
                            aria-label={`Remove ${domain?.name ?? "secondary"} domain`}
                            onClick={() =>
                              void removeMembershipMutation.mutateAsync({
                                conceptId: selectedDetail.concept.id,
                                domainId: mem.domain_id,
                              })
                            }
                            className="ml-1 text-rose-500 hover:text-rose-700"
                          >
                            &times;
                          </button>
                        ) : null}
                      </Badge>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="Select secondary domain"
                    value={secondaryDomainId}
                    onChange={(e) => {
                      setSecondaryDomainId(e.target.value);
                    }}
                    className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                  >
                    <option value="">Add secondary domain...</option>
                    {domains
                      .filter(
                        (d) => !selectedDetail.memberships.some((mem) => mem.domain_id === d.id)
                      )
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!secondaryDomainId || addMembershipMutation.isPending}
                    onClick={() => void handleAddMembership()}
                  >
                    Add Domain
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <Tag className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Aliases &amp; Acronyms
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {selectedDetail.aliases.length === 0 ? (
                    <span className="text-xs text-muted-foreground">No aliases added yet.</span>
                  ) : (
                    selectedDetail.aliases.map((aliasRow) => (
                      <Badge key={aliasRow.id} variant="secondary" className="gap-1.5 py-1">
                        <span>{aliasRow.alias}</span>
                        <span className="text-[10px] opacity-75">({aliasRow.alias_type})</span>
                        <button
                          type="button"
                          aria-label={`Remove alias ${aliasRow.alias}`}
                          onClick={() =>
                            void removeAliasMutation.mutateAsync({
                              aliasId: aliasRow.id,
                              conceptId: selectedDetail.concept.id,
                            })
                          }
                          className="ml-1 text-rose-500 hover:text-rose-700"
                        >
                          &times;
                        </button>
                      </Badge>
                    ))
                  )}
                </div>

                <form
                  onSubmit={(e) => void handleAddAlias(e)}
                  className="flex flex-wrap items-center gap-2"
                >
                  <Input
                    aria-label="New alias term"
                    value={aliasText}
                    onChange={(e) => {
                      setAliasText(e.target.value);
                    }}
                    placeholder="e.g. ZTA"
                    className="max-w-xs"
                  />
                  <select
                    aria-label="Alias type"
                    value={aliasType}
                    onChange={(e) => {
                      setAliasType(e.target.value as AliasType);
                    }}
                    className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                  >
                    {ALIAS_TYPE_VALUES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={addAliasMutation.isPending}
                  >
                    Add Alias
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <Network className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Typed Relationships
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-1.5 text-xs">
                  {selectedDetail.outgoingRelationships.map((rel) => {
                    const targetName =
                      relatedNamesMap[rel.target_concept_id] ?? rel.target_concept_id;
                    return (
                      <div
                        key={rel.id}
                        className="flex items-center justify-between rounded border border-border px-2.5 py-1.5"
                      >
                        <div>
                          <Badge variant="outline" className="mr-2">
                            {RELATIONSHIP_LABELS[rel.relationship_type as RelationshipType]}
                          </Badge>
                          <span className="font-medium">{targetName}</span>
                          {rel.description ? (
                            <span className="ml-2 text-muted-foreground">
                              &mdash; {rel.description}
                            </span>
                          ) : null}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Remove relationship to ${targetName}`}
                          onClick={() =>
                            void removeRelationshipMutation.mutateAsync({
                              relationshipId: rel.id,
                              conceptId: selectedDetail.concept.id,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                        </Button>
                      </div>
                    );
                  })}
                  {selectedDetail.incomingRelationships.map((rel) => {
                    const sourceName =
                      relatedNamesMap[rel.source_concept_id] ?? rel.source_concept_id;
                    return (
                      <div
                        key={rel.id}
                        className="flex items-center justify-between rounded border border-dashed border-border px-2.5 py-1.5 text-muted-foreground"
                      >
                        <div>
                          <span>Incoming: </span>
                          <span className="font-medium text-foreground">{sourceName}</span>{" "}
                          <Badge variant="outline" className="ml-1">
                            {RELATIONSHIP_LABELS[rel.relationship_type as RelationshipType]}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={(e) => void handleAddRelationship(e)}
                  className="grid gap-2 sm:grid-cols-3"
                >
                  <select
                    aria-label="Relationship type"
                    value={relType}
                    onChange={(e) => {
                      setRelType(e.target.value as RelationshipType);
                    }}
                    className="flex h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
                  >
                    {RELATIONSHIP_TYPE_VALUES.map((typeKey) => (
                      <option key={typeKey} value={typeKey}>
                        {RELATIONSHIP_LABELS[typeKey]}
                      </option>
                    ))}
                  </select>

                  <div className="sm:col-span-2">
                    <AdminConceptSelector
                      ariaLabel="Target concept"
                      value={relTargetId}
                      excludeConceptId={selectedDetail.concept.id}
                      emptyLabel="Target concept..."
                      onChange={(nextId) => {
                        setRelTargetId(nextId);
                      }}
                    />
                  </div>

                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={!relTargetId || addRelationshipMutation.isPending}
                  >
                    Add Relationship
                  </Button>

                  <Input
                    aria-label="Relationship description"
                    value={relDesc}
                    onChange={(e) => {
                      setRelDesc(e.target.value);
                    }}
                    placeholder="Optional rationale..."
                    className="sm:col-span-3"
                  />
                </form>
              </CardContent>
            </Card>
          </>
        ) : null}
      </div>
    </div>
  );
}

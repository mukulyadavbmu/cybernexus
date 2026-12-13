import { AlertTriangle, SearchCheck } from "lucide-react";
import { Search } from "lucide-react";
import { useState } from "react";
import type {
  ResourceAccessType,
  ResourceCategoryRow,
  ResourceDifficulty,
  ResourceRow,
} from "@/lib/supabase";
import { useAdminConceptsPaginatedQuery } from "@/modules/knowledge/hooks/useKnowledgeQueries";
import { ResourceStatusBadge } from "@/modules/resources/components/ResourceBadges";
import {
  useCreateResourceMutation,
  useDuplicateLookupMutation,
  useLogDuplicateResolutionMutation,
  useUpdateResourceMutation,
} from "@/modules/resources/hooks/useResourceQueries";
import {
  RESOURCE_ACCESS_LABELS,
  RESOURCE_ACCESS_TYPE_VALUES,
  RESOURCE_DIFFICULTY_VALUES,
  resourceInputSchema,
  validateResourceTypeMetadata,
  type DuplicateResolution,
} from "@/modules/resources/schemas/resource.schemas";
import type { DuplicateCandidateMatch } from "@/modules/resources/types/resource.types";
import { normalizeCanonicalUrl } from "@/modules/resources/utilities/urlSecurity";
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

interface ResourceEditorFormProps {
  initialResource: ResourceRow | null;
  categories: readonly ResourceCategoryRow[];
  onSaved: (resource: ResourceRow) => void;
  onCancel?: () => void;
}

function getStringMeta(meta: ResourceRow["type_metadata"] | undefined, key: string): string {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return "";
  const val = (meta as Record<string, unknown>)[key];
  return typeof val === "string" || typeof val === "number" ? String(val) : "";
}

/**
 * Validated form for creating new Unverified resources or editing metadata revisions,
 * including SSRF URL checks, category-specific fields, and duplicate candidate inspection.
 */
export function ResourceEditorForm({
  initialResource,
  categories,
  onSaved,
  onCancel,
}: ResourceEditorFormProps): React.JSX.Element {
  const createMutation = useCreateResourceMutation();
  const updateMutation = useUpdateResourceMutation();
  const duplicateLookup = useDuplicateLookupMutation();
  const logDuplicateResolution = useLogDuplicateResolutionMutation();
  const [conceptFilter, setConceptFilter] = useState("");
  const conceptsQuery = useAdminConceptsPaginatedQuery({
    search: conceptFilter,
    page: 1,
    pageSize: 20,
  });
  const candidateConcepts = conceptsQuery.data?.items ?? [];

  const meta = initialResource?.type_metadata;

  const [title, setTitle] = useState(initialResource?.title ?? "");
  const [slug, setSlug] = useState(initialResource?.slug ?? "");
  const [slugManual, setSlugManual] = useState(initialResource !== null);
  const [url, setUrl] = useState(initialResource?.url ?? "");
  const [resourceTypeKey, setResourceTypeKey] = useState(
    initialResource?.resource_type_key ?? categories[0]?.key ?? "official_documentation"
  );
  const [description, setDescription] = useState(initialResource?.description ?? "");
  const [publisher, setPublisher] = useState(initialResource?.publisher ?? "");
  const [author, setAuthor] = useState(initialResource?.author ?? "");
  const [difficulty, setDifficulty] = useState<ResourceDifficulty | "">(
    (initialResource?.difficulty as ResourceDifficulty | null | undefined) ?? ""
  );
  const [accessType, setAccessType] = useState<ResourceAccessType>(
    (initialResource?.access_type as ResourceAccessType | undefined) ?? "free"
  );
  const [language, setLanguage] = useState(initialResource?.language ?? "en");
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    initialResource?.estimated_minutes !== null && initialResource?.estimated_minutes !== undefined
      ? String(initialResource.estimated_minutes)
      : ""
  );
  const [publicationDate, setPublicationDate] = useState(initialResource?.publication_date ?? "");
  const [sourceUpdatedAt, setSourceUpdatedAt] = useState(initialResource?.source_updated_at ?? "");
  const [license, setLicense] = useState(initialResource?.license ?? "");
  const [thumbnailUrl, setThumbnailUrl] = useState(initialResource?.thumbnail_url ?? "");
  const [changeSummary, setChangeSummary] = useState("");
  const [selectedConceptIds, setSelectedConceptIds] = useState<string[]>([]);

  // Structured category-specific metadata state
  const [isbn, setIsbn] = useState(getStringMeta(meta, "isbn"));
  const [edition, setEdition] = useState(getStringMeta(meta, "edition"));
  const [doi, setDoi] = useState(getStringMeta(meta, "doi"));
  const [venue, setVenue] = useState(getStringMeta(meta, "venue"));
  const [volume, setVolume] = useState(getStringMeta(meta, "volume"));
  const [pages, setPages] = useState(getStringMeta(meta, "pages"));
  const [platform, setPlatform] = useState(getStringMeta(meta, "platform"));
  const [instructor, setInstructor] = useState(getStringMeta(meta, "instructor"));
  const [repoHost, setRepoHost] = useState(getStringMeta(meta, "host"));
  const [repoOwner, setRepoOwner] = useState(getStringMeta(meta, "owner"));
  const [repoName, setRepoName] = useState(getStringMeta(meta, "repository_name"));
  const [primaryLanguage, setPrimaryLanguage] = useState(getStringMeta(meta, "primary_language"));
  const [officialWebsite, setOfficialWebsite] = useState(getStringMeta(meta, "official_website"));
  const [docsUrl, setDocsUrl] = useState(getStringMeta(meta, "documentation_url"));
  const [installUrl, setInstallUrl] = useState(getStringMeta(meta, "installation_url"));
  const [issuingOrg, setIssuingOrg] = useState(getStringMeta(meta, "issuing_organization"));
  const [standardId, setStandardId] = useState(getStringMeta(meta, "standard_identifier"));
  const [standardVersion, setStandardVersion] = useState(getStringMeta(meta, "version"));

  const [duplicates, setDuplicates] = useState<DuplicateCandidateMatch[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateNote, setDuplicateNote] = useState<string | null>(null);

  const isSaving = createMutation.isPending || updateMutation.isPending;

  const buildTypeMetadataPayload = (): Record<string, unknown> => {
    switch (resourceTypeKey) {
      case "book":
        return { isbn, edition };
      case "research_paper":
        return { doi, venue, volume, pages };
      case "online_course":
        return { platform, instructor };
      case "repository":
        return {
          host: repoHost,
          owner: repoOwner,
          repository_name: repoName,
          primary_language: primaryLanguage,
        };
      case "tool_reference":
        return {
          official_website: officialWebsite,
          documentation_url: docsUrl,
          installation_url: installUrl,
        };
      case "standard_specification":
      case "rfc_document":
        return {
          issuing_organization: issuingOrg,
          standard_identifier: standardId,
          version: standardVersion,
        };
      default:
        return {};
    }
  };

  const handleCheckDuplicates = async () => {
    setFormError(null);
    setDuplicateNote(null);
    try {
      const matches = await duplicateLookup.mutateAsync({
        url,
        title,
        doi: doi || null,
        isbn: isbn || null,
        repoHost: repoHost || null,
        repoOwner: repoOwner || null,
        repoName: repoName || null,
        excludeResourceId: initialResource?.id ?? null,
      });
      setDuplicates(matches);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Duplicate lookup failed.");
    }
  };

  const handleRecordDuplicateDisposition = async (
    candidateId: string,
    resolution: DuplicateResolution
  ) => {
    if (!initialResource) return;
    try {
      await logDuplicateResolution.mutateAsync({
        resourceId: initialResource.id,
        candidateResourceId: candidateId,
        resolution,
        notes: `Recorded via resource editor for ${initialResource.slug}`,
      });
      setDuplicateNote(`Recorded disposition "${resolution}" in audit log.`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Failed to record disposition.");
    }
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

    let validatedMeta: Record<string, unknown> = {};
    try {
      validatedMeta = validateResourceTypeMetadata(resourceTypeKey, buildTypeMetadataPayload());
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Invalid category metadata.");
      return;
    }

    const parsed = resourceInputSchema.safeParse({
      slug,
      url,
      resourceTypeKey,
      title,
      description,
      publisher: publisher || undefined,
      author: author || undefined,
      difficulty: difficulty || null,
      accessType,
      language: language || undefined,
      estimatedMinutes: parsedMinutes,
      publicationDate: publicationDate || undefined,
      sourceUpdatedAt: sourceUpdatedAt || undefined,
      license: license || undefined,
      thumbnailUrl: thumbnailUrl || undefined,
      typeMetadata: validatedMeta,
      conceptIds: selectedConceptIds,
      changeSummary: changeSummary || (initialResource ? "Metadata updated" : "Initial submission"),
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Please review resource form errors.");
      return;
    }

    try {
      const saved = initialResource
        ? await updateMutation.mutateAsync({ resourceId: initialResource.id, input: parsed.data })
        : await createMutation.mutateAsync(parsed.data);
      onSaved(saved);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Failed to save resource.");
    }
  };

  const willInvalidateVerified =
    initialResource !== null &&
    initialResource.status === "verified" &&
    normalizeCanonicalUrl(url) !== initialResource.canonical_url;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">
              {initialResource
                ? `Edit Resource: ${initialResource.title}`
                : "Create Learning Resource"}
            </CardTitle>
            <CardDescription>
              New resources always start as Unverified and require explicit administrator
              verification before learners can discover them.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={duplicateLookup.isPending}
            onClick={() => {
              void handleCheckDuplicates();
            }}
          >
            <SearchCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {duplicateLookup.isPending ? "Checking..." : "Check Duplicates"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {duplicates !== null ? (
          <div className="rounded-md border border-border bg-background/60 p-3 text-xs">
            {duplicates.length === 0 ? (
              <p className="font-medium text-emerald-700 dark:text-emerald-300">
                No matching canonical URL, DOI, ISBN, repository, or title duplicates found.
              </p>
            ) : (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  {duplicates.length} potential duplicate candidate(s) found (review before saving):
                </p>
                {duplicates.map((match) => (
                  <div
                    key={match.resource_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">{match.title}</span>
                        <Badge variant="outline">{match.match_reason}</Badge>
                        <ResourceStatusBadge status={match.status} />
                      </div>
                      <p className="break-all font-mono text-[11px] text-muted-foreground">
                        {match.canonical_url}
                      </p>
                    </div>
                    {initialResource ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          void handleRecordDuplicateDisposition(
                            match.resource_id,
                            "confirmed_distinct"
                          );
                        }}
                      >
                        Mark Distinct
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
            {duplicateNote ? (
              <p className="mt-2 text-emerald-600 dark:text-emerald-400">{duplicateNote}</p>
            ) : null}
          </div>
        ) : null}

        {willInvalidateVerified ? (
          <p
            role="status"
            className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Destination URL changed on a Verified resource. Saving will automatically move its
            status to Needs Review and record an invalidation history event.
          </p>
        ) : null}

        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-4"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="res-title" className="text-sm font-medium">
                Title
              </label>
              <Input
                id="res-title"
                value={title}
                onChange={(e) => {
                  const next = e.target.value;
                  setTitle(next);
                  if (!slugManual && !initialResource) {
                    setSlug(slugify(next));
                  }
                }}
                required
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="res-slug" className="text-sm font-medium">
                Slug
              </label>
              <Input
                id="res-slug"
                value={slug}
                onChange={(e) => {
                  setSlugManual(true);
                  setSlug(e.target.value);
                }}
                required
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="res-url" className="text-sm font-medium">
                Destination URL
              </label>
              <Input
                id="res-url"
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                }}
                placeholder="https://datatracker.ietf.org/doc/html/rfc8446"
                required
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="res-category" className="text-sm font-medium">
                Resource Category
              </label>
              <select
                id="res-category"
                value={resourceTypeKey}
                onChange={(e) => {
                  setResourceTypeKey(e.target.value);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
              >
                {categories.map((cat) => (
                  <option key={cat.key} value={cat.key}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="res-access" className="text-sm font-medium">
                Access Type
              </label>
              <select
                id="res-access"
                value={accessType}
                onChange={(e) => {
                  setAccessType(e.target.value as ResourceAccessType);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
              >
                {RESOURCE_ACCESS_TYPE_VALUES.map((val) => (
                  <option key={val} value={val}>
                    {RESOURCE_ACCESS_LABELS[val]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="res-publisher" className="text-sm font-medium">
                Publisher
              </label>
              <Input
                id="res-publisher"
                value={publisher}
                onChange={(e) => {
                  setPublisher(e.target.value);
                }}
                placeholder="IETF, OWASP, MITRE..."
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="res-author" className="text-sm font-medium">
                Author / Creator
              </label>
              <Input
                id="res-author"
                value={author}
                onChange={(e) => {
                  setAuthor(e.target.value);
                }}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="res-difficulty" className="text-sm font-medium">
                Difficulty
              </label>
              <select
                id="res-difficulty"
                value={difficulty}
                onChange={(e) => {
                  setDifficulty(e.target.value as ResourceDifficulty | "");
                }}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
              >
                <option value="">Unspecified</option>
                {RESOURCE_DIFFICULTY_VALUES.map((val) => (
                  <option key={val} value={val}>
                    {val}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="res-minutes" className="text-sm font-medium">
                Estimated Minutes
              </label>
              <Input
                id="res-minutes"
                type="number"
                min={0}
                value={estimatedMinutes}
                onChange={(e) => {
                  setEstimatedMinutes(e.target.value);
                }}
                placeholder="45"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="res-language" className="text-sm font-medium">
                Language
              </label>
              <Input
                id="res-language"
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value);
                }}
                placeholder="en"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="res-license" className="text-sm font-medium">
                License
              </label>
              <Input
                id="res-license"
                value={license}
                onChange={(e) => {
                  setLicense(e.target.value);
                }}
                placeholder="Apache-2.0, CC BY-SA 4.0..."
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="res-pub-date" className="text-sm font-medium">
                Publication Date (YYYY-MM-DD)
              </label>
              <Input
                id="res-pub-date"
                value={publicationDate}
                onChange={(e) => {
                  setPublicationDate(e.target.value);
                }}
                placeholder="2024-05-01"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="res-updated-date" className="text-sm font-medium">
                Source Last Updated (YYYY-MM-DD)
              </label>
              <Input
                id="res-updated-date"
                value={sourceUpdatedAt}
                onChange={(e) => {
                  setSourceUpdatedAt(e.target.value);
                }}
                placeholder="2025-11-15"
              />
            </div>

            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="res-thumb" className="text-sm font-medium">
                Thumbnail Image URL (optional)
              </label>
              <Input
                id="res-thumb"
                type="url"
                value={thumbnailUrl}
                onChange={(e) => {
                  setThumbnailUrl(e.target.value);
                }}
                placeholder="https://..."
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="res-desc" className="text-sm font-medium">
              Description
            </label>
            <textarea
              id="res-desc"
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
              }}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs"
            />
          </div>

          {/* Dynamic Category-Specific Metadata Section */}
          {resourceTypeKey === "book" ? (
            <div className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="meta-isbn" className="text-xs font-medium">
                  ISBN-10 / ISBN-13
                </label>
                <Input
                  id="meta-isbn"
                  value={isbn}
                  onChange={(e) => {
                    setIsbn(e.target.value);
                  }}
                  placeholder="978-0-470-47424-2"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-edition" className="text-xs font-medium">
                  Edition
                </label>
                <Input
                  id="meta-edition"
                  value={edition}
                  onChange={(e) => {
                    setEdition(e.target.value);
                  }}
                  placeholder="2nd Edition"
                />
              </div>
            </div>
          ) : null}

          {resourceTypeKey === "research_paper" ? (
            <div className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="meta-doi" className="text-xs font-medium">
                  DOI
                </label>
                <Input
                  id="meta-doi"
                  value={doi}
                  onChange={(e) => {
                    setDoi(e.target.value);
                  }}
                  placeholder="10.1109/SP40000.2020.00010"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-venue" className="text-xs font-medium">
                  Journal / Conference
                </label>
                <Input
                  id="meta-venue"
                  value={venue}
                  onChange={(e) => {
                    setVenue(e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-volume" className="text-xs font-medium">
                  Volume
                </label>
                <Input
                  id="meta-volume"
                  value={volume}
                  onChange={(e) => {
                    setVolume(e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-pages" className="text-xs font-medium">
                  Pages
                </label>
                <Input
                  id="meta-pages"
                  value={pages}
                  onChange={(e) => {
                    setPages(e.target.value);
                  }}
                  placeholder="112-128"
                />
              </div>
            </div>
          ) : null}

          {resourceTypeKey === "online_course" ? (
            <div className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="meta-platform" className="text-xs font-medium">
                  Course Platform
                </label>
                <Input
                  id="meta-platform"
                  value={platform}
                  onChange={(e) => {
                    setPlatform(e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-instructor" className="text-xs font-medium">
                  Instructor
                </label>
                <Input
                  id="meta-instructor"
                  value={instructor}
                  onChange={(e) => {
                    setInstructor(e.target.value);
                  }}
                />
              </div>
            </div>
          ) : null}

          {resourceTypeKey === "repository" ? (
            <div className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="meta-repo-host" className="text-xs font-medium">
                  Repository Host
                </label>
                <Input
                  id="meta-repo-host"
                  value={repoHost}
                  onChange={(e) => {
                    setRepoHost(e.target.value);
                  }}
                  placeholder="github.com"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-repo-owner" className="text-xs font-medium">
                  Owner / Org
                </label>
                <Input
                  id="meta-repo-owner"
                  value={repoOwner}
                  onChange={(e) => {
                    setRepoOwner(e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-repo-name" className="text-xs font-medium">
                  Repository Name
                </label>
                <Input
                  id="meta-repo-name"
                  value={repoName}
                  onChange={(e) => {
                    setRepoName(e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-repo-lang" className="text-xs font-medium">
                  Primary Language
                </label>
                <Input
                  id="meta-repo-lang"
                  value={primaryLanguage}
                  onChange={(e) => {
                    setPrimaryLanguage(e.target.value);
                  }}
                />
              </div>
            </div>
          ) : null}

          {resourceTypeKey === "tool_reference" ? (
            <div className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="meta-tool-site" className="text-xs font-medium">
                  Official Website
                </label>
                <Input
                  id="meta-tool-site"
                  type="url"
                  value={officialWebsite}
                  onChange={(e) => {
                    setOfficialWebsite(e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-tool-docs" className="text-xs font-medium">
                  Documentation URL
                </label>
                <Input
                  id="meta-tool-docs"
                  type="url"
                  value={docsUrl}
                  onChange={(e) => {
                    setDocsUrl(e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="meta-tool-install" className="text-xs font-medium">
                  Installation Docs URL
                </label>
                <Input
                  id="meta-tool-install"
                  type="url"
                  value={installUrl}
                  onChange={(e) => {
                    setInstallUrl(e.target.value);
                  }}
                />
              </div>
            </div>
          ) : null}

          {resourceTypeKey === "standard_specification" || resourceTypeKey === "rfc_document" ? (
            <div className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="meta-std-org" className="text-xs font-medium">
                  Issuing Organization
                </label>
                <Input
                  id="meta-std-org"
                  value={issuingOrg}
                  onChange={(e) => {
                    setIssuingOrg(e.target.value);
                  }}
                  placeholder="IETF, NIST, ISO..."
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-std-id" className="text-xs font-medium">
                  Standard Identifier
                </label>
                <Input
                  id="meta-std-id"
                  value={standardId}
                  onChange={(e) => {
                    setStandardId(e.target.value);
                  }}
                  placeholder="RFC 8446 / SP 800-53"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="meta-std-ver" className="text-xs font-medium">
                  Version
                </label>
                <Input
                  id="meta-std-ver"
                  value={standardVersion}
                  onChange={(e) => {
                    setStandardVersion(e.target.value);
                  }}
                />
              </div>
            </div>
          ) : null}

          {!initialResource ? (
            <div className="space-y-2 rounded-md border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium">Initial Concept Associations (Optional)</span>
                <span className="text-[11px] text-muted-foreground">
                  {selectedConceptIds.length} selected
                </span>
              </div>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  aria-label="Filter initial concepts"
                  value={conceptFilter}
                  onChange={(e) => {
                    setConceptFilter(e.target.value);
                  }}
                  placeholder="Search concepts by name or slug..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
              {candidateConcepts.length === 0 ? (
                <p className="text-xs text-muted-foreground">No matching concepts found.</p>
              ) : (
                <div className="grid max-h-36 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {candidateConcepts.map((concept) => {
                    const checked = selectedConceptIds.includes(concept.id);
                    return (
                      <label
                        key={concept.id}
                        className="flex items-center gap-2 text-xs text-foreground"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedConceptIds((prev) => [...prev, concept.id]);
                            } else {
                              setSelectedConceptIds((prev) =>
                                prev.filter((id) => id !== concept.id)
                              );
                            }
                          }}
                        />
                        <span className="truncate">{concept.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {initialResource ? (
            <div className="space-y-1">
              <label htmlFor="res-change-summary" className="text-sm font-medium">
                Revision Change Summary
              </label>
              <Input
                id="res-change-summary"
                value={changeSummary}
                onChange={(e) => {
                  setChangeSummary(e.target.value);
                }}
                placeholder="Describe metadata update for immutable revision log..."
              />
            </div>
          ) : null}

          {formError ? (
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
              {formError}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isSaving}>
              {isSaving
                ? "Saving..."
                : initialResource
                  ? "Save Resource Revision"
                  : "Create Resource"}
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

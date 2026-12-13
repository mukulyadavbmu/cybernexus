import { Globe, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useSubmitControlledUrlMutation } from "@/modules/ingestion/hooks/useIngestionQueries";
import { urlSubmissionFormSchema } from "@/modules/ingestion/schemas/ingestion.schemas";
import { useResourceCategoriesQuery } from "@/modules/resources/hooks/useResourceQueries";
import {
  RESOURCE_ACCESS_LABELS,
  RESOURCE_ACCESS_TYPE_VALUES,
  RESOURCE_DIFFICULTY_VALUES,
} from "@/modules/resources/schemas/resource.schemas";
import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";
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

interface ControlledUrlSubmissionFormProps {
  onStaged: (jobId: string) => void;
}

/**
 * SSRF-safe external URL submission form that enters resources into the staged
 * awaiting_review queue without unrestricted server-side remote scraping.
 */
export function ControlledUrlSubmissionForm({
  onStaged,
}: ControlledUrlSubmissionFormProps): React.JSX.Element {
  const categoriesQuery = useResourceCategoriesQuery();
  const submitMutation = useSubmitControlledUrlMutation();

  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManual, setSlugManual] = useState(false);
  const [resourceTypeKey, setResourceTypeKey] = useState("official_documentation");
  const [description, setDescription] = useState("");
  const [publisher, setPublisher] = useState("");
  const [author, setAuthor] = useState("");
  const [accessType, setAccessType] =
    useState<(typeof RESOURCE_ACCESS_TYPE_VALUES)[number]>("free");
  const [difficulty, setDifficulty] = useState<(typeof RESOURCE_DIFFICULTY_VALUES)[number] | "">(
    ""
  );
  const [conceptSlugsRaw, setConceptSlugsRaw] = useState("");
  const [isAiAssisted, setIsAiAssisted] = useState(false);
  const [aiProviderLabel, setAiProviderLabel] = useState("");

  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const urlCheck = url.trim().length > 0 ? validateExternalResourceUrl(url) : null;
  const categories = categoriesQuery.data ?? [];

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    setStatusMessage(null);

    const parsed = urlSubmissionFormSchema.safeParse({
      url,
      title,
      slug,
      resourceTypeKey,
      description,
      publisher,
      author,
      accessType,
      difficulty: difficulty || null,
      conceptSlugsRaw,
      isAiAssisted,
      aiProviderLabel,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check URL submission fields.");
      return;
    }

    try {
      const res = await submitMutation.mutateAsync(parsed.data);
      const dupCount = res.items.filter((item) => item.has_duplicates).length;
      setStatusMessage(
        dupCount > 0
          ? "Staged for review with potential duplicate candidates flagged."
          : "URL resource staged cleanly into Awaiting Review."
      );
      setUrl("");
      setTitle("");
      setSlug("");
      setSlugManual(false);
      setDescription("");
      setPublisher("");
      setAuthor("");
      setConceptSlugsRaw("");
      onStaged(res.job.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to stage URL submission.");
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Globe className="h-4 w-4 text-primary" aria-hidden="true" />
          Controlled URL Resource Submission
        </CardTitle>
        <CardDescription>
          Validates public HTTP/HTTPS destinations against SSRF rules (blocking localhost, RFC1918
          ranges, loopback IPv6, and cloud metadata IPs). No server-side scraping is performed;
          metadata enters Awaiting Review and requires explicit administrator approval.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            void handleSubmit(event);
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="ingest-url-input" className="text-xs font-medium">
              Destination URL
            </label>
            <Input
              id="ingest-url-input"
              type="url"
              placeholder="https://csrc.nist.gov/pubs/sp/800/207/final"
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
              }}
              required
            />
            {urlCheck ? (
              <p
                className={`flex items-center gap-1.5 text-xs ${
                  urlCheck.valid ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"
                }`}
              >
                {urlCheck.valid ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Public HTTP/HTTPS URL passes SSRF safety validation.
                  </>
                ) : (
                  <>
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    {urlCheck.reason}
                  </>
                )}
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="ingest-url-title" className="text-xs font-medium">
                Resource Title
              </label>
              <Input
                id="ingest-url-title"
                value={title}
                onChange={(event) => {
                  const next = event.target.value;
                  setTitle(next);
                  if (!slugManual) {
                    setSlug(slugify(next));
                  }
                }}
                placeholder="NIST SP 800-207: Zero Trust Architecture"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ingest-url-slug" className="text-xs font-medium">
                Canonical Slug
              </label>
              <Input
                id="ingest-url-slug"
                value={slug}
                onChange={(event) => {
                  setSlugManual(true);
                  setSlug(event.target.value.toLowerCase());
                }}
                placeholder="nist-sp-800-207"
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor="ingest-url-category" className="text-xs font-medium">
                Category
              </label>
              <select
                id="ingest-url-category"
                value={resourceTypeKey}
                onChange={(event) => {
                  setResourceTypeKey(event.target.value);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {categories.length > 0 ? (
                  categories.map((cat) => (
                    <option key={cat.key} value={cat.key}>
                      {cat.label}
                    </option>
                  ))
                ) : (
                  <option value="official_documentation">Official Documentation</option>
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ingest-url-access" className="text-xs font-medium">
                Access Type
              </label>
              <select
                id="ingest-url-access"
                value={accessType}
                onChange={(event) => {
                  setAccessType(event.target.value as (typeof RESOURCE_ACCESS_TYPE_VALUES)[number]);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {RESOURCE_ACCESS_TYPE_VALUES.map((val) => (
                  <option key={val} value={val}>
                    {RESOURCE_ACCESS_LABELS[val]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ingest-url-difficulty" className="text-xs font-medium">
                Difficulty (Optional)
              </label>
              <select
                id="ingest-url-difficulty"
                value={difficulty}
                onChange={(event) => {
                  setDifficulty(
                    event.target.value as (typeof RESOURCE_DIFFICULTY_VALUES)[number] | ""
                  );
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Unspecified</option>
                {RESOURCE_DIFFICULTY_VALUES.map((val) => (
                  <option key={val} value={val}>
                    {val}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="ingest-url-publisher" className="text-xs font-medium">
                Publisher (Optional)
              </label>
              <Input
                id="ingest-url-publisher"
                value={publisher}
                onChange={(event) => {
                  setPublisher(event.target.value);
                }}
                placeholder="NIST / IETF / OWASP"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ingest-url-concepts" className="text-xs font-medium">
                Target Concept Slugs (Optional, comma-separated)
              </label>
              <Input
                id="ingest-url-concepts"
                value={conceptSlugsRaw}
                onChange={(event) => {
                  setConceptSlugsRaw(event.target.value);
                }}
                placeholder="zero-trust-architecture, transport-layer-security"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ingest-url-description" className="text-xs font-medium">
              Description & Provenance Summary
            </label>
            <textarea
              id="ingest-url-description"
              rows={3}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
              }}
              placeholder="Summarize authority, scope, and why this resource maps to target concepts."
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div className="rounded-md border border-border bg-muted/30 p-3">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={isAiAssisted}
                onChange={(event) => {
                  setIsAiAssisted(event.target.checked);
                }}
                className="h-4 w-4 rounded border-input"
              />
              Tag submission as AI-assisted draft provenance (`ai_generated`)
            </label>
            {isAiAssisted ? (
              <div className="mt-2 space-y-1">
                <label htmlFor="ingest-url-ai-label" className="text-xs text-muted-foreground">
                  AI Provider / Tool Label
                </label>
                <Input
                  id="ingest-url-ai-label"
                  value={aiProviderLabel}
                  onChange={(event) => {
                    setAiProviderLabel(event.target.value);
                  }}
                  placeholder="e.g., external-research-assistant"
                />
              </div>
            ) : null}
          </div>

          {formError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {formError}
            </p>
          ) : null}

          {statusMessage ? (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {statusMessage}
            </p>
          ) : null}

          <Button type="submit" disabled={submitMutation.isPending}>
            {submitMutation.isPending ? "Staging URL..." : "Stage URL for Review"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

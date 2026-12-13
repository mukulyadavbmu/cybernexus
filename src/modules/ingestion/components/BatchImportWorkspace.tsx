import { AlertTriangle, CheckCircle2, FileJson, FileSpreadsheet, Upload } from "lucide-react";
import { useState } from "react";
import {
  useDuplicatePrecheckMutation,
  useSubmitIngestionJobMutation,
} from "@/modules/ingestion/hooks/useIngestionQueries";
import { ingestionFileUploadMetaSchema } from "@/modules/ingestion/schemas/ingestion.schemas";
import type {
  IngestionSourceType,
  IngestionTargetType,
  StagedBatchRowPreview,
} from "@/modules/ingestion/types/ingestion.types";
import { detectWithinBatchDuplicates } from "@/modules/ingestion/utilities/duplicateDetector";
import {
  computeSha256Hex,
  parseIngestionCsvContent,
  parseIngestionJsonContent,
} from "@/modules/ingestion/utilities/fileParsers";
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

interface BatchImportWorkspaceProps {
  onJobSubmitted: (jobId: string) => void;
}

const SAMPLE_JSON_CONCEPTS = `[
  {
    "target_type": "concept",
    "name": "Least Privilege Access Control",
    "slug": "least-privilege-access-control",
    "primary_domain_slug": "identity-access-management",
    "difficulty": "beginner",
    "estimated_minutes": 25,
    "short_description": "Restrict principals to minimum permissions needed for authorized tasks.",
    "body_markdown": "## Overview\\nPrinciple of least privilege reduces blast radius across identities and workloads."
  }
]`;

const SAMPLE_CSV_RESOURCES = `title,slug,url,resource_type_key,access_type,difficulty,concept_slugs,description
OWASP API Security Top 10,owasp-api-security-top-10,https://owasp.org/API-Security/,standard_specification,free,intermediate,api-security,Authoritative API threat matrix from OWASP.`;

/**
 * JSON & CSV staged batch importer with MIME/size validation, SHA-256 provenance,
 * per-row Zod error isolation, and client + server duplicate detection prior to staging.
 */
export function BatchImportWorkspace({
  onJobSubmitted,
}: BatchImportWorkspaceProps): React.JSX.Element {
  const duplicatePrecheck = useDuplicatePrecheckMutation();
  const submitMutation = useSubmitIngestionJobMutation();

  const [format, setFormat] = useState<"json" | "csv">("json");
  const [defaultTargetType, setDefaultTargetType] = useState<IngestionTargetType>("resource");
  const [isAiGenerated, setIsAiGenerated] = useState(false);
  const [aiProviderLabel, setAiProviderLabel] = useState("");
  const [sourceName, setSourceName] = useState("manual-batch.json");
  const [sourceMimeType, setSourceMimeType] = useState<string | null>("application/json");
  const [rawText, setRawText] = useState("");
  const [checksumHex, setChecksumHex] = useState<string | null>(null);

  const [parseError, setParseError] = useState<string | null>(null);
  const [previewRows, setPreviewRows] = useState<StagedBatchRowPreview[]>([]);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function runParseAndPreview(
    nextText: string,
    nextFormat: "json" | "csv",
    target: IngestionTargetType
  ): Promise<void> {
    setParseError(null);
    setSubmitMessage(null);
    setSubmitError(null);

    if (nextText.trim().length === 0) {
      setPreviewRows([]);
      setChecksumHex(null);
      return;
    }

    const result =
      nextFormat === "json"
        ? parseIngestionJsonContent(nextText, target)
        : parseIngestionCsvContent(nextText, target);

    if (result.fatalError) {
      setParseError(result.fatalError);
      setPreviewRows([]);
      return;
    }

    const withBatchDups = detectWithinBatchDuplicates(result.rows);
    setPreviewRows(withBatchDups);
    const hash = await computeSha256Hex(nextText);
    setChecksumHex(hash);
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setSubmitMessage(null);
    setSubmitError(null);

    const metaCheck = ingestionFileUploadMetaSchema.safeParse({
      fileName: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
    });

    if (!metaCheck.success) {
      setParseError(metaCheck.error.issues[0]?.message ?? "Invalid ingestion file.");
      setPreviewRows([]);
      return;
    }

    const inferredFormat: "json" | "csv" = /\.csv$/i.test(file.name) ? "csv" : "json";
    setFormat(inferredFormat);
    setSourceName(file.name);
    setSourceMimeType(file.type || (inferredFormat === "csv" ? "text/csv" : "application/json"));

    const text = await file.text();
    setRawText(text);
    await runParseAndPreview(text, inferredFormat, defaultTargetType);
  }

  async function handleCanonicalDuplicateCheck(): Promise<void> {
    if (previewRows.length === 0) return;
    setSubmitError(null);
    try {
      const serverMap = await duplicatePrecheck.mutateAsync(previewRows);
      setPreviewRows((prev) =>
        prev.map((row) => ({
          ...row,
          duplicateCandidates: serverMap.get(row.rowIndex) ?? row.duplicateCandidates,
        }))
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to run canonical duplicate check."
      );
    }
  }

  async function handleStageBatch(): Promise<void> {
    if (previewRows.length === 0) return;
    setSubmitError(null);
    setSubmitMessage(null);

    const hasConcepts = previewRows.some((r) => r.targetType === "concept");
    const hasResources = previewRows.some((r) => r.targetType === "resource");
    const targetEntityType =
      hasConcepts && hasResources ? "mixed" : hasConcepts ? "concept" : "resource";

    const sourceType: IngestionSourceType = isAiGenerated
      ? "ai_generated"
      : format === "csv"
        ? "csv_import"
        : "json_import";

    try {
      const byteLen = new TextEncoder().encode(rawText).byteLength;
      const hash = checksumHex ?? (await computeSha256Hex(rawText));

      const res = await submitMutation.mutateAsync({
        sourceType,
        targetEntityType,
        sourceName,
        sourceMimeType,
        sourceSizeBytes: byteLen,
        sourceChecksumSha256: hash,
        aiProviderLabel: isAiGenerated ? aiProviderLabel.trim() || "ai-import-batch" : null,
        items: previewRows.map((row) => ({
          ...row.rawPayload,
          ...row.normalizedPayload,
          target_type: row.targetType,
        })),
      });

      setSubmitMessage(
        `Staged Job (${String(res.job.valid_items)} awaiting review, ${String(res.job.invalid_items)} failed validation).`
      );
      setRawText("");
      setPreviewRows([]);
      setChecksumHex(null);
      onJobSubmitted(res.job.id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Failed to stage batch import.");
    }
  }

  const validCount = previewRows.filter((r) => r.isValid).length;
  const invalidCount = previewRows.length - validCount;
  const dupCount = previewRows.filter((r) => r.duplicateCandidates.length > 0).length;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          {format === "json" ? (
            <FileJson className="h-4 w-4 text-primary" aria-hidden="true" />
          ) : (
            <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden="true" />
          )}
          JSON & CSV Staged Batch Import
        </CardTitle>
        <CardDescription>
          Upload `.json` or `.csv` batches (max 2 MiB, up to 250 rows). Rows are validated
          individually and staged into Awaiting Review; invalid rows fail cleanly without blocking
          valid rows or auto-publishing.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="ingest-file-upload" className="text-xs font-medium">
              Upload JSON or CSV File
            </label>
            <Input
              id="ingest-file-upload"
              type="file"
              accept=".json,.csv,application/json,text/csv"
              onChange={(event) => {
                void handleFileSelect(event);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ingest-batch-format" className="text-xs font-medium">
              Parser Format
            </label>
            <select
              id="ingest-batch-format"
              value={format}
              onChange={(event) => {
                const next = event.target.value === "csv" ? "csv" : "json";
                setFormat(next);
                setSourceName(next === "csv" ? "manual-batch.csv" : "manual-batch.json");
                setSourceMimeType(next === "csv" ? "text/csv" : "application/json");
                void runParseAndPreview(rawText, next, defaultTargetType);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="json">Structured JSON</option>
              <option value="csv">CSV Table (RFC 4180)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ingest-default-target" className="text-xs font-medium">
              Default Row Target (if omitted in row)
            </label>
            <select
              id="ingest-default-target"
              value={defaultTargetType}
              onChange={(event) => {
                const next: IngestionTargetType =
                  event.target.value === "concept" ? "concept" : "resource";
                setDefaultTargetType(next);
                void runParseAndPreview(rawText, format, next);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="resource">Learning Resource</option>
              <option value="concept">Knowledge Concept</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setFormat("json");
              setDefaultTargetType("concept");
              setSourceName("sample-concept.json");
              setSourceMimeType("application/json");
              setRawText(SAMPLE_JSON_CONCEPTS);
              void runParseAndPreview(SAMPLE_JSON_CONCEPTS, "json", "concept");
            }}
          >
            Load Sample Concept JSON
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setFormat("csv");
              setDefaultTargetType("resource");
              setSourceName("sample-resource.csv");
              setSourceMimeType("text/csv");
              setRawText(SAMPLE_CSV_RESOURCES);
              void runParseAndPreview(SAMPLE_CSV_RESOURCES, "csv", "resource");
            }}
          >
            Load Sample Resource CSV
          </Button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ingest-raw-textarea" className="text-xs font-medium">
            Payload Content (Editable Before Staging)
          </label>
          <textarea
            id="ingest-raw-textarea"
            rows={7}
            value={rawText}
            onChange={(event) => {
              const next = event.target.value;
              setRawText(next);
              void runParseAndPreview(next, format, defaultTargetType);
            }}
            placeholder={
              format === "json"
                ? '[{"target_type": "concept", "name": "...", "slug": "...", "primary_domain_slug": "..."}]'
                : "title,slug,url,resource_type_key,description"
            }
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        <div className="rounded-md border border-border bg-muted/30 p-3">
          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={isAiGenerated}
              onChange={(event) => {
                setIsAiGenerated(event.target.checked);
              }}
              className="h-4 w-4 rounded border-input"
            />
            Mark batch as AI-generated candidate drafts (`ai_generated` provenance, never
            auto-published)
          </label>
          {isAiGenerated ? (
            <div className="mt-2 space-y-1">
              <label htmlFor="ingest-batch-ai-label" className="text-xs text-muted-foreground">
                AI Model / Provider Provenance Label
              </label>
              <Input
                id="ingest-batch-ai-label"
                value={aiProviderLabel}
                onChange={(event) => {
                  setAiProviderLabel(event.target.value);
                }}
                placeholder="e.g., gemini-draft-export / local-ollama"
              />
            </div>
          ) : null}
        </div>

        {parseError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
          >
            {parseError}
          </div>
        ) : null}

        {previewRows.length > 0 ? (
          <div className="space-y-3 rounded-md border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="outline">Total Rows: {previewRows.length}</Badge>
                <Badge
                  variant="outline"
                  className="border-emerald-600/30 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300"
                >
                  Valid: {validCount}
                </Badge>
                {invalidCount > 0 ? (
                  <Badge variant="destructive">Invalid: {invalidCount}</Badge>
                ) : null}
                {dupCount > 0 ? (
                  <Badge
                    variant="outline"
                    className="border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                  >
                    Duplicates Flagged: {dupCount}
                  </Badge>
                ) : null}
                {checksumHex ? (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    SHA-256: {checksumHex.slice(0, 12)}…
                  </span>
                ) : null}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={duplicatePrecheck.isPending}
                onClick={() => {
                  void handleCanonicalDuplicateCheck();
                }}
              >
                {duplicatePrecheck.isPending ? "Checking..." : "Check Canonical Duplicates"}
              </Button>
            </div>

            <div className="max-h-72 overflow-x-auto rounded border border-border">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-2.5 py-2 font-medium">#</th>
                    <th className="px-2.5 py-2 font-medium">Type</th>
                    <th className="px-2.5 py-2 font-medium">Title / Name</th>
                    <th className="px-2.5 py-2 font-medium">Slug</th>
                    <th className="px-2.5 py-2 font-medium">Validation & Duplicates</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {previewRows.map((row) => (
                    <tr key={row.rowIndex}>
                      <td className="px-2.5 py-2 font-mono text-muted-foreground">
                        {row.rowIndex + 1}
                      </td>
                      <td className="px-2.5 py-2">
                        <Badge variant="secondary">{row.targetType}</Badge>
                      </td>
                      <td className="px-2.5 py-2 font-medium">{row.titlePreview}</td>
                      <td className="px-2.5 py-2 font-mono text-muted-foreground">
                        {row.slug || "—"}
                      </td>
                      <td className="space-y-1 px-2.5 py-2">
                        {row.isValid ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Ready for review
                          </span>
                        ) : (
                          <ul className="list-disc space-y-0.5 pl-4 text-destructive">
                            {row.validationErrors.map((err, i) => (
                              <li key={i}>{err}</li>
                            ))}
                          </ul>
                        )}
                        {row.duplicateCandidates.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              Duplicate match:{" "}
                              {row.duplicateCandidates
                                .map((d) => `${d.label} (${d.match_reason})`)
                                .join("; ")}
                            </span>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Valid rows enter `awaiting_review`; invalid rows enter `failed` with errors
                recorded.
              </p>
              <Button
                type="button"
                disabled={submitMutation.isPending}
                onClick={() => {
                  void handleStageBatch();
                }}
              >
                <Upload className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                {submitMutation.isPending
                  ? "Staging..."
                  : `Stage ${String(previewRows.length)} Row(s) for Review`}
              </Button>
            </div>
          </div>
        ) : null}

        {submitError ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {submitError}
          </p>
        ) : null}

        {submitMessage ? (
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {submitMessage}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

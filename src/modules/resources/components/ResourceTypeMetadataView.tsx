import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";
import type { Json } from "@/lib/supabase";

const METADATA_FIELD_LABELS: Record<string, string> = {
  isbn: "ISBN",
  edition: "Edition",
  series: "Series",
  page_count: "Page Count",
  doi: "DOI",
  venue: "Journal / Conference",
  volume: "Volume",
  issue: "Issue",
  pages: "Pages",
  arxiv_id: "arXiv ID",
  platform: "Platform",
  instructor: "Instructor",
  duration_hours: "Duration (hours)",
  certificate_available: "Certificate Available",
  host: "Source Host",
  owner: "Owner / Organization",
  repository_name: "Repository",
  primary_language: "Primary Language",
  default_branch: "Default Branch",
  official_website: "Official Website",
  documentation_url: "Documentation URL",
  installation_url: "Installation Docs",
  supported_platforms: "Supported Platforms",
  issuing_organization: "Issuing Organization",
  standard_identifier: "Standard Identifier",
  version: "Version",
};

const URL_KEYS = new Set(["official_website", "documentation_url", "installation_url"]);

function formatMetadataValue(key: string, value: unknown): React.ReactNode {
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (Array.isArray(value)) {
    return value.map(String).join(", ");
  }
  if (typeof value === "string" && URL_KEYS.has(key) && validateExternalResourceUrl(value).valid) {
    return (
      <a
        href={value}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline underline-offset-2"
      >
        {value}
      </a>
    );
  }
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  return JSON.stringify(value);
}

/**
 * Displays verified category-specific structured metadata stored in `resources.type_metadata`.
 */
export function ResourceTypeMetadataView({
  metadata,
}: {
  metadata: Json;
}): React.JSX.Element | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }

  const entries = Object.entries(metadata).filter(([, val]) => {
    if (val === null || val === undefined) return false;
    if (typeof val === "string") return val.trim() !== "";
    return true;
  });

  if (entries.length === 0) {
    return null;
  }

  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {entries.map(([key, val]) => (
        <div key={key} className="rounded-md border border-border bg-background/60 p-3">
          <dt className="text-xs font-medium text-muted-foreground">
            {METADATA_FIELD_LABELS[key] ?? key.replace(/_/g, " ")}
          </dt>
          <dd className="mt-1 break-all text-sm font-medium text-foreground">
            {formatMetadataValue(key, val)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

import { ArrowUpRight, BookMarked, BookOpen, Compass, Tag } from "lucide-react";
import { Link } from "react-router";
import { HighlightedSnippet } from "@/modules/search/components/HighlightedSnippet";
import type {
  SearchEntityType,
  SearchMatchContext,
  SearchResult,
} from "@/modules/search/types/search.types";
import { Badge } from "@/shared/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/shared/components/ui/card";

const ENTITY_TYPE_LABELS: Record<SearchEntityType, string> = {
  domain: "Knowledge Domain",
  concept: "Concept",
  resource: "Verified Resource",
};

const MATCH_CONTEXT_LABELS: Record<SearchMatchContext, string> = {
  exact_title: "Exact title",
  exact_identifier: "Exact identifier",
  exact_alias: "Exact alias",
  title_match: "Title match",
  full_text: "Full-text match",
  metadata_match: "Metadata match",
  fuzzy_match: "Typo-tolerant match",
};

function renderEntityIcon(entityType: SearchEntityType): React.JSX.Element {
  switch (entityType) {
    case "domain":
      return <Compass className="h-4 w-4 text-primary" aria-hidden="true" />;
    case "resource":
      return <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />;
    case "concept":
    default:
      return <BookMarked className="h-4 w-4 text-primary" aria-hidden="true" />;
  }
}

export interface SearchResultCardProps {
  result: SearchResult;
}

export function SearchResultCard({ result }: SearchResultCardProps): React.JSX.Element {
  return (
    <Card className="transition-colors hover:border-primary/40">
      <CardHeader className="space-y-2 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground">
              {renderEntityIcon(result.entityType)}
              <span>{ENTITY_TYPE_LABELS[result.entityType]}</span>
            </span>
            {result.resourceTypeLabel ? (
              <Badge variant="secondary">{result.resourceTypeLabel}</Badge>
            ) : null}
            {result.canonicalIdentifier ? (
              <Badge variant="outline" className="font-mono text-[11px]">
                {result.canonicalIdentifier}
              </Badge>
            ) : null}
            {result.difficulty ? <Badge variant="outline">{result.difficulty}</Badge> : null}
            {result.accessType && result.accessType !== "unknown" ? (
              <Badge variant="outline">{result.accessType}</Badge>
            ) : null}
          </div>

          <Badge variant="outline" className="text-[11px]">
            {MATCH_CONTEXT_LABELS[result.matchContext]}
          </Badge>
        </div>

        <div>
          <Link
            to={result.destinationRoute}
            className="group inline-flex items-center gap-1.5 text-base font-semibold text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span>{result.title}</span>
            <ArrowUpRight
              className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
              aria-hidden="true"
            />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pt-0">
        <p className="text-sm leading-relaxed text-muted-foreground">
          <HighlightedSnippet snippet={result.snippet} fallback={result.summary} />
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {result.domains.map((domain) => (
            <Badge key={domain.id} variant="secondary" className="text-[11px] font-normal">
              {domain.name}
            </Badge>
          ))}

          {result.aliases.length > 0 ? (
            <span className="inline-flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              <Tag className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Aliases: {result.aliases.slice(0, 4).join(", ")}</span>
              {result.aliases.length > 4 ? (
                <span>+{String(result.aliases.length - 4)} more</span>
              ) : null}
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

import { BookOpen, Compass, ExternalLink, Search } from "lucide-react";
import { Link } from "react-router";
import { useToolkitRelatedKnowledgeQuery } from "@/modules/toolkit/hooks/useToolkitQueries";
import { ROUTES } from "@/shared/constants/navigation";
import { Badge } from "@/shared/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

interface RelatedKnowledgePanelProps {
  slug: string;
  relatedConcepts: readonly string[];
  searchKeywords: readonly string[];
}

/**
 * Surfaces matching published concepts and verified learning resources from CyberNexus.
 * Strictly relies on published/verified search results and safe discovery shortcuts.
 */
export function RelatedKnowledgePanel({
  slug,
  relatedConcepts,
  searchKeywords,
}: RelatedKnowledgePanelProps): React.JSX.Element {
  const query = useToolkitRelatedKnowledgeQuery(slug, relatedConcepts, searchKeywords);
  const concepts = query.data?.concepts ?? [];
  const resources = query.data?.resources ?? [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
          Related Concepts & Verified Learning Resources
        </CardTitle>
        <CardDescription>
          Connects this toolkit entry to published CyberNexus concepts and verified learning
          materials (unpublished drafts and unverified links are automatically excluded).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Concept Topics
          </p>
          <div className="flex flex-wrap gap-2">
            {relatedConcepts.map((topic) => (
              <Link
                key={topic}
                to={`${ROUTES.SEARCH}?q=${encodeURIComponent(topic)}&type=concept`}
                className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-accent"
              >
                <Search className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                {topic}
              </Link>
            ))}
          </div>
        </div>

        {concepts.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Published CyberNexus Concepts ({String(concepts.length)})
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {concepts.map((c) => (
                <Link
                  key={c.entityId}
                  to={c.destinationRoute}
                  className="rounded-md border border-border p-2.5 text-xs transition-colors hover:bg-accent/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{c.title}</span>
                    <Badge variant="outline">Concept</Badge>
                  </div>
                  {c.summary ? (
                    <p className="mt-1 line-clamp-2 text-muted-foreground">{c.summary}</p>
                  ) : null}
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {resources.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Verified Learning Resources ({String(resources.length)})
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {resources.map((res) => (
                <Link
                  key={res.entityId}
                  to={res.destinationRoute}
                  className="rounded-md border border-border p-2.5 text-xs transition-colors hover:bg-accent/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{res.title}</span>
                    <Badge variant="secondary">Verified Resource</Badge>
                  </div>
                  {res.summary ? (
                    <p className="mt-1 line-clamp-2 text-muted-foreground">{res.summary}</p>
                  ) : null}
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            <span>Explore canonical concepts and verified references directly:</span>
            <Link
              to={ROUTES.EXPLORE}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Browse Domains
            </Link>
            <Link
              to={ROUTES.RESOURCES}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Verified Resource Directory
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

import { ArrowRight, Compass, Database, Tag } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  usePublishedDomainsQuery,
  useResolveAliasQuery,
} from "@/modules/knowledge/hooks/useKnowledgeQueries";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { PageHeader } from "@/shared/components/page-header";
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
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

/**
 * Public knowledge universe directory displaying published domains and alias resolution.
 */
export function ExplorePage(): React.JSX.Element {
  useDocumentTitle("Explore Knowledge");
  const configured = isSupabaseConfigured();
  const [domainFilter, setDomainFilter] = useState("");
  const [aliasInput, setAliasInput] = useState("");

  const domainsQuery = usePublishedDomainsQuery();
  const aliasQuery = useResolveAliasQuery(aliasInput);

  const normalizedFilter = domainFilter.trim().toLowerCase();
  const filteredDomains = (domainsQuery.data ?? []).filter((domain) => {
    if (!normalizedFilter) return true;
    return (
      domain.name.toLowerCase().includes(normalizedFilter) ||
      domain.description.toLowerCase().includes(normalizedFilter) ||
      domain.slug.toLowerCase().includes(normalizedFilter)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Explore Knowledge"
        description="Browse CyberNexus cybersecurity and technology domains, recursive concept trees, and canonical alias mappings."
        badge="Knowledge Core"
      />

      {!configured ? (
        <EmptyState
          icon={Database}
          title="Local Supabase not configured"
          description="Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local to load published domains and recursive concepts from your local database."
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-medium">Filter Domains</CardTitle>
                <CardDescription>
                  Filter the visible domain directory by name or topic.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Input
                  aria-label="Filter knowledge domains"
                  placeholder="Filter domains (e.g. cryptography, linux, cloud)..."
                  value={domainFilter}
                  onChange={(event) => {
                    setDomainFilter(event.target.value);
                  }}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-medium">
                  <Tag className="h-4 w-4 text-primary" aria-hidden="true" />
                  Resolve Concept Alias
                </CardTitle>
                <CardDescription>
                  Look up exact acronyms, abbreviations, or synonyms for published concepts.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input
                  aria-label="Resolve concept alias"
                  placeholder="Enter exact alias (e.g. BOLA, XSS, PTE Permissions)..."
                  value={aliasInput}
                  onChange={(event) => {
                    setAliasInput(event.target.value);
                  }}
                />
                {aliasQuery.isLoading ? (
                  <p className="text-xs text-muted-foreground">Resolving alias...</p>
                ) : aliasQuery.data && aliasQuery.data.length > 0 ? (
                  <ul className="space-y-1.5">
                    {aliasQuery.data.map((match) => (
                      <li
                        key={`${match.concept_id}-${match.alias}`}
                        className="flex items-center justify-between rounded border border-border bg-background/60 px-3 py-1.5 text-xs"
                      >
                        <span>
                          <span className="font-medium text-foreground">{match.alias}</span>{" "}
                          <span className="text-muted-foreground">({match.alias_type})</span>
                        </span>
                        <Link
                          to={ROUTES.CONCEPT_DETAIL(match.slug)}
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          {match.name}
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : aliasInput.trim().length >= 2 && !aliasQuery.isError ? (
                  <p className="text-xs text-muted-foreground">
                    No published concept matched that exact alias.
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>

          {domainsQuery.isLoading ? (
            <LoadingState label="Loading knowledge domains..." />
          ) : domainsQuery.isError ? (
            <ErrorState
              title="Unable to load knowledge domains"
              message={domainsQuery.error.message}
              onRetry={() => {
                void domainsQuery.refetch();
              }}
            />
          ) : filteredDomains.length === 0 ? (
            <EmptyState
              icon={Compass}
              title="No matching domains found"
              description={
                normalizedFilter
                  ? "No published knowledge domains match your filter."
                  : "No published knowledge domains are currently available."
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredDomains.map((domain) => (
                <Card key={domain.id} className="flex flex-col justify-between">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">{domain.name}</CardTitle>
                      <Badge variant="outline" className="shrink-0">
                        #{domain.display_order}
                      </Badge>
                    </div>
                    <CardDescription className="pt-1">
                      {domain.description || "Cybersecurity & technology knowledge domain."}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex items-center justify-between pt-0">
                    <code className="font-mono text-xs text-muted-foreground">{domain.slug}</code>
                    <Button variant="ghost" size="sm" asChild>
                      <Link to={ROUTES.DOMAIN_DETAIL(domain.slug)}>
                        Browse tree
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

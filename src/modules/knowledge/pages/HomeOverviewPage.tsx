import { ArrowRight, BookOpen, Compass, GitBranch, Layers } from "lucide-react";
import { Link } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useOverviewMetricsQuery } from "@/modules/knowledge/hooks/useKnowledgeQueries";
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
import { NAV_ITEMS, PLATFORM_MODULES, ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

/**
 * CyberNexus platform overview displaying live published knowledge metrics,
 * featured knowledge domains, and direct workspace navigation.
 */
export function HomeOverviewPage(): React.JSX.Element {
  useDocumentTitle("Overview");

  const configured = isSupabaseConfigured();
  const metricsQuery = useOverviewMetricsQuery();
  const routeCards = NAV_ITEMS.filter((item) => item.path !== ROUTES.HOME);

  return (
    <div className="space-y-8">
      <PageHeader
        title="CyberNexus Platform Foundation"
        description="Modular cybersecurity and technology knowledge platform with Supabase identity, recursive knowledge domains and concepts, verified external resources, unified search, personal learning tracking, practical toolkit, and offline reading."
        badge="Knowledge Platform"
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to={ROUTES.EXPLORE}>
              Explore Knowledge
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        }
      />

      <section aria-labelledby="catalogue-metrics-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="catalogue-metrics-heading"
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            Live Knowledge Catalogue
          </h2>
          {configured && metricsQuery.data ? (
            <Badge variant="secondary">Synchronized from Database</Badge>
          ) : null}
        </div>

        {!configured ? (
          <Card>
            <CardHeader>
              <CardTitle as="h3" className="text-base">
                Live Catalogue Unavailable Offline
              </CardTitle>
              <CardDescription>
                Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to display live
                published domain, concept, and verified resource counts.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : metricsQuery.isLoading ? (
          <LoadingState label="Loading live catalogue metrics..." />
        ) : metricsQuery.isError ? (
          <ErrorState
            title="Unable to load overview metrics"
            message={metricsQuery.error.message}
            onRetry={() => {
              void metricsQuery.refetch();
            }}
          />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle as="h3" className="flex items-center gap-2 text-sm font-medium">
                    <Compass className="h-4 w-4 text-primary" aria-hidden="true" />
                    Published Domains
                  </CardTitle>
                  <CardDescription>Top-level knowledge taxonomy pillars</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    {metricsQuery.data?.publishedDomains ?? 0}
                  </p>
                  <Button variant="link" className="mt-1 h-auto px-0 text-xs" asChild>
                    <Link to={ROUTES.EXPLORE}>Browse all domains &rarr;</Link>
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle as="h3" className="flex items-center gap-2 text-sm font-medium">
                    <GitBranch className="h-4 w-4 text-primary" aria-hidden="true" />
                    Published Concepts
                  </CardTitle>
                  <CardDescription>Canonical recursive knowledge entries</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    {metricsQuery.data?.publishedConcepts ?? 0}
                  </p>
                  <Button variant="link" className="mt-1 h-auto px-0 text-xs" asChild>
                    <Link to={ROUTES.SEARCH}>Search concepts &rarr;</Link>
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle as="h3" className="flex items-center gap-2 text-sm font-medium">
                    <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                    Verified Resources
                  </CardTitle>
                  <CardDescription>Reviewed external docs, papers, and labs</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    {metricsQuery.data?.verifiedResources ?? 0}
                  </p>
                  <Button variant="link" className="mt-1 h-auto px-0 text-xs" asChild>
                    <Link to={ROUTES.RESOURCES}>Browse verified library &rarr;</Link>
                  </Button>
                </CardContent>
              </Card>
            </div>

            {metricsQuery.data && metricsQuery.data.featuredDomains.length > 0 ? (
              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Featured Knowledge Domains
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {metricsQuery.data.featuredDomains.map((dom) => (
                    <Link
                      key={dom.id}
                      to={ROUTES.DOMAIN_DETAIL(dom.slug)}
                      className="group rounded-lg border border-border bg-card p-3.5 transition-colors hover:border-primary/40 hover:bg-accent/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-foreground group-hover:text-primary">
                          {dom.name}
                        </span>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-primary"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {dom.description}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>

      <section aria-labelledby="routes-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="routes-heading" className="text-lg font-semibold tracking-tight text-foreground">
            Platform Workspaces &amp; Routes
          </h2>
          <span className="text-xs text-muted-foreground">{routeCards.length} active sections</span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {routeCards.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.id} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle as="h3" className="flex items-center gap-2 text-base">
                      <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                      {item.label}
                    </CardTitle>
                    <Badge variant="outline">{item.plannedPhase}</Badge>
                  </div>
                  <CardDescription className="pt-1">{item.description}</CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-between pt-0">
                  <code className="font-mono text-xs text-muted-foreground">{item.path}</code>
                  <Button variant="ghost" size="sm" asChild>
                    <Link to={item.path}>
                      Open
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="module-map-heading" className="space-y-4">
        <h2
          id="module-map-heading"
          className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground"
        >
          <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
          Platform Feature Module Boundaries
        </h2>
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {PLATFORM_MODULES.map((mod) => (
              <div
                key={mod.name}
                className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs text-primary">
                    src/modules/{mod.name}
                  </code>
                  <span className="text-sm text-foreground">{mod.summary}</span>
                </div>
                <Badge variant="secondary" className="w-fit">
                  Phase {mod.phase}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

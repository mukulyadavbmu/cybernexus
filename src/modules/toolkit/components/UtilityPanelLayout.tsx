import { ArrowLeft, Info, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { RelatedKnowledgePanel } from "@/modules/toolkit/components/RelatedKnowledgePanel";
import { ExecutionTypeBadge } from "@/modules/toolkit/components/ToolkitBadges";
import { BUILTIN_UTILITY_CATEGORY_LABELS } from "@/modules/toolkit/schemas/toolkit.schemas";
import type { BuiltInUtilityMeta } from "@/modules/toolkit/types/toolkit.types";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { ROUTES } from "@/shared/constants/navigation";

interface UtilityPanelLayoutProps {
  meta: BuiltInUtilityMeta;
  children: ReactNode;
}

export function UtilityPanelLayout({ meta, children }: UtilityPanelLayoutProps): React.JSX.Element {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link to={ROUTES.TOOLS}>
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Back to Practical Toolkit
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{BUILTIN_UTILITY_CATEGORY_LABELS[meta.category]}</Badge>
          <ExecutionTypeBadge executionType={meta.executionType} />
        </div>
      </div>

      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{meta.title}</h1>
        <p className="text-sm text-muted-foreground">{meta.shortDescription}</p>
      </div>

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold">Execution Boundary & Privacy Guarantee</p>
          <p>{meta.securityNotice}</p>
        </div>
      </div>

      {children}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Info className="h-4 w-4 text-primary" aria-hidden="true" />
              Technical Context & Examples
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <p className="leading-relaxed text-muted-foreground">{meta.conceptExplanation}</p>
            {meta.examples.length > 0 ? (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="font-semibold">Usage Examples</p>
                {meta.examples.map((ex) => (
                  <div key={ex.label} className="rounded border border-border bg-muted/30 p-2.5">
                    <p className="font-medium">{ex.label}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-foreground">
                      Input: {ex.inputSummary}
                    </p>
                    <p className="mt-0.5 text-muted-foreground">{ex.expectedInsight}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Limitations & Responsible Usage</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-2 pl-4 text-xs text-muted-foreground">
              {meta.limitations.map((lim) => (
                <li key={lim}>{lim}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <RelatedKnowledgePanel
        slug={meta.slug}
        relatedConcepts={meta.relatedConcepts}
        searchKeywords={meta.searchKeywords}
      />
    </div>
  );
}

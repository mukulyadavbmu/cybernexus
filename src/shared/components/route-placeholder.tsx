import type { LucideIcon } from "lucide-react";
import { ArrowLeft, Info } from "lucide-react";
import { Link } from "react-router";
import { EmptyState } from "@/shared/components/empty-state";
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
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

export interface RoutePlaceholderProps {
  title: string;
  description: string;
  moduleName: string;
  plannedPhase: string;
  icon: LucideIcon;
  plannedCapabilities: readonly string[];
  boundaryNote: string;
}

/**
 * Shared placeholder view for routes deferred beyond Phase 4.1.
 * Explicitly communicates foundation status without simulating unimplemented functionality.
 */
export function RoutePlaceholder({
  title,
  description,
  moduleName,
  plannedPhase,
  icon: Icon,
  plannedCapabilities,
  boundaryNote,
}: RoutePlaceholderProps): React.JSX.Element {
  useDocumentTitle(title);

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        badge={`${plannedPhase} · Placeholder`}
        actions={
          <Button variant="outline" size="sm" asChild>
            <Link to={ROUTES.HOME}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Overview
            </Link>
          </Button>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                Planned Module Scope
              </CardTitle>
              <Badge variant="secondary">src/modules/{moduleName}</Badge>
            </div>
            <CardDescription>
              Capabilities scheduled for implementation in {plannedPhase}. Not active in Phase 4.1.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm text-muted-foreground">
              {plannedCapabilities.map((capability) => (
                <li key={capability} className="flex items-start gap-2.5">
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70"
                    aria-hidden="true"
                  />
                  <span>{capability}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Info className="h-4 w-4 text-primary" aria-hidden="true" />
              Module Boundary
            </CardTitle>
            <CardDescription>Architectural separation rule</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm leading-relaxed text-muted-foreground">{boundaryNote}</p>
            <div className="rounded-md border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">
              Phase 4.1 provides routing and layout scaffolding only. Database connections, auth,
              and workflows remain intentionally unimplemented.
            </div>
          </CardContent>
        </Card>
      </div>

      <EmptyState
        icon={Icon}
        title={`${title} is scheduled for ${plannedPhase}`}
        description="This route placeholder verifies application routing and navigation while keeping future-phase capabilities strictly out of Phase 4.1."
      />
    </div>
  );
}

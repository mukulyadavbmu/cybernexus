import { ArrowRight, GitBranch } from "lucide-react";
import { Link } from "react-router";
import { RELATIONSHIP_LABELS } from "@/modules/knowledge/schemas/knowledge.schemas";
import type { ConceptRelationshipEntry } from "@/modules/knowledge/types/knowledge.types";
import { Badge } from "@/shared/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { ROUTES } from "@/shared/constants/navigation";

export interface ConceptRelationshipsPanelProps {
  relationships: readonly ConceptRelationshipEntry[];
}

/**
 * Displays outgoing prerequisites/dependencies and incoming related concepts cleanly.
 */
export function ConceptRelationshipsPanel({
  relationships,
}: ConceptRelationshipsPanelProps): React.JSX.Element {
  if (relationships.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <GitBranch className="h-4 w-4 text-primary" aria-hidden="true" />
            Relationships & Prerequisites
          </CardTitle>
          <CardDescription>No published relationships linked to this concept yet.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <GitBranch className="h-4 w-4 text-primary" aria-hidden="true" />
          Relationships & Prerequisites
        </CardTitle>
        <CardDescription>
          Explicit typed links connecting prerequisites and cross-discipline concepts.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {relationships.map((entry) => {
          const typeLabel =
            (RELATIONSHIP_LABELS as Record<string, string | undefined>)[
              entry.relationship.relationship_type
            ] ?? entry.relationship.relationship_type;
          const directionLabel =
            entry.direction === "outgoing" ? typeLabel : `Incoming: ${typeLabel}`;

          return (
            <div
              key={entry.relationship.id}
              className="flex flex-col gap-1 rounded-md border border-border bg-background/50 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[11px]">
                    {directionLabel}
                  </Badge>
                  <Link
                    to={ROUTES.CONCEPT_DETAIL(entry.relatedConcept.slug)}
                    className="inline-flex items-center gap-1 text-sm font-medium text-foreground hover:text-primary"
                  >
                    <span>{entry.relatedConcept.name}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
                {entry.relationship.description ? (
                  <p className="text-xs text-muted-foreground">{entry.relationship.description}</p>
                ) : null}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

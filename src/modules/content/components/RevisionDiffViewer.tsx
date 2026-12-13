import type { ConceptRevisionRow } from "@/lib/supabase";
import { computeRevisionDiff } from "@/modules/content/services/contentService";
import { Badge } from "@/shared/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

interface RevisionDiffViewerProps {
  baseRevision: ConceptRevisionRow;
  targetRevision: ConceptRevisionRow;
}

/**
 * Displays structured metadata and line-by-line Markdown body diffs between two concept revisions.
 */
export function RevisionDiffViewer({
  baseRevision,
  targetRevision,
}: RevisionDiffViewerProps): React.JSX.Element {
  const diff = computeRevisionDiff(baseRevision, targetRevision);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">
              Revision Comparison: v{baseRevision.revision_number} vs v
              {targetRevision.revision_number}
            </CardTitle>
            <CardDescription>
              Comparing immutable revision v{baseRevision.revision_number} ({baseRevision.status})
              to v{targetRevision.revision_number} ({targetRevision.status}).
            </CardDescription>
          </div>
          <Badge variant={diff.hasChanges ? "default" : "secondary"}>
            {diff.hasChanges ? "Changes detected" : "Identical content"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Field Changes
          </h4>
          <div className="divide-y rounded-md border border-slate-200 dark:border-slate-800">
            {diff.fieldDiffs.map((field) => (
              <div key={field.field} className="grid gap-2 p-3 text-xs sm:grid-cols-3">
                <div className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                  <span>{field.label}</span>
                  {field.changed ? (
                    <Badge variant="outline" className="text-[10px]">
                      Modified
                    </Badge>
                  ) : null}
                </div>
                <div className="rounded bg-rose-50/70 p-2 font-mono text-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                  {field.before.length > 0 ? field.before : <span className="italic">(empty)</span>}
                </div>
                <div className="rounded bg-emerald-50/70 p-2 font-mono text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                  {field.after.length > 0 ? field.after : <span className="italic">(empty)</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Body Markdown Diff
          </h4>
          <pre className="max-h-96 overflow-auto rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 dark:border-slate-800">
            {diff.bodyLineDiffs.map((segment, index) => {
              const prefix =
                segment.type === "added" ? "+ " : segment.type === "removed" ? "- " : "  ";
              const rowClass =
                segment.type === "added"
                  ? "block bg-emerald-950/70 text-emerald-200"
                  : segment.type === "removed"
                    ? "block bg-rose-950/70 text-rose-200"
                    : "block text-slate-300";
              return (
                <span key={`${String(index)}-${segment.type}`} className={rowClass}>
                  {prefix}
                  {segment.line}
                </span>
              );
            })}
          </pre>
        </div>
      </CardContent>
    </Card>
  );
}

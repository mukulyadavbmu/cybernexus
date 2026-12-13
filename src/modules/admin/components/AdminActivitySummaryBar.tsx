import { useAdminActivitySummaryQuery } from "@/modules/ingestion/hooks/useIngestionQueries";
import { Badge } from "@/shared/components/ui/badge";

interface AdminActivitySummaryBarProps {
  onSelectIngestionTab: () => void;
  onSelectGovernanceTab: () => void;
  onSelectResourcesTab: () => void;
}

/**
 * Compact live status bar displaying published knowledge counts, pending verification queues,
 * and staged ingestion backlog from get_admin_activity_summary().
 */
export function AdminActivitySummaryBar({
  onSelectIngestionTab,
  onSelectGovernanceTab,
  onSelectResourcesTab,
}: AdminActivitySummaryBarProps): React.JSX.Element | null {
  const summaryQuery = useAdminActivitySummaryQuery();

  if (!summaryQuery.data) {
    return null;
  }

  const stats = summaryQuery.data;

  return (
    <section
      aria-label="Administrative status overview"
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <div className="rounded-lg border border-border bg-card p-3">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Knowledge Core
        </p>
        <p className="mt-1 text-sm font-semibold">
          {stats.domains_published} domains · {stats.concepts_published} published concepts
        </p>
        <p className="text-xs text-muted-foreground">{stats.concepts_draft} draft concepts</p>
      </div>

      <button
        type="button"
        onClick={onSelectGovernanceTab}
        className="rounded-lg border border-border bg-card p-3 text-left transition-colors hover:bg-accent/40"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Revision Queue
          </p>
          {stats.revisions_pending > 0 ? (
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300"
            >
              {stats.revisions_pending} pending
            </Badge>
          ) : null}
        </div>
        <p className="mt-1 text-sm font-semibold">{stats.revisions_pending} revisions in review</p>
        <p className="text-xs text-muted-foreground">Click to open Governance & Revisions</p>
      </button>

      <button
        type="button"
        onClick={onSelectResourcesTab}
        className="rounded-lg border border-border bg-card p-3 text-left transition-colors hover:bg-accent/40"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Resource Verification
          </p>
          {stats.resources_unverified > 0 ? (
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300"
            >
              {stats.resources_unverified} unverified
            </Badge>
          ) : null}
        </div>
        <p className="mt-1 text-sm font-semibold">{stats.resources_verified} verified resources</p>
        <p className="text-xs text-muted-foreground">{stats.resources_unverified} awaiting check</p>
      </button>

      <button
        type="button"
        onClick={onSelectIngestionTab}
        className="rounded-lg border border-border bg-card p-3 text-left transition-colors hover:bg-accent/40"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Staged Ingestion
          </p>
          {stats.ingestion_items_awaiting_review > 0 || stats.ingestion_items_approved > 0 ? (
            <Badge
              variant="outline"
              className="border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300"
            >
              {stats.ingestion_items_awaiting_review + stats.ingestion_items_approved} active
            </Badge>
          ) : null}
        </div>
        <p className="mt-1 text-sm font-semibold">
          {stats.ingestion_items_awaiting_review} review · {stats.ingestion_items_approved} approved
        </p>
        <p className="text-xs text-muted-foreground">
          {stats.ingestion_items_rejected} rejected · {stats.ingestion_items_failed} failed
        </p>
      </button>
    </section>
  );
}

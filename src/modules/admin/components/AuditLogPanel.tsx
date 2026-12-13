import { ShieldAlert } from "lucide-react";
import { useAuditLogQuery } from "@/modules/admin/hooks/useAuditLogQuery";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { Badge } from "@/shared/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

/**
 * Displays read-only audit trail entries captured by Supabase triggers and RPCs.
 */
export function AuditLogPanel(): React.JSX.Element {
  const auditQuery = useAuditLogQuery(50);

  if (auditQuery.isLoading) {
    return <LoadingState label="Loading audit trail..." />;
  }

  if (auditQuery.isError) {
    return (
      <ErrorState
        message={
          auditQuery.error instanceof Error
            ? auditQuery.error.message
            : "Failed to load audit events."
        }
        onRetry={() => void auditQuery.refetch()}
      />
    );
  }

  const events = auditQuery.data ?? [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="h-4 w-4 text-primary" aria-hidden="true" />
          Audit Log ({events.length})
        </CardTitle>
        <CardDescription>
          Immutable database audit events for domain changes, concept hierarchy edits, revision
          transitions, publications, and rollbacks.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            title="No audit events recorded"
            description="Administrative actions on domains, concepts, and revisions will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-medium">Timestamp</th>
                  <th className="py-2 pr-3 font-medium">Action</th>
                  <th className="py-2 pr-3 font-medium">Entity Type</th>
                  <th className="py-2 pr-3 font-medium">Entity ID</th>
                  <th className="py-2 font-medium">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((evt) => (
                  <tr key={evt.id}>
                    <td className="whitespace-nowrap py-2 pr-3 font-mono text-muted-foreground">
                      {new Date(evt.created_at).toLocaleString()}
                    </td>
                    <td className="py-2 pr-3">
                      <Badge variant="outline">{evt.action}</Badge>
                    </td>
                    <td className="py-2 pr-3 font-medium">{evt.entity_type}</td>
                    <td className="py-2 pr-3 font-mono text-muted-foreground">
                      {evt.entity_id ?? "—"}
                    </td>
                    <td className="max-w-xs truncate py-2 font-mono text-muted-foreground">
                      {JSON.stringify(evt.metadata)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

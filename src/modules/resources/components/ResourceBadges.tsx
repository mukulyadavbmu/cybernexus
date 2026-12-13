import type { ResourceStatus } from "@/lib/supabase";
import {
  RESOURCE_ACCESS_LABELS,
  RESOURCE_STATUS_LABELS,
  type ResourceAssociationType,
  RESOURCE_ASSOCIATION_LABELS,
} from "@/modules/resources/schemas/resource.schemas";
import { Badge } from "@/shared/components/ui/badge";

/**
 * Displays a distinct accessible status badge for resource verification and lifecycle states.
 */
export function ResourceStatusBadge({ status }: { status: string }): React.JSX.Element {
  const key = status as ResourceStatus;
  const label = (RESOURCE_STATUS_LABELS as Record<string, string | undefined>)[key] ?? status;

  const variant = key === "verified" ? "default" : key === "broken" ? "outline" : "secondary";

  const colorClasses =
    key === "verified"
      ? "bg-emerald-600/15 text-emerald-700 border-emerald-600/30 dark:text-emerald-300"
      : key === "needs_review"
        ? "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300"
        : key === "broken"
          ? "bg-rose-600/15 text-rose-700 border-rose-600/30 dark:text-rose-300"
          : key === "archived"
            ? "bg-slate-500/15 text-slate-600 border-slate-500/30 dark:text-slate-400"
            : "bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-300";

  return (
    <Badge variant={variant} className={colorClasses}>
      {label}
    </Badge>
  );
}

/**
 * Displays formatted access type badge (`Free`, `Paid`, `Freemium`, `Subscription`, `Unknown`).
 */
export function ResourceAccessBadge({ accessType }: { accessType: string }): React.JSX.Element {
  const label =
    (RESOURCE_ACCESS_LABELS as Record<string, string | undefined>)[accessType] ?? accessType;
  return <Badge variant="outline">{label}</Badge>;
}

/**
 * Displays human-readable label for a concept-resource association role.
 */
export function ResourceAssociationBadge({
  associationType,
}: {
  associationType: string;
}): React.JSX.Element {
  const label =
    (RESOURCE_ASSOCIATION_LABELS as Record<string, string | undefined>)[
      associationType as ResourceAssociationType
    ] ?? associationType;
  return <Badge variant="secondary">{label}</Badge>;
}

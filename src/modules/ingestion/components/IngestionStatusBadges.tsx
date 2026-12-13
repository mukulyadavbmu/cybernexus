import {
  INGESTION_JOB_STATUS_LABELS,
  INGESTION_SOURCE_LABELS,
  INGESTION_STATUS_LABELS,
} from "@/modules/ingestion/schemas/ingestion.schemas";
import type {
  IngestionItemWorkflowStatus,
  IngestionJobStatus,
  IngestionSourceType,
} from "@/modules/ingestion/types/ingestion.types";
import { Badge } from "@/shared/components/ui/badge";

const SUCCESS_BADGE_CLASS =
  "bg-emerald-600/15 text-emerald-700 border-emerald-600/30 dark:text-emerald-300";
const WARNING_BADGE_CLASS =
  "bg-amber-500/15 text-amber-800 border-amber-500/30 dark:text-amber-300";

export function IngestionSourceBadge({ sourceType }: { sourceType: string }): React.JSX.Element {
  const label =
    sourceType in INGESTION_SOURCE_LABELS
      ? INGESTION_SOURCE_LABELS[sourceType as IngestionSourceType]
      : sourceType;

  return (
    <Badge
      variant="secondary"
      className={sourceType === "ai_generated" ? WARNING_BADGE_CLASS : undefined}
    >
      {label}
    </Badge>
  );
}

export function IngestionItemStatusBadge({ status }: { status: string }): React.JSX.Element {
  const label =
    status in INGESTION_STATUS_LABELS
      ? INGESTION_STATUS_LABELS[status as IngestionItemWorkflowStatus]
      : status;

  let variant: "default" | "secondary" | "destructive" | "outline" = "outline";
  let colorClass: string | undefined;

  switch (status) {
    case "published":
      variant = "outline";
      colorClass = SUCCESS_BADGE_CLASS;
      break;
    case "approved":
      variant = "default";
      break;
    case "awaiting_review":
    case "validating":
      variant = "outline";
      colorClass = WARNING_BADGE_CLASS;
      break;
    case "rejected":
    case "failed":
      variant = "destructive";
      break;
    default:
      variant = "secondary";
  }

  return (
    <Badge variant={variant} className={colorClass}>
      {label}
    </Badge>
  );
}

export function IngestionJobStatusBadge({ status }: { status: string }): React.JSX.Element {
  const label =
    status in INGESTION_JOB_STATUS_LABELS
      ? INGESTION_JOB_STATUS_LABELS[status as IngestionJobStatus]
      : status;

  let variant: "default" | "secondary" | "destructive" | "outline" = "outline";
  let colorClass: string | undefined;

  switch (status) {
    case "completed":
      variant = "outline";
      colorClass = SUCCESS_BADGE_CLASS;
      break;
    case "partial_success":
    case "partially_approved":
    case "awaiting_review":
      variant = "outline";
      colorClass = WARNING_BADGE_CLASS;
      break;
    case "failed":
    case "rejected":
      variant = "destructive";
      break;
    default:
      variant = "secondary";
  }

  return (
    <Badge variant={variant} className={colorClass}>
      {label}
    </Badge>
  );
}

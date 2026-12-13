import { Globe, Monitor, ShieldCheck } from "lucide-react";
import { EXECUTION_TYPE_LABELS } from "@/modules/toolkit/schemas/toolkit.schemas";
import type { ToolkitExecutionType } from "@/modules/toolkit/types/toolkit.types";
import { Badge } from "@/shared/components/ui/badge";

export function ExecutionTypeBadge({
  executionType,
}: {
  executionType: ToolkitExecutionType;
}): React.JSX.Element {
  const label = EXECUTION_TYPE_LABELS[executionType];

  if (executionType === "browser_utility") {
    return (
      <Badge
        variant="outline"
        className="gap-1 border-emerald-600/30 bg-emerald-600/15 text-emerald-700 dark:text-emerald-300"
      >
        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
        {label}
      </Badge>
    );
  }

  if (executionType === "browser_with_explicit_network") {
    return (
      <Badge
        variant="outline"
        className="gap-1 border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300"
      >
        <Globe className="h-3 w-3" aria-hidden="true" />
        {label}
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="gap-1 border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300"
    >
      <Monitor className="h-3 w-3" aria-hidden="true" />
      {label}
    </Badge>
  );
}

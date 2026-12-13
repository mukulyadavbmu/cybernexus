import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LoadingStateProps {
  label?: string;
  className?: string;
}

/**
 * Accessible loading state indicator for route transitions and async queries.
 */
export function LoadingState({
  label = "Loading workspace...",
  className,
}: LoadingStateProps): React.JSX.Element {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex min-h-[12rem] flex-col items-center justify-center gap-3 rounded-lg border border-border bg-card/40 p-8 text-center",
        className
      )}
    >
      <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

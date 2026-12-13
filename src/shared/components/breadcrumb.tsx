import { ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";
import type { BreadcrumbSegment } from "@/shared/types/navigation";

export interface BreadcrumbProps {
  items: readonly BreadcrumbSegment[];
  className?: string;
}

/**
 * Semantic breadcrumb navigation indicating the user's current route context.
 */
export function Breadcrumb({ items, className }: BreadcrumbProps): React.JSX.Element {
  if (items.length === 0) {
    return <></>;
  }

  return (
    <nav aria-label="Breadcrumb" className={cn("text-xs text-muted-foreground", className)}>
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((segment, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${segment.label}-${String(index)}`} className="flex items-center gap-1.5">
              {index > 0 ? (
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60" aria-hidden="true" />
              ) : null}
              {segment.href && !isLast ? (
                <Link to={segment.href} className="transition-colors hover:text-foreground">
                  {segment.label}
                </Link>
              ) : (
                <span
                  className={cn(isLast ? "font-medium text-foreground" : undefined)}
                  aria-current={isLast ? "page" : undefined}
                >
                  {segment.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

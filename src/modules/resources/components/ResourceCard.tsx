import { ArrowRight, Clock, ExternalLink } from "lucide-react";
import { Link } from "react-router";
import type { ResourceRow } from "@/lib/supabase";
import {
  ResourceAccessBadge,
  ResourceStatusBadge,
} from "@/modules/resources/components/ResourceBadges";
import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";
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
import { formatEstimatedMinutes } from "@/shared/utilities/slug";

interface ResourceCardProps {
  resource: ResourceRow;
  categoryLabel?: string | null;
  showVerificationStatus?: boolean;
}

/**
 * Reusable card for displaying a learning resource summary, metadata badges, and detail/external links.
 */
export function ResourceCard({
  resource,
  categoryLabel,
  showVerificationStatus = true,
}: ResourceCardProps): React.JSX.Element {
  const isSafeLink = validateExternalResourceUrl(resource.url).valid;

  return (
    <Card className="flex flex-col justify-between">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{categoryLabel ?? resource.resource_type_key}</Badge>
            {showVerificationStatus ? <ResourceStatusBadge status={resource.status} /> : null}
          </div>
          <ResourceAccessBadge accessType={resource.access_type} />
        </div>
        <CardTitle className="pt-2 text-base">
          <Link
            to={ROUTES.RESOURCE_DETAIL(resource.slug)}
            className="hover:text-primary hover:underline"
          >
            {resource.title}
          </Link>
        </CardTitle>
        <CardDescription>
          {[resource.publisher, resource.author].filter(Boolean).join(" · ") ||
            "Canonical Learning Resource"}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <p className="line-clamp-3 text-sm text-muted-foreground">
          {resource.description || "Verified external learning reference."}
        </p>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {resource.difficulty ? (
            <Badge variant="secondary" className="capitalize">
              {resource.difficulty}
            </Badge>
          ) : null}
          {resource.estimated_minutes !== null ? (
            <span className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {formatEstimatedMinutes(resource.estimated_minutes)}
            </span>
          ) : null}
          {resource.last_verified_at ? (
            <span>Verified {new Date(resource.last_verified_at).toLocaleDateString()}</span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to={ROUTES.RESOURCE_DETAIL(resource.slug)}>
              Details
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
          {isSafeLink ? (
            <Button variant="outline" size="sm" asChild>
              <a href={resource.url} target="_blank" rel="noopener noreferrer">
                Open Source
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

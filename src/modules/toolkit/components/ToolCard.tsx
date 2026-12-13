import { ArrowRight, ExternalLink } from "lucide-react";
import { Link } from "react-router";
import { ExecutionTypeBadge } from "@/modules/toolkit/components/ToolkitBadges";
import type { ToolkitExecutionType } from "@/modules/toolkit/types/toolkit.types";
import { Badge } from "@/shared/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

interface ToolCardProps {
  title: string;
  description: string;
  categoryLabel: string;
  executionType: ToolkitExecutionType;
  to: string;
  tags: readonly string[];
  officialUrl?: string;
}

export function ToolCard({
  title,
  description,
  categoryLabel,
  executionType,
  to,
  tags,
  officialUrl,
}: ToolCardProps): React.JSX.Element {
  return (
    <Card className="flex flex-col justify-between transition-colors hover:border-primary/40">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="secondary">{categoryLabel}</Badge>
          <ExecutionTypeBadge executionType={executionType} />
        </div>
        <CardTitle className="mt-2 text-base">
          <Link to={to} className="hover:text-primary hover:underline">
            {title}
          </Link>
        </CardTitle>
        <CardDescription className="line-clamp-3 text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 pt-2">
        <div className="flex flex-wrap gap-1.5">
          {tags.slice(0, 3).map((tag) => (
            <Badge key={tag} variant="outline" className="text-[10px]">
              {tag}
            </Badge>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
          <Link
            to={to}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            {executionType === "external_tool" ? "View Reference Guide" : "Open Utility"}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          {officialUrl ? (
            <a
              href={officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              Official Site
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

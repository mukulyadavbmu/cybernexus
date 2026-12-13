import { RefreshCw, SearchCheck } from "lucide-react";
import { useState } from "react";
import { useRebuildSearchIndexMutation } from "@/modules/search/hooks/useSearchQueries";
import { getSearchProvider } from "@/modules/search/services/searchService";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

/**
 * Administrator maintenance panel for inspecting active SearchProvider metadata
 * and forcing a full transactional rebuild of `public.search_documents`.
 */
export function SearchIndexAdminPanel(): React.JSX.Element {
  const provider = getSearchProvider();
  const rebuildMutation = useRebuildSearchIndexMutation();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRebuild = async () => {
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const count = await rebuildMutation.mutateAsync();
      setStatusMessage(
        `Search index rebuilt cleanly across ${String(count)} published/verified entries.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to rebuild global search projection."
      );
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <SearchCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Unified Search Index Maintenance</span>
            </CardTitle>
            <CardDescription>
              Canonical changes synchronize automatically via PostgreSQL triggers. Run a full
              rebuild after manual migrations or ranking configuration updates.
            </CardDescription>
          </div>
          <Badge variant="outline">{provider.label}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            disabled={rebuildMutation.isPending || !provider.rebuildIndex}
            onClick={() => {
              void handleRebuild();
            }}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${rebuildMutation.isPending ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {rebuildMutation.isPending ? "Rebuilding Search Index..." : "Rebuild Search Projection"}
          </Button>
          <span className="text-xs text-muted-foreground">
            Provider ID: <code className="rounded bg-muted px-1 py-0.5">{provider.id}</code>
          </span>
        </div>

        {statusMessage ? (
          <p role="status" className="text-sm text-foreground">
            {statusMessage}
          </p>
        ) : null}

        {errorMessage ? (
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

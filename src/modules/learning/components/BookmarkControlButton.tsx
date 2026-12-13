import { Bookmark, BookmarkCheck } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import {
  useBookmarkMutations,
  useUserBookmarksQuery,
} from "@/modules/learning/hooks/useLearningQueries";
import type { BookmarkEntityType } from "@/modules/learning/types/learning.types";
import { Button } from "@/shared/components/ui/button";
import { ROUTES } from "@/shared/constants/navigation";

export interface BookmarkControlButtonProps {
  entityType: BookmarkEntityType;
  entityId: string;
}

/**
 * Reusable bookmark toggle integrated into domain, concept, and resource detail views.
 * Prompts anonymous visitors cleanly to sign in rather than issuing unauthenticated mutations.
 */
export function BookmarkControlButton({
  entityType,
  entityId,
}: BookmarkControlButtonProps): React.JSX.Element {
  const configured = isSupabaseConfigured();
  const { status } = useAuth();
  const location = useLocation();
  const bookmarksQuery = useUserBookmarksQuery(entityType);
  const { addBookmark, removeByEntity } = useBookmarkMutations();
  const [actionError, setActionError] = useState<string | null>(null);

  if (!configured) {
    return <></>;
  }

  if (status !== "authenticated") {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link to={`${ROUTES.LOGIN}?redirect=${encodeURIComponent(location.pathname)}`}>
          <Bookmark className="h-4 w-4" aria-hidden="true" />
          Sign in to Bookmark
        </Link>
      </Button>
    );
  }

  const existing = (bookmarksQuery.data ?? []).find(
    (b) => b.entityType === entityType && b.entityId === entityId
  );
  const isBookmarked = Boolean(existing);
  const isBusy = addBookmark.isPending || removeByEntity.isPending;

  const handleToggle = async () => {
    setActionError(null);
    try {
      if (isBookmarked) {
        await removeByEntity.mutateAsync({ entityType, entityId });
      } else {
        await addBookmark.mutateAsync({
          entityType,
          entityId,
          categoryLabel: "",
        });
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update bookmark.");
    }
  };

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        variant={isBookmarked ? "secondary" : "outline"}
        size="sm"
        disabled={isBusy}
        aria-pressed={isBookmarked}
        onClick={() => {
          void handleToggle();
        }}
      >
        {isBookmarked ? (
          <BookmarkCheck className="h-4 w-4 text-primary" aria-hidden="true" />
        ) : (
          <Bookmark className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{isBookmarked ? "Bookmarked" : "Bookmark"}</span>
      </Button>
      {actionError ? (
        <span role="alert" className="text-[11px] text-destructive">
          {actionError}
        </span>
      ) : null}
    </div>
  );
}

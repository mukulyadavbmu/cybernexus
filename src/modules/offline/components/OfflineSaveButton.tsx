import { Check, Download, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { OfflineStorageError } from "@/modules/offline/db/offlineDb";
import { useOffline } from "@/modules/offline/hooks/useOffline";
import { removeSavedOfflineItem } from "@/modules/offline/services/offlineContentService";
import type { OfflineEntityType } from "@/modules/offline/types/offline.types";
import { Button } from "@/shared/components/ui/button";

interface OfflineSaveButtonProps {
  entityType: OfflineEntityType;
  slug: string;
  onSave: () => Promise<unknown>;
  disabled?: boolean;
}

/**
 * Explicit user-triggered Save/Remove offline toggle for published Concepts, Domains,
 * and verified Resources. Surfaces clear feedback on quota or IndexedDB failures.
 */
export function OfflineSaveButton({
  entityType,
  slug,
  onSave,
  disabled = false,
}: OfflineSaveButtonProps): React.JSX.Element {
  const { isItemSaved, refreshMetadataIndex } = useOffline();
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const saved = isItemSaved(entityType, slug);

  async function handleToggle(): Promise<void> {
    if (busy || disabled) return;
    setBusy(true);
    setErrorMessage(null);

    try {
      if (saved) {
        await removeSavedOfflineItem(entityType, slug);
      } else {
        await onSave();
      }
      await refreshMetadataIndex();
    } catch (error) {
      if (error instanceof OfflineStorageError) {
        setErrorMessage(error.message);
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Failed to update local offline storage.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        type="button"
        variant={saved ? "secondary" : "outline"}
        size="sm"
        disabled={busy || disabled}
        aria-pressed={saved}
        onClick={() => {
          void handleToggle();
        }}
      >
        {busy ? (
          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />
        ) : saved ? (
          <>
            <Check className="mr-1.5 h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Saved Offline</span>
            <Trash2 className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          </>
        ) : (
          <>
            <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />
            <span>Save Offline</span>
          </>
        )}
      </Button>
      {errorMessage ? (
        <p role="alert" className="max-w-xs text-[11px] text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

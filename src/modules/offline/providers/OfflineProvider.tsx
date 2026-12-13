import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { OfflineContext, type OfflineContextValue } from "@/modules/offline/context/OfflineContext";
import { buildOfflineKey } from "@/modules/offline/schemas/offline.schemas";
import {
  getOfflineStorageSummary,
  listSavedOfflineMetadata,
} from "@/modules/offline/services/offlineContentService";
import {
  activateWaitingServiceWorker,
  registerCyberNexusServiceWorker,
  type BeforeInstallPromptEvent,
} from "@/modules/offline/services/pwaManager";
import type {
  OfflineContentMetadataRecord,
  OfflineStorageEstimate,
  PwaLifecycleStatus,
} from "@/modules/offline/types/offline.types";

const EMPTY_STORAGE: OfflineStorageEstimate = {
  itemCount: 0,
  estimatedCachedBytes: 0,
  browserUsageBytes: null,
  browserQuotaBytes: null,
};

export function OfflineProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [swStatus, setSwStatus] = useState<PwaLifecycleStatus>(() =>
    typeof navigator !== "undefined" && "serviceWorker" in navigator ? "registering" : "unsupported"
  );
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [savedItems, setSavedItems] = useState<OfflineContentMetadataRecord[]>([]);
  const [storageEstimate, setStorageEstimate] = useState<OfflineStorageEstimate>(EMPTY_STORAGE);
  const reloadPendingRef = useRef(false);

  const refreshMetadataIndex = useCallback(async (): Promise<void> => {
    try {
      const [items, est] = await Promise.all([
        listSavedOfflineMetadata(),
        getOfflineStorageSummary(),
      ]);
      setSavedItems(items);
      setStorageEstimate(est);
    } catch {
      // Gracefully keep empty list when IndexedDB is unavailable in restricted contexts
    }
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([listSavedOfflineMetadata(), getOfflineStorageSummary()])
      .then(([items, est]) => {
        if (!active) return;
        setSavedItems(items);
        setStorageEstimate(est);
      })
      .catch(() => {
        // Gracefully keep empty list when IndexedDB is unavailable in restricted contexts
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
    };
  }, []);

  useEffect(() => {
    if (import.meta.env.MODE === "test") {
      return;
    }

    void registerCyberNexusServiceWorker({
      onStatusChange: (status, worker) => {
        setSwStatus(status);
        setWaitingWorker(worker);
      },
      onControllerChange: () => {
        if (reloadPendingRef.current) {
          reloadPendingRef.current = false;
          window.location.reload();
        }
      },
    });
  }, []);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    if (!installEvent) return false;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === "accepted") {
      setInstallEvent(null);
      return true;
    }
    return false;
  }, [installEvent]);

  const applyAppUpdate = useCallback(() => {
    reloadPendingRef.current = true;
    activateWaitingServiceWorker(waitingWorker);
  }, [waitingWorker]);

  const savedKeys = useMemo(() => new Set(savedItems.map((i) => i.key)), [savedItems]);

  const isItemSaved = useCallback(
    (entityType: "concept" | "domain" | "resource", slug: string) =>
      savedKeys.has(buildOfflineKey(entityType, slug)),
    [savedKeys]
  );

  const value = useMemo<OfflineContextValue>(
    () => ({
      isOnline,
      swStatus,
      canInstallApp: installEvent !== null,
      installSupportedHint: installEvent
        ? "Browser supports direct PWA installation."
        : "Install prompt is shown by supporting Chromium/Edge browsers; other browsers can bookmark or use Add to Home Screen while continuing seamlessly as a standard web app.",
      updateAvailable: swStatus === "update_available" && waitingWorker !== null,
      savedItems,
      storageEstimate,
      promptInstall,
      applyAppUpdate,
      refreshMetadataIndex,
      isItemSaved,
    }),
    [
      isOnline,
      swStatus,
      installEvent,
      waitingWorker,
      savedItems,
      storageEstimate,
      promptInstall,
      applyAppUpdate,
      refreshMetadataIndex,
      isItemSaved,
    ]
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}

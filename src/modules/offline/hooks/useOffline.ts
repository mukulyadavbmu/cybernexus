import { useContext } from "react";
import { OfflineContext, type OfflineContextValue } from "@/modules/offline/context/OfflineContext";

const FALLBACK_OFFLINE_VALUE: OfflineContextValue = {
  isOnline: true,
  swStatus: "unsupported",
  canInstallApp: false,
  installSupportedHint:
    "PWA install prompt appears when running inside a full browser context with OfflineProvider mounted.",
  updateAvailable: false,
  savedItems: [],
  storageEstimate: {
    itemCount: 0,
    estimatedCachedBytes: 0,
    browserUsageBytes: null,
    browserQuotaBytes: null,
  },
  promptInstall: () => Promise.resolve(false),
  applyAppUpdate: () => undefined,
  refreshMetadataIndex: () => Promise.resolve(undefined),
  isItemSaved: () => false,
};

export function useOffline(): OfflineContextValue {
  const ctx = useContext(OfflineContext);
  return ctx ?? FALLBACK_OFFLINE_VALUE;
}

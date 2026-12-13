import { createContext } from "react";
import type {
  OfflineContentMetadataRecord,
  OfflineStorageEstimate,
  PwaLifecycleStatus,
} from "@/modules/offline/types/offline.types";

export interface OfflineContextValue {
  isOnline: boolean;
  swStatus: PwaLifecycleStatus;
  canInstallApp: boolean;
  installSupportedHint: string;
  updateAvailable: boolean;
  savedItems: OfflineContentMetadataRecord[];
  storageEstimate: OfflineStorageEstimate;
  promptInstall: () => Promise<boolean>;
  applyAppUpdate: () => void;
  refreshMetadataIndex: () => Promise<void>;
  isItemSaved: (entityType: "concept" | "domain" | "resource", slug: string) => boolean;
}

export const OfflineContext = createContext<OfflineContextValue | null>(null);

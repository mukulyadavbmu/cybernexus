import {
  DEFAULT_OFFLINE_PREFERENCES,
  offlineMetadataRecordSchema,
  offlinePreferencesSchema,
  offlineSyncMetadataSchema,
  parseValidatedOfflineContentRecord,
} from "@/modules/offline/schemas/offline.schemas";
import type {
  OfflineContentMetadataRecord,
  OfflineContentRecord,
  OfflinePreferencesRecord,
  OfflineStorageEstimate,
  OfflineSyncMetadataRecord,
} from "@/modules/offline/types/offline.types";

export const OFFLINE_DB_NAME = "cybernexus_offline";
export const OFFLINE_DB_VERSION = 1;

export const OFFLINE_STORES = {
  CONTENT: "offline_content",
  METADATA: "offline_content_metadata",
  PREFERENCES: "offline_preferences",
  SYNC: "sync_metadata",
} as const;

export type OfflineStorageErrorCode = "UNAVAILABLE" | "QUOTA_EXCEEDED" | "CORRUPTED" | "IO_ERROR";

export class OfflineStorageError extends Error {
  readonly code: OfflineStorageErrorCode;

  constructor(code: OfflineStorageErrorCode, message: string) {
    super(message);
    this.name = "OfflineStorageError";
    this.code = code;
  }
}

function classifyIdbError(err: unknown, fallbackMessage: string): OfflineStorageError {
  if (err instanceof OfflineStorageError) {
    return err;
  }
  if (err instanceof DOMException && err.name === "QuotaExceededError") {
    return new OfflineStorageError(
      "QUOTA_EXCEEDED",
      "Offline storage quota exceeded. Remove unused saved content to free space."
    );
  }
  if (err instanceof Error && /quota/i.test(err.message)) {
    return new OfflineStorageError(
      "QUOTA_EXCEEDED",
      "Offline storage quota exceeded. Remove unused saved content to free space."
    );
  }
  return new OfflineStorageError("IO_ERROR", err instanceof Error ? err.message : fallbackMessage);
}

function resolveIdbFactory(override?: IDBFactory | null): IDBFactory {
  const factory = override ?? (typeof indexedDB !== "undefined" ? indexedDB : undefined);
  if (!factory) {
    throw new OfflineStorageError(
      "UNAVAILABLE",
      "IndexedDB storage is unavailable in this browser context."
    );
  }
  return factory;
}

/**
 * Applies versioned IndexedDB schema migrations inside onupgradeneeded cleanly.
 */
export function upgradeOfflineDatabaseSchema(db: IDBDatabase, oldVersion: number): void {
  if (oldVersion < 1) {
    if (!db.objectStoreNames.contains(OFFLINE_STORES.CONTENT)) {
      const contentStore = db.createObjectStore(OFFLINE_STORES.CONTENT, { keyPath: "key" });
      contentStore.createIndex("by_entity_type", "entityType", { unique: false });
      contentStore.createIndex("by_slug", "slug", { unique: false });
      contentStore.createIndex("by_cached_at", "cachedAt", { unique: false });
    }

    if (!db.objectStoreNames.contains(OFFLINE_STORES.METADATA)) {
      const metaStore = db.createObjectStore(OFFLINE_STORES.METADATA, { keyPath: "key" });
      metaStore.createIndex("by_entity_type", "entityType", { unique: false });
      metaStore.createIndex("by_sync_status", "syncStatus", { unique: false });
      metaStore.createIndex("by_cached_at", "cachedAt", { unique: false });
    }

    if (!db.objectStoreNames.contains(OFFLINE_STORES.PREFERENCES)) {
      db.createObjectStore(OFFLINE_STORES.PREFERENCES, { keyPath: "key" });
    }

    if (!db.objectStoreNames.contains(OFFLINE_STORES.SYNC)) {
      const syncStore = db.createObjectStore(OFFLINE_STORES.SYNC, { keyPath: "key" });
      syncStore.createIndex("by_entity_key", "entityKey", { unique: false });
      syncStore.createIndex("by_sync_status", "syncStatus", { unique: false });
    }
  }
}

export function openOfflineDatabase(idbOverride?: IDBFactory | null): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let factory: IDBFactory;
    try {
      factory = resolveIdbFactory(idbOverride);
    } catch (err) {
      reject(classifyIdbError(err, "IndexedDB unavailable."));
      return;
    }

    const req = factory.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
    req.onupgradeneeded = (event) => {
      upgradeOfflineDatabaseSchema(req.result, event.oldVersion);
    };
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(classifyIdbError(req.error, "Failed to open offline database."));
    };
    req.onblocked = () => {
      reject(
        new OfflineStorageError(
          "IO_ERROR",
          "Offline database upgrade is blocked by another open tab."
        )
      );
    };
  });
}

function idbRequestToPromise<T>(req: IDBRequest<T>, fallbackMessage: string): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(classifyIdbError(req.error, fallbackMessage));
    };
  });
}

function idbTransactionDone(tx: IDBTransaction, fallbackMessage: string): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => {
      resolve();
    };
    tx.onerror = () => {
      reject(classifyIdbError(tx.error, fallbackMessage));
    };
    tx.onabort = () => {
      reject(classifyIdbError(tx.error, fallbackMessage));
    };
  });
}

export async function putOfflineContentAndMetadata(
  contentRecord: OfflineContentRecord,
  metadataRecord: OfflineContentMetadataRecord,
  syncRecord: OfflineSyncMetadataRecord,
  idbOverride?: IDBFactory | null
): Promise<void> {
  const db = await openOfflineDatabase(idbOverride);
  try {
    const tx = db.transaction(
      [OFFLINE_STORES.CONTENT, OFFLINE_STORES.METADATA, OFFLINE_STORES.SYNC],
      "readwrite"
    );
    tx.objectStore(OFFLINE_STORES.CONTENT).put(contentRecord);
    tx.objectStore(OFFLINE_STORES.METADATA).put(metadataRecord);
    tx.objectStore(OFFLINE_STORES.SYNC).put(syncRecord);
    await idbTransactionDone(tx, "Failed to store offline snapshot.");
  } catch (err) {
    throw classifyIdbError(err, "Failed to store offline snapshot.");
  } finally {
    db.close();
  }
}

export async function getOfflineContentByKey(
  key: string,
  idbOverride?: IDBFactory | null
): Promise<OfflineContentRecord | null> {
  const db = await openOfflineDatabase(idbOverride);
  try {
    const tx = db.transaction(OFFLINE_STORES.CONTENT, "readonly");
    const raw = await idbRequestToPromise<unknown>(
      tx.objectStore(OFFLINE_STORES.CONTENT).get(key),
      "Failed to read cached offline record."
    );
    if (!raw) return null;
    const validated = parseValidatedOfflineContentRecord(raw);
    return validated;
  } finally {
    db.close();
  }
}

export async function listOfflineMetadata(
  idbOverride?: IDBFactory | null
): Promise<OfflineContentMetadataRecord[]> {
  const db = await openOfflineDatabase(idbOverride);
  try {
    const tx = db.transaction(OFFLINE_STORES.METADATA, "readonly");
    const rawRows = await idbRequestToPromise<unknown[]>(
      tx.objectStore(OFFLINE_STORES.METADATA).getAll(),
      "Failed to list offline content metadata."
    );

    const validRows: OfflineContentMetadataRecord[] = [];
    for (const row of rawRows) {
      const parsed = offlineMetadataRecordSchema.safeParse(row);
      if (parsed.success) {
        validRows.push(parsed.data);
      }
    }
    return validRows.sort((a, b) => b.cachedAt.localeCompare(a.cachedAt));
  } finally {
    db.close();
  }
}

export async function updateOfflineMetadataAndSync(
  metadataRecord: OfflineContentMetadataRecord,
  syncRecord: OfflineSyncMetadataRecord,
  idbOverride?: IDBFactory | null
): Promise<void> {
  const db = await openOfflineDatabase(idbOverride);
  try {
    const tx = db.transaction([OFFLINE_STORES.METADATA, OFFLINE_STORES.SYNC], "readwrite");
    tx.objectStore(OFFLINE_STORES.METADATA).put(metadataRecord);
    tx.objectStore(OFFLINE_STORES.SYNC).put(syncRecord);
    await idbTransactionDone(tx, "Failed to update offline synchronization state.");
  } finally {
    db.close();
  }
}

export async function deleteOfflineContentByKey(
  key: string,
  idbOverride?: IDBFactory | null
): Promise<void> {
  const db = await openOfflineDatabase(idbOverride);
  try {
    const tx = db.transaction(
      [OFFLINE_STORES.CONTENT, OFFLINE_STORES.METADATA, OFFLINE_STORES.SYNC],
      "readwrite"
    );
    tx.objectStore(OFFLINE_STORES.CONTENT).delete(key);
    tx.objectStore(OFFLINE_STORES.METADATA).delete(key);
    tx.objectStore(OFFLINE_STORES.SYNC).delete(key);
    await idbTransactionDone(tx, "Failed to remove offline snapshot.");
  } finally {
    db.close();
  }
}

export async function clearAllOfflineStores(idbOverride?: IDBFactory | null): Promise<void> {
  const db = await openOfflineDatabase(idbOverride);
  try {
    const tx = db.transaction(
      [OFFLINE_STORES.CONTENT, OFFLINE_STORES.METADATA, OFFLINE_STORES.SYNC],
      "readwrite"
    );
    tx.objectStore(OFFLINE_STORES.CONTENT).clear();
    tx.objectStore(OFFLINE_STORES.METADATA).clear();
    tx.objectStore(OFFLINE_STORES.SYNC).clear();
    await idbTransactionDone(tx, "Failed to clear offline content stores.");
  } finally {
    db.close();
  }
}

export async function getOfflinePreferences(
  idbOverride?: IDBFactory | null
): Promise<OfflinePreferencesRecord> {
  const db = await openOfflineDatabase(idbOverride);
  try {
    const tx = db.transaction(OFFLINE_STORES.PREFERENCES, "readonly");
    const raw = await idbRequestToPromise<unknown>(
      tx.objectStore(OFFLINE_STORES.PREFERENCES).get("user_preferences"),
      "Failed to read offline preferences."
    );
    if (!raw) return DEFAULT_OFFLINE_PREFERENCES;
    const parsed = offlinePreferencesSchema.safeParse(raw);
    return parsed.success ? parsed.data : DEFAULT_OFFLINE_PREFERENCES;
  } finally {
    db.close();
  }
}

export async function saveOfflinePreferences(
  prefs: OfflinePreferencesRecord,
  idbOverride?: IDBFactory | null
): Promise<void> {
  const parsed = offlinePreferencesSchema.parse(prefs);
  const db = await openOfflineDatabase(idbOverride);
  try {
    const tx = db.transaction(OFFLINE_STORES.PREFERENCES, "readwrite");
    tx.objectStore(OFFLINE_STORES.PREFERENCES).put(parsed);
    await idbTransactionDone(tx, "Failed to store offline preferences.");
  } finally {
    db.close();
  }
}

export async function listOfflineSyncMetadata(
  idbOverride?: IDBFactory | null
): Promise<OfflineSyncMetadataRecord[]> {
  const db = await openOfflineDatabase(idbOverride);
  try {
    const tx = db.transaction(OFFLINE_STORES.SYNC, "readonly");
    const rawRows = await idbRequestToPromise<unknown[]>(
      tx.objectStore(OFFLINE_STORES.SYNC).getAll(),
      "Failed to read sync metadata."
    );
    const out: OfflineSyncMetadataRecord[] = [];
    for (const row of rawRows) {
      const parsed = offlineSyncMetadataSchema.safeParse(row);
      if (parsed.success) {
        out.push(parsed.data);
      }
    }
    return out;
  } finally {
    db.close();
  }
}

export async function estimateOfflineStorageSummary(
  idbOverride?: IDBFactory | null
): Promise<OfflineStorageEstimate> {
  const items = await listOfflineMetadata(idbOverride);
  const estimatedCachedBytes = items.reduce((acc, item) => acc + item.estimatedBytes, 0);

  let browserUsageBytes: number | null = null;
  let browserQuotaBytes: number | null = null;
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.storage !== "undefined" &&
    typeof navigator.storage.estimate === "function"
  ) {
    try {
      const est = await navigator.storage.estimate();
      browserUsageBytes = typeof est.usage === "number" ? est.usage : null;
      browserQuotaBytes = typeof est.quota === "number" ? est.quota : null;
    } catch {
      browserUsageBytes = null;
      browserQuotaBytes = null;
    }
  }

  return {
    itemCount: items.length,
    estimatedCachedBytes,
    browserUsageBytes,
    browserQuotaBytes,
  };
}

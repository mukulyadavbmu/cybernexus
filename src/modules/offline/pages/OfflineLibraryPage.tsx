import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderTree,
  HardDrive,
  Layers,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useOffline } from "@/modules/offline/hooks/useOffline";
import {
  checkAndSyncSavedItem,
  clearAllOfflineData,
  formatByteSize,
  isCachedSnapshotOlderThanDays,
  loadOfflinePreferences,
  removeSavedOfflineItem,
  updateOfflinePreferences,
} from "@/modules/offline/services/offlineContentService";
import type {
  OfflineContentMetadataRecord,
  OfflineEntityType,
} from "@/modules/offline/types/offline.types";
import { PageHeader } from "@/shared/components/page-header";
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

type FilterKind = "all" | OfflineEntityType;

function entityLabel(type: OfflineEntityType): string {
  switch (type) {
    case "concept":
      return "Concept";
    case "domain":
      return "Domain";
    case "resource":
      return "Resource";
  }
}

function syncBadgeVariant(status: OfflineContentMetadataRecord["syncStatus"]): string {
  switch (status) {
    case "synchronized":
      return "border-emerald-500/40 text-emerald-300";
    case "stale":
      return "border-amber-500/40 text-amber-300";
    case "pending":
      return "border-sky-500/40 text-sky-300";
    case "unavailable":
      return "border-destructive/50 text-destructive";
  }
}

/**
 * Central `/offline` workspace for managing cached Concepts, Domains, and Verified Resources,
 * inspecting IndexedDB storage estimates, configuring freshness thresholds, checking/refreshing
 * snapshots against the server when online, and handling PWA installation/updates.
 */
export function OfflineLibraryPage(): React.JSX.Element {
  const {
    isOnline,
    swStatus,
    canInstallApp,
    installSupportedHint,
    updateAvailable,
    savedItems,
    storageEstimate,
    promptInstall,
    applyAppUpdate,
    refreshMetadataIndex,
  } = useOffline();

  const [filter, setFilter] = useState<FilterKind>("all");
  const [freshnessDays, setFreshnessDays] = useState(7);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [syncAllBusy, setSyncAllBusy] = useState(false);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    void loadOfflinePreferences()
      .then((prefs) => {
        setFreshnessDays(prefs.freshnessWarningDays);
      })
      .catch(() => {
        // Fallback default threshold remains active if IndexedDB is unavailable.
      });
  }, []);

  const filteredItems =
    filter === "all" ? savedItems : savedItems.filter((item) => item.entityType === filter);

  const countByType = {
    concept: savedItems.filter((item) => item.entityType === "concept").length,
    domain: savedItems.filter((item) => item.entityType === "domain").length,
    resource: savedItems.filter((item) => item.entityType === "resource").length,
  };

  async function handleCheckAll(refreshStale: boolean): Promise<void> {
    if (!isOnline || savedItems.length === 0 || syncAllBusy) return;
    setSyncAllBusy(true);
    setStatusMessage(null);
    let updatedCount = 0;
    let staleCount = 0;

    try {
      for (const item of savedItems) {
        const result = await checkAndSyncSavedItem(item, refreshStale);
        updatedCount += 1;
        if (result.syncStatus === "stale" || result.syncStatus === "unavailable") {
          staleCount += 1;
        }
      }
      await refreshMetadataIndex();
      setStatusMessage(
        refreshStale
          ? `Refreshed offline index across ${String(updatedCount)} saved items.`
          : staleCount > 0
            ? `Checked ${String(updatedCount)} items: ${String(staleCount)} marked stale or unavailable.`
            : `Checked ${String(updatedCount)} items: all cached copies match server state.`
      );
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Freshness check failed due to a network error."
      );
    } finally {
      setSyncAllBusy(false);
    }
  }

  async function handleRefreshSingle(item: OfflineContentMetadataRecord): Promise<void> {
    if (!isOnline || busyKey) return;
    setBusyKey(item.key);
    setStatusMessage(null);
    try {
      await checkAndSyncSavedItem(item, true);
      await refreshMetadataIndex();
      setStatusMessage(`Refreshed cached copy for "${item.title}".`);
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : `Unable to refresh "${item.title}".`
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemoveSingle(item: OfflineContentMetadataRecord): Promise<void> {
    if (busyKey) return;
    setBusyKey(item.key);
    setStatusMessage(null);
    try {
      await removeSavedOfflineItem(item.entityType, item.slug);
      await refreshMetadataIndex();
      setStatusMessage(`Removed "${item.title}" from offline storage.`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Failed to remove item.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleClearAll(): Promise<void> {
    setBusyKey("__clear_all__");
    setStatusMessage(null);
    try {
      await clearAllOfflineData();
      await refreshMetadataIndex();
      setClearConfirm(false);
      setStatusMessage("Cleared all cached offline content from IndexedDB.");
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Failed to clear offline data.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFreshnessDaysChange(nextDays: number): Promise<void> {
    setFreshnessDays(nextDays);
    try {
      await updateOfflinePreferences(nextDays, true);
    } catch {
      // Ignore preference write failure cleanly.
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Phase 11 · Offline Support & PWA"
        title="Offline Library & Cache Management"
        description="Save published concepts, domain trees, and verified resource guides for offline reading in IndexedDB. Admin panels, drafts, auth secrets, and personal database state remain excluded."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canInstallApp ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  void promptInstall();
                }}
              >
                <Smartphone className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Install CyberNexus App
              </Button>
            ) : null}
            {updateAvailable ? (
              <Button type="button" size="sm" variant="default" onClick={applyAppUpdate}>
                <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Update App Shell
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              {isOnline ? (
                <Wifi className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <WifiOff className="h-4 w-4 text-amber-400" aria-hidden="true" />
              )}
              Connectivity &amp; Service Worker
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-muted-foreground">
            <div className="flex items-center justify-between">
              <span>Network Status</span>
              <Badge
                variant="outline"
                className={
                  isOnline
                    ? "border-emerald-500/40 text-emerald-300"
                    : "border-amber-500/40 text-amber-300"
                }
              >
                {isOnline ? "Online" : "Offline"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Service Worker</span>
              <Badge variant="secondary" className="font-mono">
                {swStatus}
              </Badge>
            </div>
            <p className="pt-1 text-[11px]">{installSupportedHint}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <HardDrive className="h-4 w-4 text-primary" aria-hidden="true" />
              IndexedDB Offline Usage
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-muted-foreground">
            <div className="flex items-center justify-between">
              <span>Cached Items</span>
              <span className="font-mono font-semibold text-foreground">
                {storageEstimate.itemCount}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Snapshot Size</span>
              <span className="font-mono font-semibold text-foreground">
                {formatByteSize(storageEstimate.estimatedCachedBytes)}
              </span>
            </div>
            {storageEstimate.browserUsageBytes !== null &&
            storageEstimate.browserQuotaBytes !== null ? (
              <div className="flex items-center justify-between">
                <span>Browser Origin Quota</span>
                <span className="font-mono">
                  {formatByteSize(storageEstimate.browserUsageBytes)} /{" "}
                  {formatByteSize(storageEstimate.browserQuotaBytes)}
                </span>
              </div>
            ) : (
              <p className="pt-1 text-[11px]">
                Storage API quota estimate is reported automatically where supported.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <ShieldAlert className="h-4 w-4 text-primary" aria-hidden="true" />
              Offline Scope &amp; Freshness Policy
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs text-muted-foreground">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="freshness-threshold" className="text-foreground">
                Warn after age (days)
              </label>
              <select
                id="freshness-threshold"
                value={freshnessDays}
                onChange={(event) => {
                  void handleFreshnessDaysChange(Number(event.target.value));
                }}
                className="rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground"
              >
                <option value={1}>1 day</option>
                <option value={3}>3 days</option>
                <option value={7}>7 days</option>
                <option value={14}>14 days</option>
                <option value={30}>30 days</option>
              </select>
            </div>
            <p className="text-[11px]">
              Only published knowledge &amp; verified resource metadata are stored. External linked
              websites require internet unless separately downloaded by your browser.
            </p>
          </CardContent>
        </Card>
      </div>

      {statusMessage ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2.5 text-xs text-foreground"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Saved Offline Items</CardTitle>
              <CardDescription>
                Open any saved page offline, inspect version freshness, or free local storage.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isOnline || savedItems.length === 0 || syncAllBusy}
                onClick={() => {
                  void handleCheckAll(false);
                }}
              >
                <RefreshCw
                  className={`mr-1.5 h-3.5 w-3.5 ${syncAllBusy ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Check Freshness
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isOnline || savedItems.length === 0 || syncAllBusy}
                onClick={() => {
                  void handleCheckAll(true);
                }}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Refresh Stale
              </Button>
              {savedItems.length > 0 ? (
                clearConfirm ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={busyKey === "__clear_all__"}
                      onClick={() => {
                        void handleClearAll();
                      }}
                    >
                      Confirm Clear All
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setClearConfirm(false);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setClearConfirm(true);
                    }}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                    Clear Cache
                  </Button>
                )
              ) : null}
            </div>
          </div>

          <div
            className="flex flex-wrap gap-1.5 pt-2"
            role="tablist"
            aria-label="Filter offline items"
          >
            {(
              [
                ["all", `All (${String(savedItems.length)})`],
                ["concept", `Concepts (${String(countByType.concept)})`],
                ["domain", `Domains (${String(countByType.domain)})`],
                ["resource", `Resources (${String(countByType.resource)})`],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                type="button"
                role="tab"
                aria-selected={filter === value}
                variant={filter === value ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setFilter(value);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {filteredItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center">
              <p className="text-sm font-medium text-foreground">
                {savedItems.length === 0
                  ? "No offline items saved yet"
                  : `No cached ${filter} entries match this filter`}
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
                Visit any published Concept, Domain, or verified Resource while online and click{" "}
                <strong className="text-foreground">Save Offline</strong> to cache a snapshot for
                offline reading.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link to={ROUTES.EXPLORE}>Explore Knowledge</Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link to={ROUTES.RESOURCES}>Browse Resources</Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item) => {
                const isOld = isCachedSnapshotOlderThanDays(item.cachedAt, freshnessDays);
                const effectiveStatus =
                  item.syncStatus === "synchronized" && isOld ? "stale" : item.syncStatus;

                return (
                  <div
                    key={item.key}
                    className="flex flex-col gap-3 rounded-lg border border-border bg-background/50 p-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.entityType === "concept" ? (
                          <Layers className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        ) : item.entityType === "domain" ? (
                          <FolderTree
                            className="h-4 w-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                        ) : (
                          <BookOpen className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        )}
                        <Link
                          to={item.route}
                          className="text-sm font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {item.title}
                        </Link>
                        <Badge variant="outline">{entityLabel(item.entityType)}</Badge>
                        <Badge variant="secondary" className="font-mono text-[10px]">
                          {item.versionLabel}
                        </Badge>
                        <Badge variant="outline" className={syncBadgeVariant(effectiveStatus)}>
                          {effectiveStatus}
                        </Badge>
                      </div>

                      {item.summary ? (
                        <p className="line-clamp-2 text-xs text-muted-foreground">{item.summary}</p>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                        <span>Cached: {new Date(item.cachedAt).toLocaleString()}</span>
                        <span>Size: {formatByteSize(item.estimatedBytes)}</span>
                        {item.lastCheckedAt ? (
                          <span>Checked: {new Date(item.lastCheckedAt).toLocaleString()}</span>
                        ) : null}
                        {isOld && item.syncStatus === "synchronized" ? (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            Older than {freshnessDays}d threshold
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button asChild size="sm" variant="outline">
                        <Link to={item.route}>
                          <ExternalLink className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                          Open
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!isOnline || busyKey === item.key}
                        onClick={() => {
                          void handleRefreshSingle(item);
                        }}
                      >
                        <RefreshCw
                          className={`mr-1 h-3.5 w-3.5 ${busyKey === item.key ? "animate-spin" : ""}`}
                          aria-hidden="true"
                        />
                        Refresh
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove ${item.title} from offline cache`}
                        disabled={busyKey === item.key}
                        onClick={() => {
                          void handleRemoveSingle(item);
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

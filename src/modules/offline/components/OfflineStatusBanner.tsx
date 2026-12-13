import { AlertTriangle, HardDrive, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { Link } from "react-router";
import { useOffline } from "@/modules/offline/hooks/useOffline";
import { isCachedSnapshotOlderThanDays } from "@/modules/offline/services/offlineContentService";
import type { OfflineSyncStatus } from "@/modules/offline/types/offline.types";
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

/**
 * Compact header indicator showing current connectivity state and saved offline item count.
 * Links directly to `/offline` for managing cached content and PWA lifecycle.
 */
export function ConnectivityStatusPill(): React.JSX.Element {
  const { isOnline, savedItems } = useOffline();
  const count = savedItems.length;

  return (
    <Button
      variant="outline"
      size="sm"
      asChild
      className={
        isOnline
          ? "h-8 gap-1.5 border-border/80 bg-background/60 px-2.5 text-xs"
          : "h-8 gap-1.5 border-amber-500/50 bg-amber-500/10 px-2.5 text-xs text-amber-300 hover:bg-amber-500/20"
      }
    >
      <Link
        to={ROUTES.OFFLINE}
        aria-label={
          isOnline
            ? `Online, ${String(count)} items saved offline. Open Offline Library.`
            : `Offline mode, ${String(count)} items saved locally. Open Offline Library.`
        }
      >
        {isOnline ? (
          <Wifi className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
        ) : (
          <WifiOff className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
        )}
        <span className="hidden md:inline">{isOnline ? "Online" : "Offline"}</span>
        {count > 0 ? (
          <Badge variant="secondary" className="h-4 px-1 text-[10px] font-mono">
            {count}
          </Badge>
        ) : null}
      </Link>
    </Button>
  );
}

/**
 * Displays a non-intrusive update banner when a waiting Service Worker version is ready.
 */
export function AppUpdateNoticeBar(): React.JSX.Element | null {
  const { updateAvailable, applyAppUpdate } = useOffline();

  if (!updateAvailable) {
    return null;
  }

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/10 px-4 py-2.5 text-xs text-foreground"
    >
      <div className="flex items-center gap-2">
        <RefreshCw className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          A newer version of the CyberNexus application shell has been downloaded and is ready to
          activate.
        </span>
      </div>
      <Button type="button" size="sm" variant="default" onClick={applyAppUpdate}>
        Reload to Update
      </Button>
    </div>
  );
}

interface NetworkRequirementNoticeProps {
  featureName: string;
  description?: string;
}

/**
 * Honest warning banner shown on network-dependent features (live search, authentication, DNS DoH)
 * whenever the browser is currently offline.
 */
export function NetworkRequirementNotice({
  featureName,
  description,
}: NetworkRequirementNoticeProps): React.JSX.Element | null {
  const { isOnline } = useOffline();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-medium text-foreground">
            {featureName} requires an active network connection
          </p>
          <p className="text-xs text-muted-foreground">
            {description ??
              "Offline mode preserves access to locally saved concepts, domains, verified resource cards, and browser-local toolkit utilities."}
          </p>
        </div>
      </div>
      <Button variant="outline" size="sm" asChild className="shrink-0">
        <Link to={ROUTES.OFFLINE}>Open Offline Library</Link>
      </Button>
    </div>
  );
}

interface OfflineSnapshotBannerProps {
  cachedAt: string;
  versionLabel: string;
  syncStatus?: OfflineSyncStatus;
  freshnessWarningDays?: number;
}

/**
 * Displayed when viewing a Concept, Domain, or Verified Resource from IndexedDB offline storage.
 * Surfaces exact cached timestamp, version label, and stale/unavailable warnings clearly.
 */
export function OfflineSnapshotBanner({
  cachedAt,
  versionLabel,
  syncStatus = "synchronized",
  freshnessWarningDays = 7,
}: OfflineSnapshotBannerProps): React.JSX.Element {
  const { isOnline } = useOffline();
  const isAged = isCachedSnapshotOlderThanDays(cachedAt, freshnessWarningDays);
  const showStaleAlert = syncStatus === "stale" || syncStatus === "unavailable" || isAged;

  return (
    <div
      role="status"
      className={
        showStaleAlert
          ? "flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
          : "flex flex-col gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
      }
    >
      <div className="flex items-start gap-2.5">
        {showStaleAlert ? (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
        ) : (
          <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        )}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-foreground">Viewing Offline Cached Copy</span>
            <Badge variant="outline" className="font-mono text-[10px]">
              {versionLabel}
            </Badge>
            <Badge
              variant="outline"
              className={
                isOnline
                  ? "border-emerald-500/40 text-emerald-300"
                  : "border-amber-500/40 text-amber-300"
              }
            >
              {isOnline ? "Loaded from local cache" : "Offline"}
            </Badge>
          </div>
          <p className="text-muted-foreground">
            Saved locally on {new Date(cachedAt).toLocaleString()}.
            {syncStatus === "unavailable"
              ? " Notice: This item may no longer be published or verified on the server."
              : syncStatus === "stale" || isAged
                ? " This cached snapshot may be outdated compared to the live knowledge base. Refresh when online."
                : ""}
          </p>
        </div>
      </div>
      <Button variant="outline" size="sm" asChild className="shrink-0">
        <Link to={ROUTES.OFFLINE}>Manage Offline Cache</Link>
      </Button>
    </div>
  );
}

interface OfflineUnavailableCardProps {
  title: string;
  entityLabel: string;
}

/**
 * Shown when a user navigates offline to a route that was not explicitly saved for offline reading.
 */
export function OfflineUnavailableCard({
  title,
  entityLabel,
}: OfflineUnavailableCardProps): React.JSX.Element {
  return (
    <Card className="border-amber-500/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <WifiOff className="h-5 w-5 text-amber-400" aria-hidden="true" />
          {title} is not available offline
        </CardTitle>
        <CardDescription>
          This {entityLabel} was not saved to your browser&apos;s IndexedDB offline cache before
          going offline.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link to={ROUTES.OFFLINE}>Browse Saved Offline Library</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to={ROUTES.EXPLORE}>Back to Explore</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

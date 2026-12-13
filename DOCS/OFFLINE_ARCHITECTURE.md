# CyberNexus — Offline Support Architecture (`OFFLINE_ARCHITECTURE.md`)

**Status:** Implemented (Roadmap Phase 11 — Offline Support)  
**Primary Module:** `src/modules/offline/`  
**PWA Assets:** `public/manifest.webmanifest`, `public/sw.js`, `public/offline-fallback.html`, `public/icons/icon.svg`, `public/icons/icon-192.png`, `public/icons/icon-512.png`  
**Governance References:** `CONF-014`, `DD-09`, `DD-14` (`docs/DECISIONS.md`), `docs/reference/SYSTEM_DESIGN.md` §18, `docs/reference/SRS.md` (`FR-123`–`FR-128`)

---

## 1. Architecture Overview

CyberNexus delivers **selective, security-bounded offline reading and Progressive Web App (PWA) shell resilience** without requiring any Supabase schema migrations (`CONF-014`, `DD-14`).

The subsystem is divided into two cleanly separated browser layers:

1. **PWA & Service Worker Shell Layer (`public/sw.js`, `public/manifest.webmanifest`, `pwaManager.ts`):**
   - Pre-caches the static application shell (`/`), fallback HTML (`public/offline-fallback.html`), manifest, and icons inside versioned Cache Storage (`cybernexus-static-v1`, `cybernexus-assets-v1`).
   - Uses **network-first** handling for browser navigations (falling back cleanly to cached `/` SPA shell for public/cached routes, or `public/offline-fallback.html` if uncached), and **cache-first** handling for static CSS/JS/font/image bundles.
   - Bypasses Cache Storage completely for non-`GET` methods, cross-origin URLs, requests carrying `Authorization` headers, `/admin` shell navigations, and all Supabase API endpoints (`/rest/v1/`, `/auth/v1/`, `/storage/v1/`, `/functions/v1/`).

2. **Framework-Independent IndexedDB Content Layer (`src/modules/offline/db/offlineDb.ts`, `offlineContentService.ts`):**
   - Stores explicit user-selected offline snapshots in `cybernexus_offline` (schema version `1`) with four normalized object stores:
     - `offline_content` — serialized entity snapshots (`concept`, `domain`, `resource`), keyed by `${entityType}:${slug}`, indexed by `by_entity_type`, `by_slug`, `by_cached_at`.
     - `offline_content_metadata` — lightweight library index records (`title`, `summary`, `route`, `versionLabel`, `updatedAt`, `cachedAt`, `estimatedBytes`, `syncStatus`, `lastCheckedAt`), indexed by `by_entity_type`, `by_sync_status`, `by_cached_at`.
     - `offline_preferences` — local storage and freshness threshold settings (`freshnessWarningDays`, `showOfflineHints`).
     - `sync_metadata` — comparison tracking (`localVersion`, `serverVersion`, `syncStatus`, `lastAttemptAt`, `lastSyncedAt`, `statusMessage`).

---

## 2. Strictly Enforced Offline Inclusion & Security Boundaries

All persistence and Service Worker routing obey conservative fail-closed rules:

| Content / Surface | Offline Status | Enforcement Mechanism |
| --- | --- | --- |
| Application shell (`/`, CSS, JS chunks, icons, `/offline-fallback.html`) | **Cached** | Versioned `cybernexus-static-v1` / `cybernexus-assets-v1` caches in `public/sw.js` |
| Published **Concepts** & active published revision (`status === "published"`) | **Cached on explicit action** | Zod-enforced `sanitizeConceptSnapshotForOffline` & read-time `parseValidatedOfflineContentRecord` |
| Published **Domains** & published concept hierarchy (`status === "published"`) | **Cached on explicit action** | Zod-enforced `sanitizeDomainSnapshotForOffline` |
| Verified **Resources** (`status === "verified"`, safe URLs) | **Cached metadata/guidance** | Zod-enforced `sanitizeResourceSnapshotForOffline` + `validateExternalResourceUrl` |
| Browser-local **Toolkit** utilities (`subnet-calculator`, `jwt-decoder`, etc.) | **Works offline** | Local computation + static catalog (`CONF-013`) + network notice on DoH/Search |
| Admin workspace (`/admin`), drafts, `pending_review` / `rejected` items, ingestion batches | **Strictly excluded** | Schema rejection (`safePublishedConceptStatus`, `safeVerifiedResourceStatus`) + SW `/admin` skip |
| Supabase REST/Auth/Storage/Functions responses & `Authorization` headers | **Strictly excluded** | Explicit bypass before Cache Storage lookup/put in `public/sw.js` |
| Private user records (`user_notes`, `learning_plans`, `study_sessions`, `bookmarks`) | **Strictly excluded** | Never written to IndexedDB; TanStack `QueryClient` + SW runtime caches cleared on sign-out and cross-user login (`AuthProvider.tsx`) |

---

## 3. Synchronization & Freshness Model

Phase 11 intentionally excludes speculative offline write queues, multi-device conflict resolution, and private note syncing (`DD-14`). Synchronization operates on published read snapshots via four explicit states (`OfflineSyncStatus`):

- **`synchronized`**: Cached `versionLabel` / `updatedAt` matches current published/verified server state.
- **`stale`**: Server hosts a newer published revision or updated timestamp (or snapshot age exceeds `freshnessWarningDays`), highlighted visually in `OfflineSnapshotBanner` and `/offline`.
- **`unavailable`**: Previously cached Concept/Domain/Resource is no longer `published` or `verified` on the live server (e.g., archived or rolled back).
- **`pending`**: Reserved state during active transition or pre-check before server comparison completes.

Users check and refresh stale snapshots explicitly via `/offline` (**Check Freshness** / **Refresh Stale** / per-item **Refresh**) whenever online.

---

## 4. Storage, Error Handling & Cache Lifecycle

- **Error Classification (`OfflineStorageError`):** Maps IndexedDB failures cleanly into `"UNAVAILABLE"`, `"QUOTA_EXCEEDED"` (`QuotaExceededError`), `"CORRUPTED"` (Zod schema mismatch), or `"IO_ERROR"` so quota limits surface clear recovery guidance instead of uncaught promise rejections.
- **PWA Updates (`pwaManager.ts`, `AppUpdateNoticeBar`):** Detects `registration.waiting` and `updatefound` Service Worker updates without forced mid-session reloads; users activate waiting workers explicitly via **Reload to Update** (`SKIP_WAITING`).
- **Installability:** Captures `beforeinstallprompt` cleanly to reveal **Install CyberNexus App** on `/offline`, paired with honest browser-support messaging on browsers without install-prompt APIs (e.g., Firefox, Safari, headless environments).
- **Network Awareness:** `ConnectivityStatusPill` in the header and `NetworkRequirementNotice` banners on `/search`, `/login` (`/register`, `/forgot-password`, `/reset-password`), DNS-over-HTTPS (`DnsLookupTool`), and `/resources/:slug` external links communicate live network requirements clearly.

---

## 5. Verification Coverage

- **Unit Tests:** `tests/unit/offline-storage-and-sync.test.ts` (IndexedDB v1 upgrade schema, Concept/Domain/Resource save/read/delete/clear, unpublished/unverified/unsafe URL rejection, corrupted-record Zod rejection, `QuotaExceededError` classification, sync status transitions, and manifest/`sw.js` contract checks).
- **Component Tests:** `tests/components/offline-pages.test.tsx` and `tests/components/offline-auth-isolation.test.tsx` (`ConnectivityStatusPill`, `AppUpdateNoticeBar`, `OfflineSaveButton`, offline `ConceptDetailPage` reading & sibling navigation, uncached notice, `/offline` filters/freshness/clear, `/search` offline warning, and `AuthProvider` logout cache invalidation).
- **End-to-End Tests:** `tests/e2e/offline.spec.ts` (Chromium `vite preview` manifest validation, active Service Worker registration, `/offline` route & seeded IndexedDB offline reading with `context.setOffline(true)`).

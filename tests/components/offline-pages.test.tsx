import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConceptRow, DomainRow } from "@/lib/supabase";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";
import { ConceptDetailPage } from "@/modules/knowledge/pages/ConceptDetailPage";
import type { ConceptDetailData } from "@/modules/knowledge/types/knowledge.types";
import { OfflineSaveButton } from "@/modules/offline/components/OfflineSaveButton";
import {
  AppUpdateNoticeBar,
  ConnectivityStatusPill,
} from "@/modules/offline/components/OfflineStatusBanner";
import { OfflineContext, type OfflineContextValue } from "@/modules/offline/context/OfflineContext";
import { OfflineLibraryPage } from "@/modules/offline/pages/OfflineLibraryPage";
import * as offlineContentService from "@/modules/offline/services/offlineContentService";
import type {
  OfflineConceptSnapshot,
  OfflineContentMetadataRecord,
  OfflineContentRecord,
} from "@/modules/offline/types/offline.types";
import { SearchPage } from "@/modules/search/pages/SearchPage";

function guestAuthValue(): AuthContextValue {
  return {
    isConfigured: false,
    status: "anonymous",
    user: null,
    session: null,
    profile: null,
    roles: [],
    error: null,
    hasRole: () => false,
    signOut: () => Promise.resolve(),
    refreshAccount: () => Promise.resolve(),
  };
}

function makeOfflineContext(overrides: Partial<OfflineContextValue> = {}): OfflineContextValue {
  return {
    isOnline: true,
    swStatus: "ready",
    canInstallApp: false,
    installSupportedHint: "Browser install prompt not triggered yet.",
    updateAvailable: false,
    savedItems: [],
    storageEstimate: {
      itemCount: 0,
      estimatedCachedBytes: 0,
      browserUsageBytes: null,
      browserQuotaBytes: null,
    },
    promptInstall: () => Promise.resolve(false),
    applyAppUpdate: vi.fn(),
    refreshMetadataIndex: vi.fn(() => Promise.resolve()),
    isItemSaved: () => false,
    ...overrides,
  };
}

function makeSampleMetadata(
  overrides: Partial<OfflineContentMetadataRecord> = {}
): OfflineContentMetadataRecord {
  return {
    key: "concept:tls-handshake",
    schemaVersion: 1,
    entityType: "concept",
    entityId: "con-tls",
    slug: "tls-handshake",
    title: "TLS 1.3 Handshake",
    summary: "1-RTT authenticated key exchange.",
    route: "/concepts/tls-handshake",
    versionLabel: "Rev #3",
    updatedAt: "2026-12-04T10:00:00Z",
    cachedAt: "2026-12-04T12:00:00Z",
    estimatedBytes: 4096,
    syncStatus: "synchronized",
    lastCheckedAt: "2026-12-04T12:00:00Z",
    ...overrides,
  };
}

function makeCachedConceptRecord(
  slug: string,
  name: string
): {
  record: OfflineContentRecord;
  snapshot: OfflineConceptSnapshot;
} {
  const domain: DomainRow = {
    id: "dom-netsec",
    slug: "network-security",
    name: "Network Security",
    description: "Transport protocols and perimeter defenses.",
    status: "published",
    display_order: 1,
    icon: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-04T00:00:00Z",
    created_by: null,
    updated_by: null,
  };
  const concept: ConceptRow = {
    id: `con-${slug}`,
    canonical_id: `cn.netsec.${slug}`,
    slug,
    name,
    short_description: `${name} summary offline.`,
    status: "published",
    difficulty: "intermediate",
    estimated_minutes: 20,
    primary_domain_id: domain.id,
    parent_concept_id: null,
    published_revision_id: `rev-${slug}`,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-04T10:00:00Z",
    created_by: null,
    updated_by: null,
  };
  const detail: ConceptDetailData = {
    concept,
    publishedRevision: {
      id: `rev-${slug}`,
      concept_id: concept.id,
      revision_number: 1,
      title: name,
      summary: `${name} offline summary.`,
      body_markdown: `## Cached Content\nRead ${name} without an internet connection.`,
      learning_objectives: [`Understand ${name}`],
      sections: [],
      examples: [],
      difficulty: "intermediate",
      estimated_minutes: 20,
      change_summary: "Published",
      status: "published",
      author_id: "admin-1",
      reviewed_by: "admin-1",
      published_by: "admin-1",
      submitted_by: "admin-1",
      review_notes: "",
      submitted_at: "2026-12-04T09:00:00Z",
      reviewed_at: "2026-12-04T09:30:00Z",
      published_at: "2026-12-04T10:00:00Z",
      based_on_revision_id: null,
      created_at: "2026-12-04T09:00:00Z",
    },
    ancestors: [
      {
        id: concept.id,
        slug: concept.slug,
        name: concept.name,
        parent_concept_id: null,
        status: "published",
        depth: 0,
      },
    ],
    children:
      slug === "tls-handshake"
        ? [
            {
              id: "con-tls-keys",
              canonical_id: "cn.netsec.tls-keys",
              slug: "tls-key-schedule",
              name: "TLS 1.3 Key Schedule",
              short_description: "HKDF derivation stages.",
              status: "published",
              difficulty: "advanced",
              estimated_minutes: 15,
              primary_domain_id: domain.id,
              parent_concept_id: concept.id,
              published_revision_id: "rev-tls-key-schedule",
              created_at: "2026-12-01T00:00:00Z",
              updated_at: "2026-12-04T10:00:00Z",
              created_by: null,
              updated_by: null,
            },
          ]
        : [],
    domains: [{ domain, membershipType: "primary" }],
    aliases: [],
    relationships: [],
  };

  const snapshot: OfflineConceptSnapshot = {
    kind: "concept",
    detail,
    attachedResources: [],
  };

  const record: OfflineContentRecord = {
    key: `concept:${slug}`,
    schemaVersion: 1,
    entityType: "concept",
    entityId: concept.id,
    slug,
    title: name,
    route: `/concepts/${slug}`,
    versionLabel: "Rev #1",
    updatedAt: "2026-12-04T10:00:00Z",
    cachedAt: "2026-12-04T12:00:00Z",
    snapshot,
  };

  return { record, snapshot };
}

function renderWithProviders(
  ui: React.ReactElement,
  offlineValue: OfflineContextValue,
  initialEntries: string[] = ["/"]
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={guestAuthValue()}>
        <OfflineContext.Provider value={offlineValue}>
          <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
        </OfflineContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe("Phase 11 Offline UI components, management page, and offline concept navigation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders ConnectivityStatusPill and AppUpdateNoticeBar update control", async () => {
    const applyAppUpdate = vi.fn();
    const user = userEvent.setup();

    renderWithProviders(
      <>
        <ConnectivityStatusPill />
        <AppUpdateNoticeBar />
      </>,
      makeOfflineContext({
        isOnline: false,
        updateAvailable: true,
        savedItems: [makeSampleMetadata()],
        applyAppUpdate,
      })
    );

    expect(
      screen.getByRole("link", { name: /Offline mode, 1 items saved locally/i })
    ).toHaveAttribute("href", "/offline");
    expect(
      screen.getByText(/newer version of the CyberNexus application shell/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Reload to Update/i }));
    expect(applyAppUpdate).toHaveBeenCalledTimes(1);
  });

  it("handles OfflineSaveButton save, remove, and error alert cleanly", async () => {
    const user = userEvent.setup();
    const refreshMetadataIndex = vi.fn(() => Promise.resolve());
    const removeSpy = vi
      .spyOn(offlineContentService, "removeSavedOfflineItem")
      .mockResolvedValue(undefined);

    const onSave = vi.fn().mockRejectedValueOnce(new Error("Quota exceeded test"));
    const { rerender } = render(
      <OfflineContext.Provider value={makeOfflineContext({ refreshMetadataIndex })}>
        <OfflineSaveButton entityType="concept" slug="tls-handshake" onSave={onSave} />
      </OfflineContext.Provider>
    );

    await user.click(screen.getByRole("button", { name: /Save Offline/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Quota exceeded test");

    onSave.mockResolvedValueOnce(makeSampleMetadata());
    await user.click(screen.getByRole("button", { name: /Save Offline/i }));
    expect(refreshMetadataIndex).toHaveBeenCalledTimes(1);

    rerender(
      <OfflineContext.Provider
        value={makeOfflineContext({
          refreshMetadataIndex,
          isItemSaved: () => true,
        })}
      >
        <OfflineSaveButton entityType="concept" slug="tls-handshake" onSave={onSave} />
      </OfflineContext.Provider>
    );

    await user.click(screen.getByRole("button", { name: /Saved Offline/i }));
    expect(removeSpy).toHaveBeenCalledWith("concept", "tls-handshake");
  });

  it("reads cached Concept offline, navigates to another cached sub-concept, and handles uncached routes", async () => {
    const user = userEvent.setup();
    const getConceptSpy = vi
      .spyOn(offlineContentService, "getSavedConceptOffline")
      .mockImplementation((slug: string) => {
        if (slug === "tls-handshake") {
          return Promise.resolve(makeCachedConceptRecord("tls-handshake", "TLS 1.3 Handshake"));
        }
        if (slug === "tls-key-schedule") {
          return Promise.resolve(
            makeCachedConceptRecord("tls-key-schedule", "TLS 1.3 Key Schedule")
          );
        }
        return Promise.resolve(null);
      });

    renderWithProviders(
      <Routes>
        <Route path="/concepts/:conceptSlug" element={<ConceptDetailPage />} />
      </Routes>,
      makeOfflineContext({
        isOnline: false,
        savedItems: [
          makeSampleMetadata(),
          makeSampleMetadata({
            key: "concept:tls-key-schedule",
            slug: "tls-key-schedule",
            title: "TLS 1.3 Key Schedule",
            route: "/concepts/tls-key-schedule",
          }),
        ],
      }),
      ["/concepts/tls-handshake"]
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "TLS 1.3 Handshake" })
    ).toBeInTheDocument();
    expect(screen.getByText(/Viewing Offline Cached Copy/i)).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: /TLS 1\.3 Key Schedule/i }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "TLS 1.3 Key Schedule" })
    ).toBeInTheDocument();

    getConceptSpy.mockResolvedValue(null);
    renderWithProviders(
      <Routes>
        <Route path="/concepts/:conceptSlug" element={<ConceptDetailPage />} />
      </Routes>,
      makeOfflineContext({ isOnline: false }),
      ["/concepts/not-cached"]
    );
    expect(await screen.findByText(/not-cached is not available offline/i)).toBeInTheDocument();
  });

  it("manages saved items on /offline page (filter, freshness check, remove, clear all)", async () => {
    const user = userEvent.setup();
    const refreshMetadataIndex = vi.fn(() => Promise.resolve());
    const removeSpy = vi
      .spyOn(offlineContentService, "removeSavedOfflineItem")
      .mockResolvedValue(undefined);
    const clearSpy = vi
      .spyOn(offlineContentService, "clearAllOfflineData")
      .mockResolvedValue(undefined);
    vi.spyOn(offlineContentService, "loadOfflinePreferences").mockResolvedValue({
      key: "user_preferences",
      freshnessWarningDays: 7,
      showOfflineHints: true,
      updatedAt: "2026-12-04T00:00:00Z",
    });
    const syncSpy = vi
      .spyOn(offlineContentService, "checkAndSyncSavedItem")
      .mockResolvedValue(makeSampleMetadata({ syncStatus: "stale" }));

    const savedItems: OfflineContentMetadataRecord[] = [
      makeSampleMetadata(),
      makeSampleMetadata({
        key: "resource:owasp-cheatsheet",
        entityType: "resource",
        slug: "owasp-cheatsheet",
        title: "OWASP Cheat Sheet Series",
        route: "/resources/owasp-cheatsheet",
        estimatedBytes: 2048,
      }),
    ];

    renderWithProviders(
      <OfflineLibraryPage />,
      makeOfflineContext({
        isOnline: true,
        canInstallApp: true,
        savedItems,
        storageEstimate: {
          itemCount: 2,
          estimatedCachedBytes: 6144,
          browserUsageBytes: 12000,
          browserQuotaBytes: 1000000,
        },
        refreshMetadataIndex,
      })
    );

    expect(screen.getByRole("button", { name: /Install CyberNexus App/i })).toBeInTheDocument();
    expect(screen.getByText("TLS 1.3 Handshake")).toBeInTheDocument();
    expect(screen.getByText("OWASP Cheat Sheet Series")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /Resources \(1\)/i }));
    expect(screen.queryByText("TLS 1.3 Handshake")).not.toBeInTheDocument();
    expect(screen.getByText("OWASP Cheat Sheet Series")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /All \(2\)/i }));

    await user.click(screen.getByRole("button", { name: /Check Freshness/i }));
    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalledTimes(2);
    });
    expect(await screen.findByText(/Checked 2 items/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Remove TLS 1\.3 Handshake from offline cache/i })
    );
    expect(removeSpy).toHaveBeenCalledWith("concept", "tls-handshake");

    await user.click(screen.getByRole("button", { name: /Clear Cache/i }));
    await user.click(screen.getByRole("button", { name: /Confirm Clear All/i }));
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it("displays network-requirement warning on SearchPage when offline", () => {
    renderWithProviders(<SearchPage />, makeOfflineContext({ isOnline: false }), ["/search"]);

    expect(
      screen.getByText(/Live Database Search requires an active network connection/i)
    ).toBeInTheDocument();

    fireEvent.submit(screen.getByRole("search"));
  });
});

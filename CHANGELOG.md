# CyberNexus Development Changelog

Chronological record of project documentation, decisions, releases, and implementation status.
This file follows the changelog format defined in `DOCS/CHANGELOG.docx` (preserved untouched as the initial documentation baseline; Markdown working copy at `docs/reference/CHANGELOG.md`).

> **Status rule:** A document being drafted or approved does not mean its described software has been implemented. Entries below distinguish documentation baselines from verified implemented work.

---

## 2026-12-13 - Milestone M12 (M12.1–M12.3): Initial Knowledge and Resource Population Complete

### Added

- Implemented modular version-controlled knowledge dataset infrastructure under `data/knowledge/v1/` (`manifest.json`, 30 domain concept shards in `concepts/`, 3 DAG relationship shards in `relationships/`, 3 curated resource shards in `resources/`, and `verifications/verified-ledger.json`) plus Zod/DAG offline validator, live SSRF-safe URL verifier, and authenticated idempotent CLI importer under `scripts/knowledge/`.
- Populated all **30 existing SRS knowledge domains** sequentially across `M12.1` (Pilot Core), `M12.2` (Core Technical & Security), and `M12.3` (Specialized & Frontier) with:
  - **1,318 published canonical concepts** (`306` main concepts + `1,012` nested sub-concepts, max hierarchy depth `3`), **`2,069` cross-domain memberships**, and **`1,399` concept aliases** (`Privacy Engineering` preserved as canonical root concept `CNX:GRC:PRIV-ENG` under `CONF-015`).
  - **365 typed DAG relationships** (`prerequisite`, `depends_on`, `related_to`, `part_of`, `implements`, `alternative_to`, `extends`) verified acyclic across both `prerequisite` and `depends_on`.
  - **340 curated learning resources** and **`553` concept-resource links**: **`327` live-verified (`HTTP 200`, `outcome=ok`)** exposed via public discovery and search, and **`13` bot-challenged/unreachable endpoints conservatively recorded as `needs_review`** (hidden from `anon` and `learner` callers via RLS).
- Added search scalability and safeupdate migrations:
  - `supabase/migrations/20261213000100_safeupdate_search_rebuild.sql` (`DELETE FROM public.search_documents WHERE TRUE;` compatibility for `pg_safeupdate`).
  - `supabase/migrations/20261213000200_search_rebuild_timeout.sql` and `supabase/migrations/20261213000300_fast_batch_search_rebuild.sql` upgrading `private.rebuild_all_search_documents_internal()` to set-based `INSERT ... SELECT` + bulk `search_document_domains` projection (`1,675` documents rebuilt in `2.63s` over live PostgREST).
- Added M12 unit tests (`tests/unit/dataset-tooling.test.ts`, `tests/unit/scalability-and-overview.test.tsx`).

### Changed

- Remediated frontend scalability bottlenecks across `src/modules/knowledge/services/knowledgeService.ts` (paginated >1,000-row lookups and chunked `.in(...)` queries), `src/modules/resources/services/resourceService.ts` (paginated admin resource directory), `src/modules/knowledge/components/ConceptTree.tsx` (collapsed deep nested trees by default), and `src/modules/knowledge/pages/HomeOverviewPage.tsx` (real database-backed catalogue overview metrics).
- Fixed `requireClient()` dependency-injection fallback in `src/modules/auth/services/authService.ts` so injected unconfigured providers throw `SupabaseConfigurationError` rather than falling back to `.env.local` credentials.
- Isolated M12 corpus collisions in `supabase/tests/administration_and_ingestion.test.sql` and `supabase/tests/unified_search_discovery.test.sql` using distinct fixture identifiers while preserving all security/RLS assertions.
- Cleaned concatenated secret suffix out of local `.env.local`, rebuilt `dist/`, regenerated `src/lib/supabase/database.types.ts`, and updated `docs/DECISIONS.md` (`CONF-015`, `DD-16`), `docs/reference/ROADMAP.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/TRACEABILITY.md`, `docs/IMPLEMENTATION_STATUS.md`, and `README.md`.

### Verified

- Verified `npm run dataset:validate` (`0` errors, `0` warnings), live outbound URL check (`327` verified, `13` `needs_review`), clean `npm run db:reset` -> empty-DB full import (`1,318` concepts, `365` rels, `340` resources, `0` rejected) -> repeat idempotency (`created=0, updated=0, rejected=0`), `npm run db:test` (`Files=7, Tests=272, PASS`), `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` (`26 files, 145 tests passed`), `npm run build`, and Playwright E2E (`20 passed (6.7s), 0 skipped`).

---

## 2026-12-13 - Milestone M12 / Phase 13 (4.12) Task 1: Knowledge & Resource Population Strategy

### Documented & Proposed (No Bulk Data Inserted)

- Created [docs/CONTENT_POPULATION_PLAN.md](file:///c:/Users/mukul/Desktop/Mukul%20Yadav/Projects/CyberNexus/docs/CONTENT_POPULATION_PLAN.md) covering database schema and trigger invariants, 30-domain taxonomy reconciliation, recursive concept architecture (`canonical_id`, cross-domain memberships, typed acyclic relationships, structured revisions), external resource categorization and 4-gate verification workflow, content volume evaluation (`M12.1` -> `M12.2` -> `M12.3`), modular JSON dataset structure (`data/knowledge/v1/` + `scripts/knowledge/`), idempotent authenticated CLI import workflow, validation/QA checks, and frontend scaling findings (`api.max_rows = 1000` limits in `listAllConcepts`/`listAdminResources`, unchunked domain `.in(...)` lookups, `ConceptTree` default expand depth, and static landing copy on `HomeOverviewPage`).
- Recorded conflict/design entries `CONF-015` and `DD-16` in `docs/DECISIONS.md` (`Privacy Engineering` root-concept placement vs. 30 seeded SRS domains, modular JSON + CLI RPC architecture over SQL monolith/250-row UI batches, separate concept `'research'` vs. resource `'expert'` difficulty validation).
- Assigned Milestone `M12` / Coding Phase `13 (4.12)` in `docs/reference/ROADMAP.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/TRACEABILITY.md`, and `docs/IMPLEMENTATION_STATUS.md`.

---

## 2026-12-05 - Roadmap Phase 12: Security, Testing and Release

### Added

- Created hardening migration `supabase/migrations/20261205000100_phase12_security_hardening.sql` tightening `private.is_safe_external_url` against shorthand dotted IPv4, mixed-radix hex/octal octets, leading-zero expanded IPv6 loopbacks, multicast/NAT64/6to4/documentation IPv6 ranges, authority backslashes, and metadata aliases, and revoking default `PUBLIC` execute privileges on `public.get_concept_ancestors` and `public.resolve_concept_by_alias`.
- Created 30-assertion pgTAP security suite `supabase/tests/phase12_security_audit.test.sql`, unit security regression suite `tests/unit/phase12-security-and-ssrf.test.ts`, and Chromium WCAG accessibility suite `tests/e2e/accessibility.spec.ts`.
- Created Cloudflare Pages HTTP security & cache configuration `public/_headers` (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `/sw.js` `no-cache`, `/assets/*` immutable caching).
- Created Phase 12 engineering reports and release governance artifacts: `docs/SECURITY_AUDIT.md`, `docs/PERFORMANCE_REPORT.md`, `docs/ACCESSIBILITY_REPORT.md`, `docs/BACKUP_AND_RECOVERY.md`, `docs/DEPLOYMENT_GUIDE.md`, and `docs/RELEASE_CHECKLIST.md`.

### Changed

- Synchronized frontend SSRF checks in `src/modules/resources/utilities/urlSecurity.ts` with hardened SQL logic and blocked embedded URL credentials / backslashes in `src/shared/components/safe-markdown-view.tsx`.
- Fixed WCAG 2.2 heading hierarchy across routes by defaulting `CardTitle` (`src/shared/components/ui/card.tsx`) to `h2` (with optional `as?: "h2" | "h3" | "h4"`) and adding semantic section structure in `src/modules/knowledge/pages/HomeOverviewPage.tsx`.
- Configured acyclic vendor chunking (`vendor-supabase`, `vendor-zod`, `vendor-icons`) in `vite.config.ts` reducing the main entry JS bundle cleanly without circular chunk errors.
- Updated `tests/e2e/auth.spec.ts`, `tests/e2e/learning.spec.ts`, `tests/e2e/ingestion.spec.ts`, and `tests/e2e/offline.spec.ts` to await post-login navigation and `navigator.serviceWorker.ready` deterministically under live local Supabase and Chromium offline runs.
- Updated `docs/DECISIONS.md` (`DD-15`), `docs/reference/ROADMAP.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/TRACEABILITY.md`, and `docs/IMPLEMENTATION_STATUS.md`.

### Verified & Limitations

- Verified `npm run db:reset`, `npm run db:test` (7 files, 272/272 pgTAP assertions), `npm audit` (0 vulnerabilities), Chromium Accessibility + Live-Supabase E2E (20/20 passed, 0 skipped), `pg_dump`/`pg_restore` isolated database recovery drill (`0.17s` dump / `8.06s` restore, 0 errors), and Release 0.1 Gate status: **READY WITH DOCUMENTED LIMITATIONS** (external Cloudflare Pages & hosted Supabase deployment not yet executed).

---

## 2026-12-05 - Roadmap Phase 11: Offline Support

### Added

- Implemented installable PWA foundation: updated `public/manifest.webmanifest` (`id`, `start_url`, `scope`, `display: "standalone"`, `categories`, PNG/SVG icons), generated PNG app icons (`public/icons/icon-192.png`, `public/icons/icon-512.png`), created standalone network-error shell fallback (`public/offline-fallback.html` named cleanly to prevent `/offline` SPA clean-URL routing conflicts), and created versioned Service Worker (`public/sw.js` with `cybernexus-static-v1` / `cybernexus-assets-v1`, `SKIP_WAITING`, `CLEAR_RUNTIME_CACHES`, strict bypass of non-`GET`, cross-origin, `Authorization`, `/admin`, and Supabase `/rest/v1/`, `/auth/v1/`, `/storage/v1/`, `/functions/v1/` requests).
- Implemented `src/modules/offline/` (`offline.types.ts`, `offline.schemas.ts`, `offlineDb.ts`, `offlineContentService.ts`, `pwaManager.ts`, `OfflineContext.ts`, `OfflineProvider.tsx`, `useOffline.ts`, `OfflineStatusBanner.tsx`, `OfflineSaveButton.tsx`, `OfflineLibraryPage.tsx`):
  - Framework-independent IndexedDB schema (`cybernexus_offline` v1 with stores `offline_content`, `offline_content_metadata`, `offline_preferences`, `sync_metadata`) supporting explicit upgrades, storage estimation, `OfflineStorageError` quota/IO/corruption classification, and fail-closed Zod filtering stripping drafts, unpublished concepts/revisions, unverified resources, and unsafe URLs.
  - Controlled freshness synchronization checking cached published Concepts, Domains, and Verified Resources against live Supabase metadata (`synchronized`, `stale`, `pending`, `unavailable`) with selective re-download and configurable age thresholds, without speculative offline writes or multi-device outbox queues.
- Added comprehensive Phase 11 tests: `tests/unit/offline-storage-and-sync.test.ts` (6 tests), `tests/components/offline-pages.test.tsx` (5 tests), `tests/components/offline-auth-isolation.test.tsx` (1 test), and `tests/e2e/offline.spec.ts` (2 Chromium Playwright E2E specs verifying live SW registration, manifest, `/offline`, and `context.setOffline(true)` IndexedDB concept reading).
- Created `docs/OFFLINE_ARCHITECTURE.md`.

### Changed

- Wired `<OfflineProvider>` in `src/app/providers/AppProviders.tsx`, `/offline` (`ROUTES.OFFLINE`) in `src/app/router/routes.tsx`, `src/shared/constants/navigation.ts`, `src/shared/utilities/navigation.ts`, and integrated `<ConnectivityStatusPill />`, `"Offline Library"` links, and `<AppUpdateNoticeBar />` inside `src/app/layouts/AppShell.tsx`.
- Enhanced `AuthProvider.tsx` (`signOut` and cross-user switch) to clear `QueryClient` runtime queries and invoke `clearServiceWorkerRuntimeCache()` so one session's private queries never leak across accounts.
- Integrated IndexedDB offline fallback reading, `<OfflineSaveButton />`, `<OfflineSnapshotBanner />`, and `<OfflineUnavailableCard />` across `ConceptDetailPage.tsx`, `DomainDetailPage.tsx`, `ResourceDetailPage.tsx`, `ConceptResourcesSection.tsx`, and `DomainResourcesSection.tsx`.
- Added `<NetworkRequirementNotice />` indicators across `/search` (`SearchPage.tsx`), `AuthCardLayout.tsx`, Public DNS-over-HTTPS (`DnsLookupTool` in `NetworkingUtilities.tsx`), and external resource links (`ResourceDetailPage.tsx`).
- Updated `vitest.config.ts` (`maxWorkers: 4`), `docs/DECISIONS.md` (`CONF-014`, `DD-09`, `DD-14`), `docs/reference/ROADMAP.md` (marking M10 deferred and M11 offline support implemented), `docs/IMPLEMENTATION_PLAN.md`, `docs/TRACEABILITY.md`, and `docs/IMPLEMENTATION_STATUS.md`.

### Deferred

- Roadmap Phase 10 / M10 (AI Integration) remains deferred per phase sequencing.
- Complex offline write queues, multi-device conflict resolution, collaborative editing, and public multi-user expansion remain deferred.

---

## 2026-12-04 - Roadmap Phase 9: Practical Toolkit

### Added

- Implemented `src/modules/toolkit/` providing **20 browser-local cybersecurity utilities** (`subnet-calculator`, `ip-converter`, `port-reference`, `dns-lookup`, `http-header-analyzer`, `jwt-decoder`, `url-encoder`, `html-encoder`, `http-request-builder`, `json-formatter`, `regex-tester`, `hash-generator`, `base64-codec`, `hmac-generator`, `encryption-playground`, `linux-command-reference`, `ascii-converter`, `file-signature-analyzer`, `password-entropy-estimator`, `pcap-metadata-analyzer`).
- Implemented curated **External Cybersecurity Tools Directory** (`externalToolsCatalog.ts`) covering **26 external tools** across Web & Application Security, Network Analysis, Reverse Engineering & Digital Forensics, Malware Analysis, Cloud & Container Security, Active Directory & Identity Security, and Cryptography, each with verified official website/documentation links, OS support, installation guidance, usage examples, configuration notes, limitations, and explicit non-execution notices.
- Created reusable toolkit UI components (`ToolkitBadges.tsx`, `ToolCard.tsx`, `CopyTextButton.tsx`, `RelatedKnowledgePanel.tsx`, `UtilityPanelLayout.tsx`, `UtilityWorkbench.tsx`, and categorized utility workbenches) and pages (`ToolkitPage.tsx`, `UtilityDetailPage.tsx`, `ExternalToolDetailPage.tsx`).
- Added unit, component, and Playwright E2E suites (`tests/unit/toolkit-utilities-and-catalog.test.ts`, `tests/components/toolkit-pages.test.tsx`, `tests/e2e/toolkit.spec.ts`).
- Created `docs/TOOLKIT_ARCHITECTURE.md`.

### Changed

- Wired `/tools`, `/tools/utilities/:utilitySlug`, and `/tools/directory/:toolSlug` in `src/app/router/routes.tsx`, `ROUTES`, `NAV_ITEMS` (`stage: "foundation"`, `plannedPhase: "Phase 9"`), `PLATFORM_MODULES`, and `buildBreadcrumbs` (`src/shared/utilities/navigation.ts`); removed obsolete `src/modules/toolkit/pages/ToolkitPlaceholderPage.tsx`.
- Integrated instant toolkit catalog matching cleanly into global search (`src/modules/search/pages/SearchPage.tsx`) alongside existing published-concept/verified-resource discovery.
- Updated `docs/DECISIONS.md` (`CONF-013`, `DD-13`), `docs/IMPLEMENTATION_PLAN.md`, `docs/TRACEABILITY.md`, and `docs/IMPLEMENTATION_STATUS.md`.

### Deferred

- Database-backed dynamic `tool_catalog` CRUD (`CONF-013`), unrestricted server-side scanning/execution (`SYSTEM_DESIGN.md` §16.3), and offline breach-corpus API password checking remain intentionally excluded.

---

## 2026-12-04 - Roadmap Phase 8: Administration and Ingestion

### Added

- Created migration `supabase/migrations/20261204000300_administration_and_ingestion.sql` implementing:
  - Administrator-only staged ingestion tables `public.ingestion_jobs`, `public.ingestion_items`, and append-only `public.ingestion_job_events` with `private.enforce_ingestion_item_guards()` and `private.protect_ingestion_events()` triggers.
  - Staged lifecycle workflow (`submitted -> validating -> awaiting_review -> approved / rejected -> published / failed`) enforcing strict human approval prior to canonical concept or resource creation and preventing auto-publication.
  - Duplicate precheck & enforcement helper (`private.find_item_duplicate_candidates`, `public.check_ingestion_duplicates`) across canonical `concepts`, `concept_aliases`, `resources` (`canonical_url`, `slug`, `normalized_doi`, `normalized_isbn`, `normalized_repo_key`, `title`), and earlier rows within the same batch.
  - Transactional RPCs (`submit_ingestion_job`, `review_ingestion_items`, `publish_ingestion_items`, `get_admin_activity_summary`) with per-row validation error isolation, per-item subtransaction failure isolation for `partial_success` batches, SSRF URL rejection (`private.is_safe_external_url`), canonical Phase 4.3/4.4 creation & Phase 4.5 synchronous search indexing, and `audit_events` logging.
- Added 41-assertion pgTAP suite `supabase/tests/administration_and_ingestion.test.sql` and regenerated `src/lib/supabase/database.types.ts` + exported typed rows in `src/lib/supabase/types.ts` and `src/lib/supabase/index.ts`.
- Implemented `src/modules/ingestion/` (`ingestion.types.ts`, `ingestion.schemas.ts`, `fileParsers.ts`, `duplicateDetector.ts`, `ingestionService.ts`, `useIngestionQueries.ts`, `IngestionStatusBadges.tsx`, `BatchImportWorkspace.tsx`, `ControlledUrlSubmissionForm.tsx`, `IngestionReviewQueue.tsx`, `IngestionAdminPanel.tsx`).
- Added unit, component, and Playwright E2E tests (`tests/unit/ingestion-parsers-and-schemas.test.ts`, `tests/components/ingestion-admin.test.tsx`, `tests/e2e/ingestion.spec.ts`).
- Created `docs/INGESTION_ARCHITECTURE.md`.

### Changed

- Extended `/admin` (`src/modules/admin/pages/AdminDashboardPage.tsx`) with `<AdminActivitySummaryBar />` and the `"Ingestion & Staging"` tab (`<IngestionAdminPanel />`), preserving all existing domain, concept, resource, governance, search index, and audit log tabs cleanly without duplication.
- Updated `PLATFORM_MODULES` in `src/shared/constants/navigation.ts`, `docs/DECISIONS.md` (`CONF-012`, `DD-06 / ARCH-04`), `docs/IMPLEMENTATION_PLAN.md`, `docs/TRACEABILITY.md`, and `docs/IMPLEMENTATION_STATUS.md`.

### Deferred

- Hosted/local AI provider generation adapters (Phase 4.10), binary/PDF `ingestion_artifacts` object-storage extraction (`ARCH-04`), automated background link probing/crawling, and multi-role `editor`/`reviewer` split (`CONF-002`) remain excluded.

---

## 2026-12-04 - Phase 4.6: Personal Learning Workspace

### Added

- Created migration `supabase/migrations/20261204000200_personal_learning_workspace.sql` implementing:
  - Profile IANA timezone guard (`private.validate_profile_timezone()` checking `pg_catalog.pg_timezone_names`) and `private.get_caller_timezone()`.
  - 9 user-private tables: `public.learning_plans`, `public.learning_targets` (`UNIQUE (plan_id, concept_id)` + `reorder_learning_targets`), `public.user_progress`, `public.learning_estimates`, `public.study_sessions` (positive `1..720` minute cap, start/end interval parity, cross-plan overlap guard), `public.active_study_timers` (`PRIMARY KEY (user_id)` single concurrent timer), `public.learning_goals` (weekly/monthly goals across `study_time`, `concept_completion`, `study_days`, `plan_completion`), `public.user_notes` (single optional linked entity + normalized lowercase tags), and `public.bookmarks` (`UNIQUE (user_id, entity_type, entity_id)`).
  - Strictly `SECURITY INVOKER` (`SET search_path = ''`, caller-scoped) RPCs: `get_learning_dashboard_summary`, `list_learning_plan_summaries`, `list_plan_targets_detailed`, `check_concept_prerequisites`, `reorder_learning_targets`, `evaluate_learning_goals`, and `list_user_bookmarks`.
  - Strict owner-only RLS policies (`REVOKE ALL FROM PUBLIC, anon, authenticated; GRANT ... TO authenticated`) without implicit admin bypass for private notes or study sessions.
- Added 44-assertion pgTAP suite `supabase/tests/personal_learning_workspace.test.sql` and regenerated formatted `src/lib/supabase/database.types.ts` + typed helpers in `src/lib/supabase/types.ts` and `src/lib/supabase/index.ts`.
- Implemented `src/modules/learning/` (`learning.types.ts`, `learning.schemas.ts`, `learningCalculations.ts`, `learningService.ts`, `useLearningQueries.ts`, `LearningSubnav.tsx`, `StudyCharts.tsx`, `ForecastSummaryCard.tsx`, `ConceptSearchPicker.tsx`, `StudySessionForm.tsx`, `BookmarkControlButton.tsx`, `AddConceptToPlanButton.tsx`, `LearningDashboardPage.tsx`, `LearningPlansPage.tsx`, `LearningPlanDetailPage.tsx`, `StudySessionsPage.tsx`, `LearningGoalsPage.tsx`, `LearningNotesPage.tsx`, `LearningBookmarksPage.tsx`).
- Added unit, component, and Playwright E2E tests (`tests/unit/learning-calculations-and-schemas.test.ts`, `tests/components/learning-pages.test.tsx`, `tests/e2e/learning.spec.ts`).
- Created architecture reference `docs/LEARNING_ARCHITECTURE.md`.

### Changed

- Wired `/learning`, `/learning/plans`, `/learning/plans/:planId`, `/learning/sessions`, `/learning/goals`, `/learning/notes`, and `/learning/bookmarks` under `<RequireAuth>` in `src/app/router/routes.tsx`, `ROUTES`, `NAV_ITEMS` (`stage: "foundation"`), and `buildBreadcrumbs` (`src/shared/utilities/navigation.ts`).
- Integrated `BookmarkControlButton` into `DomainDetailPage.tsx`, `ConceptDetailPage.tsx`, and `ResourceDetailPage.tsx`, and `AddConceptToPlanButton` into `ConceptDetailPage.tsx`.
- Removed obsolete `src/modules/learning/pages/LearningPlaceholderPage.tsx`.
- Updated `docs/DECISIONS.md` (`CONF-010`, `CONF-011`, `DD-12`), `docs/IMPLEMENTATION_PLAN.md`, `docs/TRACEABILITY.md`, and `docs/IMPLEMENTATION_STATUS.md`.

### Deferred

- AI-assisted study plan generation/recommendations (Phase 4.10), curated public `learning_paths` & interactive React Flow graph (Phase 4.9), practical cybersecurity toolkit utilities (Phase 4.7), external calendar sync, and offline PWA sync (Phase 4.11) remain excluded.

### Evidence / Limitations

- `npm run db:reset`, `npm run db:test` (201/201 pgTAP assertions across 5 files), and `npm run db:types` passed against the local Supabase Docker stack.
- `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` (99/99 tests across 16 files), `npm run build`, and Playwright UI E2E (11 passed, 3 live-DB checks skipped without `.env.local` and credentials) passed.

---

## 2026-12-04 - Phase 4.5: Unified Search and Discovery

### Added

- Created migration `supabase/migrations/20261204000100_unified_search_discovery.sql` implementing:
  - Installed `extensions.pg_trgm` (`v1.6`) alongside `public.search_ranking_config`, rebuildable `public.search_documents`, and normalised `public.search_document_domains` (`CONF-005`).
  - Weighted `TSVECTOR` generation (`private.build_search_vector`) pairing `'simple'` (technical terms/IDs/aliases) and `'english'` stemming across weights `A`–`D`, Markdown stripping (`private.strip_markdown_for_search`), and safe highlight text sanitization (`private.sanitize_search_text`).
  - GIN FTS, trigram (`gin_trgm_ops`), `text_pattern_ops`, exact lookup, and filtered composite indexes.
  - Synchronous `AFTER INSERT OR UPDATE OR DELETE` refresh triggers across `domains`, `concepts`, `concept_domain_memberships`, `concept_aliases`, `resources`, and `concept_resources`.
  - Visibility-enforced RPCs `public.search_knowledge(...)`, `public.suggest_knowledge(...)`, and admin-only `public.rebuild_search_documents()`, with strict table `REVOKE ALL` grants.
- Added 38-assertion pgTAP suite `supabase/tests/unified_search_discovery.test.sql` and regenerated formatted `src/lib/supabase/database.types.ts` + typed helpers in `src/lib/supabase/types.ts` and `src/lib/supabase/index.ts`.
- Implemented `src/modules/search/` (`search.types.ts`, `search.schemas.ts`, `recentSearches.ts`, `snippetParser.ts`, `postgresSearchProvider.ts`, `searchService.ts`, `useSearchQueries.ts`, `HighlightedSnippet.tsx`, `SearchResultCard.tsx`, `GlobalSearchInput.tsx`, `SearchPage.tsx`).
- Implemented `SearchIndexAdminPanel.tsx` in `src/modules/admin/components/` and integrated it into `AdminDashboardPage.tsx` (`Search Index` tab).
- Added unit, component, and Playwright E2E tests (`tests/unit/search-schemas-and-provider.test.ts`, `tests/components/search-pages.test.tsx`, `tests/e2e/search.spec.ts`).
- Created search design & benchmark documentation `docs/SEARCH_ARCHITECTURE.md`.

### Changed

- Wired `<SearchPage />` on `/search` in `src/app/router/routes.tsx`, replaced the header search placeholder button in `src/app/layouts/AppShell.tsx` with `<GlobalSearchInput />`, and promoted the `search` entry in `src/shared/constants/navigation.ts` (`NAV_ITEMS`) to `stage: "foundation"`.
- Removed obsolete `src/modules/search/pages/SearchPlaceholderPage.tsx`.
- Updated `docs/DECISIONS.md` (`CONF-005`, `DD-04`, `DD-08`), `docs/IMPLEMENTATION_PLAN.md`, `docs/TRACEABILITY.md`, and `docs/IMPLEMENTATION_STATUS.md`.

### Deferred

- Semantic/vector retrieval, AI-assisted search (Phase 4.10), external search backends behind `SearchProvider`, and future entity types (toolkit utilities, curated learning paths, ingestion pipelines) remain out of scope for Phase 4.5.

### Evidence / Limitations

- `npm run db:reset`, `npm run db:test` (157/157 pgTAP assertions across 4 files), and `npm run db:types` passed against the local Supabase Docker stack.
- Verified 10,030-document `EXPLAIN (ANALYZE, BUFFERS)` performance inside a rolled-back transaction (`10.2 ms` autocomplete, `23.3–36.2 ms` typo/CVE/specific FTS queries, `109.3 ms` broad match across 10k rows, and `BitmapOr` GIN/trigram index scan path).
- `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` (89/89 tests across 14 files), `npm run build`, and Playwright UI E2E (10 passed, 2 live-DB checks skipped without `.env.local`) passed.

---

## 2026-12-03 - Phase 4.4: Resource Management

### Added

- Created migration `supabase/migrations/20261203000300_resource_management.sql` implementing:
  - Extensible `public.resource_categories` seeded with 15 categories (`official_documentation`, `book`, `research_paper`, `online_course`, `video_lecture`, `article_blog`, `tutorial`, `interactive_lab`, `repository`, `tool_reference`, `standard_specification`, `rfc_document`, `cve_reference`, `security_advisory`, `other`).
  - Canonical `public.resources`, append-only `public.resource_revisions`, many-to-many `public.concept_resources`, and append-only `public.resource_verifications`.
  - SSRF external URL checks (`private.is_safe_external_url`), conservative canonical URL normalization (`private.normalize_canonical_url`), normalized DOI/ISBN/repository uniqueness & duplicate review (`find_resource_duplicate_candidates`, `log_resource_duplicate_resolution`), default `unverified` creation invariant, URL-change `verified -> needs_review` invalidation, and least-privilege RLS policies + `public.audit_events` logging.
- Added 48-assertion pgTAP suite `supabase/tests/resource_management.test.sql` and regenerated formatted `src/lib/supabase/database.types.ts` + typed helpers in `src/lib/supabase/types.ts`.
- Implemented `src/modules/resources/` (`urlSecurity.ts`, `resource.schemas.ts`, `resource.types.ts`, `resourceService.ts`, `useResourceQueries.ts`, `ResourceBadges.tsx`, `ResourceCard.tsx`, `ResourceTypeMetadataView.tsx`, `ConceptResourcesSection.tsx`, `DomainResourcesSection.tsx`, `ResourcesPage.tsx`, `ResourceDetailPage.tsx`).
- Implemented `ResourceEditorForm.tsx` and `ResourceAdminPanel.tsx` in `src/modules/admin/components/`, integrated into `AdminDashboardPage.tsx` (`Resources & Verification` tab).
- Added unit, component, and Playwright E2E tests (`tests/unit/resource-schemas-and-url.test.ts`, `tests/components/resources-pages.test.tsx`, `tests/e2e/resources.spec.ts`, updated `tests/unit/navigation.test.ts`).
- Created architectural & security reference `docs/RESOURCE_MANAGEMENT.md`.

### Changed

- Wired `/resources` (`ResourcesPage`) and `/resources/:resourceSlug` (`ResourceDetailPage`) in `src/app/router/routes.tsx`, `ROUTES`, `NAV_ITEMS`, and `buildBreadcrumbs`, and integrated verified resource sections into `ConceptDetailPage.tsx` and `DomainDetailPage.tsx`.
- Removed obsolete `src/modules/resources/pages/ResourcesPlaceholderPage.tsx`.
- Updated `docs/DECISIONS.md` (`DD-05`, `DD-06`, `DD-10`, `DD-11`), `docs/TRACEABILITY.md`, `docs/IMPLEMENTATION_PLAN.md`, and `docs/IMPLEMENTATION_STATUS.md`.

### Deferred

- Automated background HTTP link probing (SSRF DNS revalidation + redirect inspection + timeouts) and bulk/URL `ingestion_jobs` remain deferred; Phase 4.4 uses manual administrator verification.

### Evidence / Limitations

- `npm run db:reset`, `npm run db:test` (119/119 pgTAP assertions across 3 files), and `npm run db:types` passed against the local Supabase Docker stack.
- `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` (75/75 tests across 12 files), `npm run build`, and Playwright UI E2E (9 passed, 1 live-DB test skipped without `.env.local`) passed.

---

## 2026-12-03 - Phase 4.3: Knowledge Core and Content Governance

### Added

- Created migration `supabase/migrations/20261203000200_knowledge_core_governance.sql` implementing:
  - Extensible `public.domains` seeded with all 30 SRS v1.0 cybersecurity and technology domains (`draft`, `published`, `archived`).
  - Recursive unlimited-depth `public.concepts` with hierarchy cycle prevention (`private.prevent_concept_hierarchy_cycle`), `public.concept_domain_memberships` (with automatic primary-domain trigger sync), `public.concept_aliases`, and `public.concept_relationships` (self-edge, duplicate, and `prerequisite`/`depends_on` cycle prevention).
  - Immutable `public.concept_revisions` and `public.revision_workflow_events`, workflow state enforcement triggers, transactional RPCs (`create_concept_revision`, `transition_revision_status`, `publish_concept_revision`, `rollback_concept_revision`, `get_concept_ancestors`, `resolve_concept_by_alias`), audit triggers into `public.audit_events`, and strict RLS policies.
- Added 44-assertion pgTAP suite `supabase/tests/knowledge_core_governance.test.sql` and regenerated formatted `src/lib/supabase/database.types.ts` + typed row helpers in `src/lib/supabase/types.ts`.
- Added shared utilities and XSS-safe Markdown rendering (`src/shared/utilities/slug.ts`, `src/shared/components/safe-markdown-view.tsx`).
- Implemented `src/modules/knowledge/` (`knowledge.schemas.ts`, `knowledge.types.ts`, `knowledgeService.ts`, `useKnowledgeQueries.ts`, `ConceptTree.tsx`, `ConceptRelationshipsPanel.tsx`, `ExplorePage.tsx`, `DomainDetailPage.tsx`, `ConceptDetailPage.tsx`).
- Implemented `src/modules/content/` (`content.schemas.ts`, `content.types.ts`, `contentService.ts`, `useContentQueries.ts`, `RevisionDiffViewer.tsx`, `RevisionEditorForm.tsx`, `RevisionHistoryPanel.tsx`).
- Implemented `src/modules/admin/` (`adminAuditService.ts`, `useAuditLogQuery.ts`, `DomainAdminPanel.tsx`, `ConceptAdminPanel.tsx`, `GovernanceQueuePanel.tsx`, `AuditLogPanel.tsx`, `AdminDashboardPage.tsx`).
- Added unit, component, and Playwright E2E tests (`tests/unit/knowledge-schemas-and-tree.test.ts`, `tests/unit/content-service.test.ts`, `tests/components/knowledge-pages.test.tsx`, `tests/e2e/knowledge.spec.ts`).

### Changed

- Wired `/explore` (`ExplorePage`), `/domains/:domainSlug` (`DomainDetailPage`), `/concepts/:conceptSlug` (`ConceptDetailPage`), and `/admin` (`AdminDashboardPage`) in `src/app/router/routes.tsx`, updated `ROUTES` and `buildBreadcrumbs`, and updated `HomeOverviewPage.tsx`.
- Removed obsolete `src/modules/knowledge/pages/ExplorePlaceholderPage.tsx` and `src/modules/admin/pages/AdminPlaceholderPage.tsx`.
- Updated `docs/DECISIONS.md` (`CONF-002`, `CONF-006`, `DD-01`, `DD-02`, `DD-03`, `DD-10`), `docs/TRACEABILITY.md`, `docs/IMPLEMENTATION_PLAN.md`, and `docs/IMPLEMENTATION_STATUS.md`.

### Deferred

- Separate `editor` and `reviewer` roles remain deferred per SRS v1.0 (`CONF-002`); Phase 4.3 content governance uses `administrator` while retaining dedicated attribution columns for future separation.
- Resource repository, ingestion pipelines, full-text/trigram search projection, personal learning tracker, practical toolkit, interactive React Flow graph (Phase 4.9), AI providers, and offline sync remain out of scope until Phases 4.4+.

### Evidence / Limitations

- `npm run db:reset`, `npm run db:test` (71/71 pgTAP assertions across 2 files), and `npm run db:types` passed against the local Supabase Docker stack.
- `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` (64/64 tests across 10 files), `npm run build`, and Playwright UI E2E (7 passed, 1 live-DB test skipped without `.env.local`) passed.

---

## 2026-12-03 - Phase 4.2: Database Foundation and Authentication

### Added

- Installed `@supabase/supabase-js` (`^2.120.0`) and `supabase` CLI devDependency (`^3.5.0`), plus local database npm scripts (`supabase:start`, `supabase:stop`, `supabase:status`, `db:reset`, `db:types`, `db:test`).
- Created local Supabase project configuration (`supabase/config.jsonc` with `site_url`, redirect URLs, `minimum_password_length = 8`, `enable_confirmations = true`, and local Mailpit SMTP on port `54324`).
- Created initial database migration (`supabase/migrations/20261203000100_identity_rbac_foundation.sql`) establishing:
  - Restricted `private` schema and pinned-`search_path` functions (`private.set_updated_at`, `private.current_user_has_role`, `private.handle_new_user`, `private.audit_user_role_change`).
  - `public.profiles`, `public.roles` (seeded strictly with `learner` and `administrator` per SRS v1.0), `public.user_roles`, and `public.audit_events`.
  - Least-privilege table/column grants and baseline Row-Level Security policies across all four tables.
- Created `supabase/seed.sql` (idempotent role seeding and documented manual local administrator bootstrap SQL) and `supabase/tests/identity_rbac_rls.test.sql` (pgTAP RLS and constraint test suite).
- Separated generated Supabase types (`src/lib/supabase/database.types.ts`, regenerated via `npm run db:types` and formatted with Prettier) from domain row aliases (`src/lib/supabase/types.ts`), alongside `client.ts`, `auth.ts`, and `index.ts`.
- Implemented `src/modules/auth/` (`auth.schemas.ts`, `auth.types.ts`, `authService.ts`, `AuthContext.ts`, `AuthProvider.tsx`, `useAuth.ts`, `RequireAuth.tsx`, `RequireRole.tsx`, `AuthCardLayout.tsx`, `PasswordInput.tsx`, and pages `LoginPage`, `RegisterPage`, `ForgotPasswordPage`, `ResetPasswordPage`).
- Added routes `/register`, `/forgot-password`, and `/reset-password`, protected `/learning` with `RequireAuth`, protected `/admin` with `RequireRole("administrator")`, and connected `AppShell` header session controls to `useAuth()`.
- Added unit tests (`tests/unit/auth-schemas.test.ts`, `tests/unit/auth-service.test.ts`), component tests (`tests/components/auth-pages.test.tsx`, expanded `tests/components/app-shell-routing.test.tsx`), and Playwright E2E tests (`tests/e2e/auth.spec.ts`).

### Changed

- Updated `.env.example` and `src/shared/schemas/env.ts` / `src/app/config/env.ts` to adopt `VITE_SUPABASE_PUBLISHABLE_KEY` with Zod validation.
- Removed obsolete `src/modules/auth/pages/LoginPlaceholderPage.tsx` (replaced by `LoginPage.tsx`).
- Updated `docs/DECISIONS.md`, `docs/TRACEABILITY.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/IMPLEMENTATION_PLAN.md`, and `README.md` with Phase 4.2 decisions and local Supabase runbooks.

- Corrected `supabase/tests/identity_rbac_rls.test.sql` pgTAP plan count and expanded negative RLS/privilege assertions to 27 passing tests.
- Updated `package.json` `db:types` script to format generated types with Prettier and scoped ESLint `no-redundant-type-constituents` override to generated `src/lib/supabase/database.types.ts`.

### Deferred

- `editor` and `reviewer` roles remain deferred per SRS v1.0 (`CONF-002`).
- Knowledge hierarchy, content revisions, resource repository, ingestion, search, learning tracker, toolkit utilities, AI providers, and offline sync remain out of scope until Phases 4.3+.

### Evidence / Limitations

- `npm run db:reset`, `npm run db:test` (27/27 pgTAP assertions), and `npm run db:types` passed against the local Supabase Docker stack.
- TypeScript, ESLint, Prettier, Vitest unit/component tests (51/51), Vite production build, and non-DB Playwright E2E tests (5 passed, 1 skipped) passed.
- Live-Supabase Playwright E2E scenario (`tests/e2e/auth.spec.ts:54`) remains skipped until local `.env.local` and `E2E_LEARNER_*`/`E2E_ADMIN_*` credentials are provided.

---

## 2026-12-03 - Phase 4.1: Project Foundation and Application Bootstrap

### Added

- Created root governance rules in `AGENTS.md` covering project purpose, approved stack, module boundaries, strict TypeScript, security, secret handling, migration rules, and phase isolation.
- Created Markdown working copies of all 9 reference documents from `DOCS/*.docx` under `docs/reference/` without modifying the original `.docx` files.
- Created project tracking and governance documents: `docs/DECISIONS.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/TRACEABILITY.md`, and `README.md`.
- Configured React 19, strict TypeScript (`tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`), Vite, Tailwind CSS v4, shadcn/ui (`components.json`), Lucide React, React Router, TanStack Query (`AppProviders`), and Zod (`clientEnvSchema`).
- Configured ESLint (strict type-checked + `jsx-a11y` + React Hooks + Prettier integration), Prettier, Vitest, React Testing Library, and Playwright (`playwright.config.ts`).
- Implemented `.env.example` and runtime startup validation for public `VITE_*` configuration in `src/app/config/env.ts`.
- Implemented responsive application shell (`src/app/layouts/AppShell.tsx`) with skip link, header, desktop sidebar, accessible Radix Dialog mobile drawer, breadcrumbs, `ErrorBoundary`, and `Suspense` loading fallback.
- Implemented reusable shared UI components under `src/shared/components/` (`Button`, `Input`, `Card`, `Badge`, `Dialog`, `DropdownMenu`, `NavigationItem`, `PageHeader`, `Breadcrumb`, `EmptyState`, `LoadingState`, `ErrorState`, `ErrorBoundary`).
- Implemented placeholder routes for `/`, `/explore`, `/search`, `/resources`, `/tools`, `/learning`, `/login`, `/admin`, and a 404 fallback route (`*`).
- Added unit, component, and Playwright E2E foundation tests under `tests/unit/`, `tests/components/`, and `tests/e2e/`.

### Changed

- Aligned Windows NTFS `DOCS/` / `docs/` workspace structure and recorded documentation conflicts/open design decisions (`CONF-001`–`CONF-009`, `DD-01`–`DD-10`, `ARCH-01`–`ARCH-05`) in `docs/DECISIONS.md`.

### Deferred

- Supabase Auth, PostgreSQL schema migrations, RLS policies, knowledge hierarchy CRUD, content versioning, resource repository, ingestion pipeline, search engine, learning tracker, toolkit utilities, AI provider adapters, and offline PWA caching remain deferred to Phases 4.2+.

### Evidence

- Verified via `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`, and `npm run build` (recorded in `docs/IMPLEMENTATION_STATUS.md`).

---

## 2026-12-02 - Documentation baseline (`DOCS/CHANGELOG.docx` v1.0)

### Added

- Drafted Feasibility Study v1.0 / v1.1, Product Requirements Document v1.0, SRS v1.0 (approved Phase 1 baseline), System Design Document v1.0, `ARCHITECTURE.docx`, `DATABASE.docx`, `ROADMAP.docx`, `TESTING.docx`, and `CHANGELOG.docx`.
- Recorded proposed Architecture Decision Records `ADR-001` through `ADR-013` (and expanded `ADR-001` through `ADR-016` in System Design v1.0).

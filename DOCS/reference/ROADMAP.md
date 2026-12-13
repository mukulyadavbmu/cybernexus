CYBERNEXUS

# Development Roadmap

## Phased delivery plan, milestones, dependencies, release gates and scope controls

| Document ID | CNX-RM-001 |
| --- | --- |
| Version | 1.0 |
| Date | December 2, 2026 |
| Status | Proposed - Pending Owner Approval |
| Requirements baseline | SRS v1.0; PRD v1.0; Feasibility Study v1.1; System Design Document v1.0 |
| Product | CyberNexus |

PROJECT DOCUMENTATION

# 1. Roadmap purpose

This roadmap translates the approved product direction into an ordered development sequence. It is milestone-based rather than date-based because implementation capacity, content volume and provider quotas have not yet been measured. Dates should be assigned only after the owner confirms weekly availability and the Phase 3 design is approved.

| CURRENT PROJECT STATE Requirements and feasibility documentation exist. The System Design Document and supporting architecture/database documents are design drafts pending owner approval. No application implementation is recorded as completed in this roadmap. |
| --- |

| Status | Meaning |
| --- | --- |
| Proposed | Recommended design or plan; not yet approved. |
| Approved | Explicitly accepted by the project owner. |
| Planned | Intended future work; not completed. |
| In progress | Work has started and is actively being performed. |
| Completed | Evidence exists that the deliverable or activity is finished. |
| Deferred | Intentionally postponed to a later milestone. |

# Document map

- Delivery principles and release strategy

- Milestone roadmap

- Detailed workstreams and dependencies

- Acceptance gates and exit criteria

- Scope control and risk management

# 2. Delivery principles

- Build a working vertical slice before expanding feature breadth.

- Implement security and database access rules alongside the features they protect.

- Prioritise high-quality foundational content over a very large unreviewed catalogue.

- Keep AI optional and introduce it after reliable knowledge retrieval and publication controls exist.

- Build the search abstraction and PostgreSQL search implementation early; defer external search infrastructure.

- Use migrations, tests and acceptance criteria from the first database change.

- Do not move to the next milestone while its exit criteria are failing.

# 3. Milestone overview

| Milestone | Name | Primary outcome | Priority |
| --- | --- | --- | --- |
| M0 | Design baseline closure | Approved architecture/database design, resolved open decisions and traceability. | Gate |
| M1 | Repository and platform foundation | Build pipeline, app shell, local environment, Supabase baseline and authentication. | P0 |
| M2 | Knowledge core | Domains, recursive concepts, concept pages and cross-domain relationships. | P0 |
| M3 | Content governance | Immutable revisions, review queue, publishing, rollback and audit events. | P0 |
| M4 | Resource repository and ingestion | Canonical resources, verification, manual/structured ingestion and provenance. | P0 |
| M5 | Search and discovery | PostgreSQL FTS, pg_trgm, filters, ranking and search abstraction. | P0 |
| M6 | Personal learning workspace | Plans, targets, progress, sessions, notes, bookmarks and dashboard. | P0 |
| M7 | Toolkit and external tools | Initial browser utilities and curated external tool catalogue. | P0 |
| M8 | Security and release hardening | RLS, abuse controls, operational checks, backup/restore and release acceptance. | P0 (Phase 12 Verified Locally; Hosted Deploy Pending) |
| M9 | Expanded learning capabilities | Learning paths, knowledge graph and content coverage analytics. | P1 |
| M10 | AI-assisted learning and ingestion | Provider adapters, grounded assistant and draft generation. | P1 (Deferred) |
| M11 | Offline and public expansion | Selective PWA offline mode and public contributor readiness. | P1/P2 (Offline Complete; Public Expansion Pending) |
| M12 | Initial knowledge and resource population | Verified multi-domain canonical concept hierarchy, cross-domain relationships, and verified external resources (`300–500` main concepts, `1,000+` sub-concepts, `300–500` resources). | P0/P1 (**Complete Locally across M12.1–M12.3**: 30 domains, 1,318 concepts [306 main, 1,012 sub], 365 relationships, 340 curated resources [327 verified, 13 needs_review]) |

# 4. Detailed milestone plan

## M0 - Design baseline closure

Objective: establish an approved and internally consistent technical baseline before code is written.

- Approve Feasibility Study v1.1, PRD v1.0 and System Design Document v1.0.

- Approve ARCHITECTURE and DATABASE documents.

- Resolve remaining modelling decisions: Markdown authoring format, exact RLS ownership rules, public/anonymous read policy, staging approach and first ingestion formats.

- Create a requirements traceability matrix linking PRD outcomes to SRS requirements, design components and tests.

- Confirm repository naming, branch policy and development environment.

Exit criteria: owner approval recorded; no critical open architecture decisions; first milestone scope and acceptance tests are defined.

## M1 - Repository and platform foundation

Objective: create a secure, repeatable development foundation.

- Create GitHub repository and main/development branch policy.

- Scaffold React + TypeScript + Vite.

- Add formatting, linting, type checking and unit-test tooling.

- Add router, design system foundation and responsive application shell.

- Configure local Supabase development environment and migration workflow.

- Create environment variable contract and `.env.example`; ensure secrets are ignored by Git.

- Configure Cloudflare Pages preview deployment.

- Implement Supabase email/password authentication and profile creation.

- Add baseline roles and RLS tests.

Exit criteria: a clean clone can be installed and run from documented instructions; authenticated and unauthenticated states work; preview deployment succeeds; no privileged keys are exposed; migration and test commands pass.

## M2 - Knowledge core

Objective: allow a user to navigate and read a recursive knowledge base.

- Create domain and concept schema.

- Implement parent-child hierarchy with cycle prevention.

- Implement domain memberships, aliases and typed relationships.

- Build domain browse, expandable tree, breadcrumbs and concept detail pages.

- Implement public published-content visibility and authenticated navigation.

- Create a small, curated seed taxonomy to validate depth and cross-domain reuse.

Exit criteria: arbitrary-depth concepts can be created and browsed; cycle creation is rejected; cross-domain memberships do not create duplicate canonical concepts; concept pages render safely and responsively.

## M3 - Content governance

Objective: ensure that content changes are reviewable, traceable and reversible.

- Implement concept revisions and workflow events.

- Add draft editing and source/resource associations.

- Build reviewer queue and revision comparison.

- Implement approval and publication transaction.

- Implement rollback by creating a new revision.

- Add audit events and role-specific permissions.

Exit criteria: edits never overwrite published history; non-reviewers cannot publish; rollback preserves all previous revisions; RLS and workflow tests pass.

## M4 - Resource repository and ingestion

Objective: manage reusable learning resources and add them through a controlled process.

- Create resource identity, metadata revision, concept mapping and verification history tables.

- Build resource CRUD and resource detail pages.

- Implement canonical URL normalisation and duplicate suggestions.

- Add manual entry and JSON/CSV validation/import.

- Add approved-source URL submission only after SSRF protections are tested.

- Track ingestion jobs and stage events.

- Require human verification before a resource is labelled Verified or used as a trusted recommendation.

Exit criteria: resources can be reused across concepts; duplicates are surfaced; verification history is recorded; imported data is validated; ingestion never auto-publishes content.

## M5 - Search and discovery

Objective: implement strong keyword search without a separate search service.

- Enable PostgreSQL full-text search and pg_trgm.

- Create rebuildable search projection and indexing functions.

- Implement weighted search vector: title/slug A, aliases B, summary C, body D.

- Implement exact and alias matching, full-text ranking and controlled fuzzy fallback.

- Add suggestions, domain/entity/difficulty/resource filters and pagination.

- Create SearchProvider interface and PostgresSearchProvider implementation.

- Build a representative dataset and measure search relevance and latency.

Exit criteria: exact title and alias matching work; common misspellings are handled for supported query lengths; only visible content appears; search targets pass against the defined benchmark; projections can be rebuilt.

## M6 - Personal learning workspace

Objective: let users plan, measure and review their learning.

- Implement learning plans and concept assignments.

- Add per-topic time estimates and status.

- Add weekly and monthly study targets.

- Implement study sessions and timezone-aware aggregation.

- Calculate time progress and topic completion separately.

- Build dashboard, history and remaining-work forecasts.

- Add personal notes and bookmarks.

Exit criteria: users can only access their own learning data; calculations are covered by unit tests; week/month boundaries follow the user’s timezone; zero-denominator states are handled correctly.

## M7 - Toolkit and external tool directory

Objective: connect knowledge to practical utilities and external software without unsafe execution.

- Implement initial browser utilities: CIDR calculator, Base64, URL encoding, JSON formatter, JWT decoder, hash/HMAC and password entropy estimator.

- Add tool catalogue and category pages.

- Require official website and official documentation for each tool record.

- Connect tools to concepts and resources.

- Clearly label browser utility, backend utility, external tool and local lab execution types.

- Add usage limitations and authorised-testing notices where relevant.

Exit criteria: utilities work without a backend where feasible; sensitive values remain local; external entries have direct official links; no unrestricted scan or command execution endpoint exists.

## M8 - Security and release hardening

> **Verification Status Note (Phase 12):** Comprehensive security audit, SQL/client SSRF & ACL hardening (`20261205000100_phase12_security_hardening.sql`), regression testing (272 pgTAP + Vitest + live-Supabase 20/20 Chromium E2E), accessibility hierarchy remediation, 10k-scale/2k-doc search `EXPLAIN ANALYZE` benchmarks, isolated `pg_dump`/`pg_restore` disaster recovery drill, Cloudflare Pages `public/_headers` configuration, and release documentation (`SECURITY_AUDIT.md`, `PERFORMANCE_REPORT.md`, `ACCESSIBILITY_REPORT.md`, `BACKUP_AND_RECOVERY.md`, `DEPLOYMENT_GUIDE.md`, `RELEASE_CHECKLIST.md`) are **verified complete locally**. Release gate outcome: **READY WITH DOCUMENTED LIMITATIONS** pending external Cloudflare Pages + hosted Supabase + Custom SMTP execution.

Objective: validate the full P0 product as a secure personal release candidate.

- Complete RLS policy coverage and negative permission tests.

- Review auth/session configuration and custom SMTP flow.

- Add rate limiting to sensitive endpoints and integrations.

- Review Markdown sanitisation, URL ingestion, file handling and CSP.

- Run dependency and secret scanning.

- Perform backup/export and restoration exercise.

- Test deployment rollback and database recovery procedures.

- Run critical end-to-end journeys and accessibility checks.

- Prepare deployment and operating documentation.

Exit criteria: no unresolved critical/high security findings without an approved mitigation; P0 acceptance criteria pass; backup and restore are demonstrated; release checklist signed off.

## M9 - Expanded learning capabilities

- Curated learning paths with required/optional concepts.

- Interactive knowledge graph with lazy expansion.

- Content completeness and coverage dashboard.

- Expanded resource verification and stale-content review queues.

Exit criteria: paths preserve prerequisite order; graph remains responsive on representative data; completeness metrics identify missing metadata without inventing resources.

## M10 - AI-assisted learning and ingestion

> **Phase Scheduling Note:** M10 (Phase 10 — AI Integration) is currently **deferred** while Offline Support (M11 / Phase 11) is delivered independently without AI dependencies.

- Implement AIProvider interface and provider configuration.

- Begin with one provider adapter and optional Ollama adapter.

- Retrieve only published knowledge for grounded answers.

- Return source concept references and distinguish generated explanation.

- Generate drafts for editor review; block autonomous publication.

- Add usage quotas, timeouts, provider health and graceful fallback.

- Document provider-specific privacy and retention considerations.

Exit criteria: all core product flows work with AI disabled; provider errors are recoverable; generated knowledge is always draft-only; source attribution is visible and testable.

## M11 - Offline and public expansion

> **Implementation Status Note:** The **Offline Support** portion of M11 (installable PWA shell, Service Worker, selective IndexedDB caching of published Concepts/Domains and verified Resources, `/offline` cache workspace, connectivity indicators, and controlled freshness checks) is **implemented** as Roadmap Phase 11. Complex offline write/outbox sync and public multi-user signup expansion remain **deferred**.

- Implement installable PWA shell and selected-page caching.

- Add offline state and saved-content management.

- Introduce sync only for explicitly selected user operations after conflict tests.

- Review terms, privacy notice, public signup, abuse controls and support operations.

- Measure production usage and capacity before considering paid or separate infrastructure.

## M12 - Initial knowledge and resource population

> **Implementation Status Note:** **Complete Locally across M12.1–M12.3.** Dataset infrastructure (`data/knowledge/v1/`, `scripts/knowledge/`), frontend pagination/tree scaling fixes, set-based search rebuild (`20261213000300`), and full 30-domain curation (`1,318` concepts [`306` main, `1,012` sub], `2,069` domain memberships, `1,399` aliases, `365` acyclic DAG relationships, `340` curated resources [`327` live-verified `HTTP 200`, `13` WAF/timeout `needs_review`], `553` concept-resource links) are verified locally across clean `db:reset`, 2x idempotent imports, 272/272 pgTAP, 145/145 Vitest, and 20/20 Chromium E2E runs.

- Audit the 30 existing SRS domains, concept hierarchy governance rules, resource categories, verification lifecycle, and search/frontend limits.

- Establish version-controlled dataset storage (`data/knowledge/v1/`), offline Zod + DAG validation, pre-flight URL verification ledger, and an idempotent authenticated admin import pipeline invoking canonical database RPCs.

- Populate curated, non-duplicated canonical concepts with recursive hierarchies, aliases, cross-domain memberships, acyclic prerequisite/relationship graphs, immutable published revisions, and live-verified learning resources across all 30 domains incrementally (`M12.1` -> `M12.2` -> `M12.3`).

- Exit criteria: dataset passes offline Zod & DAG checks, clean `db:reset` + 2x idempotent import succeeds with zero duplicates, learner/anon visibility excludes unpublished/unverified entities, `search_documents` parity holds, and all frontend discovery paths handle populated volume smoothly.

# 5. Workstream dependencies

| Workstream | Depends on | Can proceed in parallel with |
| --- | --- | --- |
| Repository/platform foundation | M0 design closure | UI visual exploration and content taxonomy refinement. |
| Knowledge core | M1 | Design system refinement; initial content curation. |
| Content governance | Knowledge identity model | Resource schema planning; security test harness. |
| Resource/ingestion | Knowledge IDs and security baseline | Learning tracker foundations. |
| Search | Canonical concept/resource records and publication state | Learning tracker and toolkit UI. |
| Learning tracker | Identity and concept records | Resource verification and toolkit. |
| AI assistant | Published knowledge, resource provenance, provider security | Offline read-only design. |
| Offline sync | Stable content routes and personal-data model | AI provider work, provided caches remain separate. |

# 6. Release boundaries

| Release | Included | Explicitly excluded |
| --- | --- | --- |
| 0.1 Personal foundation | Auth, knowledge core, revisions, resources, controlled ingestion, search, learning tracker, initial utilities, tool directory, security baseline. | Autonomous AI publishing, unrestricted scanning, broad crawling, full offline writes, separate search engine. |
| 0.2 Learning expansion | Learning paths, graph view, content quality dashboard, AI draft assistance, expanded verification, selected offline pages. | Large-scale distributed ingestion and production-grade multi-tenant service commitments. |
| 0.3 Advanced platform | Semantic retrieval, richer labs/integrations, contributor workflow, optional mobile client and scaling changes. | Any capability not backed by a reviewed threat model, budget and acceptance criteria. |

# 7. Definition of done

- Acceptance criteria for the story are met and demonstrated.

- Type checking, linting and relevant unit/integration tests pass.

- Database changes are represented by migrations.

- RLS and negative permission tests are added for protected data.

- Error, loading, empty and permission-denied states are implemented.

- No secrets or privileged credentials are committed or bundled into the frontend.

- Documentation and environment examples are updated.

- Code is reviewed and merged through the agreed branch process.

# 8. Change control and prioritisation

New scope must be recorded with its user outcome, affected requirements, security implications, estimated effort and dependencies. A request that changes approved architecture or data ownership must update the relevant design document and traceability matrix before implementation.

| Priority | Meaning | Treatment |
| --- | --- | --- |
| P0 | Required for usable and safe personal release. | Must be completed before Release 0.1. |
| P1 | High-value expansion after foundation is stable. | Schedule after P0 and its operational validation. |
| P2 | Future capability or advanced scaling. | Defer until evidence, capacity and acceptance criteria exist. |

# 9. Roadmap risks

| Risk | Effect | Mitigation |
| --- | --- | --- |
| Scope expansion across many knowledge domains | Slow delivery and incomplete content. | Build reusable content systems first; populate domains incrementally. |
| Free-tier limits or pausing | Development/preview interruptions. | Monitor quotas, export data and document recovery. |
| Email verification blocked by default SMTP | Signup flow not usable publicly. | Configure and test custom SMTP before public signup. |
| Ingestion scope becomes too broad | SSRF and parser risk; increased cost. | Manual and structured import first; isolate complex processing. |
| AI integration too early | Unreliable content and provider coupling. | Build source provenance and review first; provider adapter later. |
| Search complexity grows prematurely | Operational burden. | PostgreSQL FTS + pg_trgm until measured limits justify migration. |

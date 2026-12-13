CYBERNEXUS

# System Architecture

## Logical architecture, application boundaries, integrations and deployment topology

| Document ID | CNX-ARCH-001 |
| --- | --- |
| Version | 1.0 |
| Date | December 2, 2026 |
| Status | Draft - Pending Design Approval |
| Requirements baseline | SRS v1.0; PRD v1.0; Feasibility Study v1.1; System Design Document v1.0 |
| Product | CyberNexus |

PROJECT DOCUMENTATION

# 1. Document purpose and scope

This document isolates the system-architecture decisions for CyberNexus from the broader System Design Document. It describes how the product is divided into runtime components, how those components communicate, where trust boundaries exist and how the architecture can evolve without introducing unnecessary infrastructure.

The architecture is a proposed design baseline. It does not state that the application, cloud resources or integrations have already been implemented.

## 1.1 Architectural goals

- Support a deeply recursive, cross-linked technology knowledge system.

- Keep content, resources, revisions, learning records and user identities separately modelled.

- Keep core learning features operational when AI providers are unavailable.

- Support human-controlled review and publication of all AI-generated knowledge.

- Start with a ₹0 personal development environment while preserving a path to public release.

- Avoid premature microservices and dedicated search infrastructure.

- Enforce security controls at database and server boundaries, not only in the UI.

## 1.2 Architectural constraints

- Frontend hosting: Cloudflare Pages is the selected initial option.

- Database and authentication: Supabase PostgreSQL and Supabase Auth.

- Initial search: PostgreSQL Full-Text Search plus pg_trgm.

- AI is optional and provider-independent.

- Security tools that require host privileges or network access run locally or in authorised labs.

- Free-tier limits, pauses, email restrictions and backup gaps must be treated as operational constraints.

# Document map

- Architecture style and system context

- Runtime components and module boundaries

- Data and integration flows

- Security and trust boundaries

- Deployment topology and environments

- Scalability, reliability and architecture decisions

# 2. Architecture style

CyberNexus will begin as a modular monolith. The frontend is one React application with bounded feature modules. Supabase supplies the managed database, authentication, storage and selected server-side functions. Feature boundaries are enforced through code organisation, typed interfaces and database permissions rather than separate independently deployed services.

| Option | Assessment | Decision |
| --- | --- | --- |
| Modular monolith | Clear internal boundaries with low operational overhead; fits a single-owner MVP. | Select for initial release. |
| Microservices | Adds service discovery, deployments, distributed observability and data coordination before scale requires them. | Defer. |
| Serverless/BaaS-first | Reduces server maintenance, but requires careful design around provider limits and function timeouts. | Use selectively with Supabase. |

| ARCHITECTURE RULE Do not split a module into a separate service solely because it has a separate feature name. Extract it only when independent scaling, isolation or operational ownership justifies the added complexity. |
| --- |

# 3. System context

The primary actors are learners, editors, reviewers and administrators. They interact with the browser application. The browser accesses public published content and user-specific records through permission-scoped APIs. Privileged integration tasks are handled by controlled backend functions.

| Actor or system | Role | Trust classification |
| --- | --- | --- |
| Learner | Browses knowledge, searches, studies, records progress and uses utilities. | Authenticated user; limited permissions. |
| Editor | Creates and updates draft concepts and resources. | Privileged content contributor. |
| Reviewer | Reviews and approves publication candidates. | Privileged publication role. |
| Administrator | Manages users, roles, configuration and audit records. | Highest application privilege. |
| External websites | Provide resource material and documentation. | Untrusted input. |
| External AI providers | Optional model inference and generation. | External processor; provider-specific data terms apply. |
| SMTP provider | Delivers verification and recovery email. | External service handling email addresses. |

# 4. Logical architecture

| Layer | Components | Responsibilities |
| --- | --- | --- |
| Presentation | React, TypeScript, Vite, Router, responsive UI, PWA shell | Render interfaces, collect input, display status, support navigation and accessible interaction. |
| Feature modules | Knowledge, Content, Resources, Ingestion, Search, Learning, Toolkit, AI, Admin | Implement product workflows and enforce feature boundaries. |
| Application services | AuthService, KnowledgeService, ContentService, ResourceService, SearchService, LearningService, AIService, AuditService | Expose typed use-case contracts and coordinate operations. |
| Data access | Supabase client, typed repositories, RPC calls | Perform permission-scoped reads and writes; isolate SQL-specific details. |
| Platform services | Supabase Auth, PostgreSQL, Storage, Edge Functions | Identity, persistence, RLS, files and protected integrations. |
| External integrations | Cloudflare Pages, SMTP, AI APIs, optional Ollama | Hosting, email and optional inference. |

# 5. Application module boundaries

| Module | Owns | Must not own |
| --- | --- | --- |
| Knowledge | Concept identity, hierarchy browsing, relationships, concept read views. | Revision approval rules, resource verification or user study-session history. |
| Content | Drafts, revisions, comparison, review and publication workflows. | Authentication provider internals. |
| Resources | Canonical resources, metadata revisions, concept associations and verification. | Concept page content. |
| Ingestion | Submission validation, job state, provenance and draft creation. | Automatic publication or unrestricted URL fetching. |
| Search | Search projection, query parsing, ranking, filters and suggestions. | Canonical ownership of concepts or resources. |
| Learning | Plans, estimates, targets, progress, sessions, notes and bookmarks. | Public knowledge publication. |
| Toolkit | Browser utilities and external tool catalogue presentation. | Arbitrary remote scanning or server-side shell execution. |
| AI | Provider abstraction, retrieval context and generated draft assistance. | Direct publishing or privileged role changes. |
| Admin | Role management, audit views, moderation and system settings. | Bypassing the underlying service/database permission checks. |

# 6. Key runtime flows

## 6.1 Public concept read

1.  Browser requests a concept by canonical slug.

2.  Knowledge service resolves the concept and current published revision.

3.  Database applies public-read and publication-state constraints.

4.  Application loads prerequisites, relationships and resource associations.

5.  Frontend renders the page and breadcrumb; optional personal controls appear only for authenticated users.

## 6.2 Content publication

1.  Editor creates a new immutable revision.

2.  Editor submits the revision for review.

3.  Reviewer checks content, provenance and revision differences.

4.  Authorised publication operation validates the workflow state and permissions.

5.  A transaction updates the published-revision pointer and emits an audit event.

6.  Search projection is updated or queued for controlled refresh.

## 6.3 Resource ingestion

1.  Curator submits a supported URL or structured record.

2.  Validation rejects unsupported schemes, unapproved sources and invalid metadata.

3.  Duplicate detection identifies possible canonical matches.

4.  Metadata is normalised and mapped to candidate concepts.

5.  An unverified draft resource is created with source provenance.

6.  A reviewer verifies relevance and quality before public exposure.

## 6.4 Search

1.  Search service normalises the query and validates filters.

2.  PostgreSQL exact, alias and full-text matching produces candidates.

3.  Trigram matching may supplement results when title/alias recall is weak.

4.  Visibility conditions remove unpublished or unauthorised records.

5.  Ranking, snippets, pagination and typed result metadata are returned.

## 6.5 AI-assisted draft

1.  User selects a supported AI task.

2.  AI service retrieves relevant published concepts and source references.

3.  Selected provider adapter submits the request without exposing its secret to the browser.

4.  Response is validated and labelled as generated.

5.  For knowledge authoring, output is stored as a draft revision and enters human review.

# 7. Integration architecture

| Integration | Direction | Rules |
| --- | --- | --- |
| Supabase Auth | Browser to Supabase | Use supported client flow; never expose service-role credentials. |
| PostgreSQL | Application services to Data API/RPC | Use typed data access, RLS and transaction-safe database functions. |
| Supabase Storage | Browser/backend to Storage | Private buckets for private artifacts; policy-controlled uploads and downloads. |
| SMTP | Supabase Auth to SMTP | Configure and test sender identity, verification and recovery flows. |
| AI providers | Protected backend to provider | Secrets server-side; provider-specific limits and data terms documented. |
| Ollama | User device to local service | Optional local mode; not a production dependency for public users. |
| External resource links | Browser to publisher | Open original source; do not proxy arbitrary URLs through the application backend. |

# 8. Security architecture and trust boundaries

- Browser boundary: The client is untrusted. Validate all inputs again at the service/database boundary.

- Database boundary: RLS protects exposed records. Privileged functions must be narrowly scoped and reviewed.

- Secret boundary: Service-role keys, SMTP credentials and hosted AI API keys stay server-side.

- Content boundary: Markdown, external pages, imported documents and AI output are untrusted data.

- Execution boundary: No arbitrary shell, unrestricted scanning, or untrusted code execution on shared hosting.

- Administrative boundary: Role changes, publication and audit access require server-side permission checks.

| Threat | Primary architecture control |
| --- | --- |
| Broken access control | RLS ownership predicates, server-side role validation, negative permission tests. |
| XSS in knowledge content | Markdown sanitisation, safe rendering, restrictive Content Security Policy. |
| SSRF through ingestion | Approved source allowlist, scheme/IP/redirect validation, size and timeout limits. |
| Secret leakage | Server-side secret storage, no privileged keys in Vite environment variables. |
| Prompt injection | Treat retrieved material as untrusted context; no tool or publication privilege from content instructions. |
| Unsafe uploads | Restrict file types and sizes; do not execute uploaded content; isolate complex parsing. |

# 9. Deployment architecture

| Environment | Frontend | Backend/data | Data policy |
| --- | --- | --- | --- |
| Local | Vite development server | Local Supabase stack where practical; Ollama optional | Synthetic development data; migrations applied locally. |
| Preview | Cloudflare Pages preview deployment | Isolated test configuration or local integration tests | Must not use production secrets or production user data. |
| Production | Cloudflare Pages | Dedicated Supabase project and production SMTP configuration | Production RLS, backups/exports, secrets and audit controls. |

GitHub is the source-of-truth repository. Pull requests should run linting, type checks, unit tests, migration checks and selected end-to-end tests before merge. Database changes are delivered through versioned migrations, not undocumented dashboard edits.

# 10. Reliability, scalability and evolution

- The application remains usable without AI; AI unavailability must not block search, reading or progress tracking.

- Search documents are projections and must be rebuildable from canonical records.

- Large lists use pagination or incremental expansion; the full concept graph is never loaded by default.

- Large graph visualisations and admin modules are code-split and lazy-loaded.

- Database exports and restoration exercises are required because free-tier backup guarantees are limited.

- A dedicated worker can be introduced for long-running ingestion if measured need exceeds Edge Function limits.

- A dedicated search engine is considered only after query profiling shows PostgreSQL cannot meet product targets economically.

# 11. Architecture decision records

| ADR | Decision | Reason | Status |
| --- | --- | --- | --- |
| 001 | Modular monolith | Avoid early distributed-system overhead. | Proposed |
| 002 | React + TypeScript + Vite | Responsive static frontend and existing ecosystem. | Proposed |
| 003 | Cloudflare Pages | Suitable static hosting for Vite SPA. | Proposed |
| 004 | Supabase PostgreSQL | Relational data, Auth, RLS, Storage and functions. | Proposed |
| 005 | Adjacency-list hierarchy | Arbitrary depth with straightforward inserts and recursive queries. | Proposed |
| 006 | Separate domain membership | Reuse canonical concepts without duplicate pages. | Proposed |
| 007 | Immutable content revisions | Traceability and safe rollback. | Proposed |
| 008 | PostgreSQL FTS + pg_trgm | Avoid separate search infrastructure at initial scale. | Proposed |
| 009 | Provider abstractions for AI/search | Reduce coupling and preserve migration options. | Proposed |
| 010 | Restricted ingestion and tool execution | Reduce SSRF, abuse and code execution risks. | Proposed |

# 12. Open decisions and approval conditions

| ID | Decision needed | Recommended default |
| --- | --- | --- |
| ARCH-01 | Content authoring format | Markdown-first with schema-validated front matter/metadata and sanitised rendering. |
| ARCH-02 | Public content access | Published knowledge and verified public resources readable without login; personal workspace authenticated. |
| ARCH-03 | Preview environment | Local Supabase testing until an isolated hosted staging project is affordable. |
| ARCH-04 | Complex file ingestion | Defer PDF/OCR/binary processing until a safe isolated pipeline exists. |
| ARCH-05 | Offline writes | Read-only saved pages first; add sync only after conflict semantics are tested. |

| APPROVAL GATE This architecture document is a proposed design baseline. Owner approval is required before Phase 3 can be closed and implementation can begin. |
| --- |

# 13. References

- Supabase Auth architecture

- Supabase database security

- Supabase Row-Level Security

- PostgreSQL recursive queries

- PostgreSQL full-text search

- PostgreSQL pg_trgm

- Supabase database migrations

- Cloudflare Pages

- OWASP ASVS

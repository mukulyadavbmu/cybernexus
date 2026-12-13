# CyberNexus — Project Development Rules (`AGENTS.md`)

This file defines persistent engineering rules for developing **CyberNexus**. Treat the project documentation as the source of truth; keep this file concise and consult the linked documents for full specifications.

---

## 1. Project Purpose

CyberNexus is a modular, expandable cybersecurity and technology knowledge platform combining:

- A recursive, cross-linked technical knowledge encyclopedia (unlimited hierarchy depth, canonical concepts, domain memberships).
- Immutable content versioning with human-reviewed publication and rollback.
- A dedicated learning resource repository and staged ingestion pipeline.
- Hybrid practical cybersecurity utilities and an external tool directory.
- Personal learning plans, targets, study sessions, and progress forecasting.
- Optional, provider-independent AI assistance (draft-only; core features must work without AI).

Initial target: personal use on a zero-budget infrastructure baseline (`Cloudflare Pages` + `Supabase`), architected cleanly for future public release.

---

## 2. Reference Documentation & Precedence

- **Original reference documents (do not overwrite):** `DOCS/*.docx`
- **Markdown working copies:** `docs/reference/` (`FEASIBILITY_STUDY.md`, `PRD.md`, `SRS.md`, `SYSTEM_DESIGN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `ROADMAP.md`, `TESTING.md`, `CHANGELOG.md`)
- **Project tracking & governance:** `docs/IMPLEMENTATION_STATUS.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/TRACEABILITY.md`, `docs/DECISIONS.md`

### Requirements Precedence Hierarchy

1. Explicit decisions and instructions from the project owner.
2. Approved SRS requirements (`docs/reference/SRS.md`).
3. PRD and Feasibility Study (`docs/reference/PRD.md`, `docs/reference/FEASIBILITY_STUDY.md`).
4. Approved System Design and Architecture decisions (`docs/reference/SYSTEM_DESIGN.md`, `docs/reference/ARCHITECTURE.md`).
5. Database, Roadmap, and Testing documents (`docs/reference/DATABASE.md`, `docs/reference/ROADMAP.md`, `docs/reference/TESTING.md`).
6. Existing implementation, where consistent with the above.

Record any material conflict between documents in `docs/DECISIONS.md` rather than silently altering requirements.

---

## 3. Approved Technology Stack

- **Frontend:** React, TypeScript (strict), Vite, Tailwind CSS, shadcn/ui, Lucide React
- **Routing & State:** React Router, TanStack Query
- **Validation:** Zod
- **Backend / Data (Phase 4.2+):** Supabase (PostgreSQL, Auth, RLS, Storage, Edge Functions)
- **Search (Phase 4.5+):** PostgreSQL Full-Text Search + `pg_trgm` behind a `SearchProvider` abstraction
- **Testing & Quality:** Vitest, React Testing Library, Playwright, ESLint, Prettier
- **Package Manager:** `npm` with a single committed `package-lock.json`
- **Prohibited unnecessary infrastructure:** Do not add Redux, Elasticsearch, OpenSearch, Typesense, or a separate Express backend unless formally approved.

---

## 4. Feature Module Boundaries

Organise feature code under `src/modules/` with strict boundaries:

- `auth` — authentication flows, session state, profile context.
- `knowledge` — domain browsing, recursive concept hierarchy, concept read views, relationships.
- `content` — drafts, immutable revisions, diff comparison, review/publication workflows.
- `resources` — canonical resources, metadata revisions, concept associations, verification history.
- `ingestion` — submission validation, job state, provenance, duplicate checks, draft creation.
- `search` — `SearchProvider` contract, query normalisation, filters, suggestions, ranking.
- `learning` — plans, targets, estimates, study sessions, progress calculations, notes, bookmarks.
- `toolkit` — browser-local utilities and external tool directory presentation.
- `ai` — `AIProvider` abstraction, grounded retrieval context, draft-only generation.
- `admin` — role administration, moderation/review queues, audit log views, system settings.

**Boundary rules:**

- Modules expose public contracts/services and must not reach into another module's internal components or state.
- Shared UI primitives live in `src/shared/components/`; shared hooks, types, schemas, utilities, and constants live in their corresponding `src/shared/*` directories.
- UI components must not embed complex database workflows or enforce authorisation purely by hiding controls.

---

## 5. TypeScript & Code Quality Rules

- **Strict TypeScript:** `strict: true` and strict compiler checks enabled in `tsconfig.json`. Avoid `any` unless genuinely unavoidable and documented inline.
- **Focused, modular code:** Separate application logic from presentation; avoid giant components, premature abstractions, and duplicated code.
- **Validation:** Validate all external, environment, API, and user-provided inputs with Zod schemas.
- **Accessibility & UX:** Use semantic HTML, keyboard-operable controls, visible focus states, accessible labels, and responsive layouts.
- **Honesty in UI:** Never make unimplemented or non-functional controls appear operational.

---

## 6. Testing Requirements

- **Tools:** Vitest (unit), React Testing Library (component), Playwright (E2E), plus SQL/RLS integration tests for database phases.
- **Coverage expectations:** Test loading, error, empty, and permission-denied states. Every security-sensitive permission requires at least one positive and one negative test.
- **Verification discipline:** Run type-check, lint, formatting check, unit/component tests, and production build before reporting a phase complete. Never claim a check passed without executing it or suppress errors to force a passing build.

---

## 7. Security & Environment Variable Rules

- **Security baselines:** Align with OWASP ASVS 5.0.0 and NIST SSDF.
- **Authorisation:** Enforce access control on the database/server boundary via Supabase RLS and verified server-side roles—never rely on client-only checks.
- **Content & Ingestion safety:** Treat Markdown, external URLs, imported files, and AI outputs as untrusted data. Sanitise rendered Markdown, apply restrictive CSP where practical, allowlist/validate URL ingestion against SSRF, and never execute uploaded files.
- **Toolkit safety:** Never expose unrestricted network scanning or arbitrary server-side command execution. Keep sensitive inputs (passwords, keys, JWTs) local in browser utilities.
- **Secrets & Env Vars:**
  - Never commit `.env` files or place real or fake secrets/service-role keys/hosted AI keys in source code or client-exposed `VITE_*` variables.
  - Only public client configuration belongs in `VITE_*` variables; document all expected keys in `.env.example` and validate them at startup with Zod.

---

## 8. Database Migration Rules (Phase 4.2+)

- All schema, RLS, index, and function changes must be committed as numbered migrations in `supabase/migrations/`.
- Test migrations against a clean local database and run RLS/constraint tests before merging.
- Never apply undocumented schema edits directly in a remote dashboard.
- Keep `SECURITY DEFINER` functions minimal, isolated in a `private` schema with pinned `search_path`, and explicitly permission-restricted.

---

## 9. Phase Governance & Documentation Updates

- **Strict phase isolation:** Complete and report each coding phase separately. **Do not begin Phase 4.2 or any subsequent phase without a new explicit instruction from the project owner.**
- **Factual reporting:** After actual completed work, update:
  - `docs/IMPLEMENTATION_STATUS.md` (completed work, pending work, verification evidence, blockers)
  - `CHANGELOG.md` (recording only actually implemented work; original `DOCS/CHANGELOG.docx` remains preserved as the baseline reference)
  - `docs/TRACEABILITY.md` (keeping future capabilities explicitly marked as planned/not implemented until built)

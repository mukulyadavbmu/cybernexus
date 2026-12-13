# CyberNexus

CyberNexus is a modular, expandable cybersecurity and technology knowledge platform combining a recursive technical encyclopedia, verified learning resources, practical cybersecurity utilities, an external tool directory, personal learning progress tracking, and optional provider-independent AI assistance.

> **Current Phase:** **Milestone M12 (Coding Subphase 4.12) Complete Locally — Full Platform + Initial 30-Domain Knowledge Catalogue**  
> Implements the complete CyberNexus foundation, identity/RBAC/RLS baseline, 30-domain knowledge hierarchy & editorial governance, resource repository, unified PostgreSQL search, personal learning workspace, admin/staged ingestion, practical toolkit (`20` utilities + `26` external tools), PWA/IndexedDB offline reading, Phase 12 security hardening, and populated 30-domain version-controlled dataset (`1,318` canonical concepts [`306` main, `1,012` sub], `365` DAG relationships, `340` curated resources [`327` live-verified `HTTP 200`, `13` `needs_review`]). Roadmap Phase 10 (AI Integration) remains intentionally deferred.

---

## Technology Stack

| Layer                       | Technology                                                |
| --------------------------- | --------------------------------------------------------- |
| Frontend                    | React 19                                                  |
| Language                    | TypeScript (strict mode)                                  |
| Build tool                  | Vite 7                                                    |
| Styling                     | Tailwind CSS v4                                           |
| UI components               | shadcn/ui (Radix UI + CVA)                                |
| Icons                       | Lucide React                                              |
| Routing                     | React Router 7                                            |
| Server state                | TanStack Query                                            |
| Validation                  | Zod                                                       |
| Backend / Auth (Phase 4.2+) | Supabase (`@supabase/supabase-js`, PostgreSQL, Auth, RLS) |
| Linting & formatting        | ESLint + Prettier                                         |
| Unit & component testing    | Vitest + React Testing Library                            |
| End-to-end testing          | Playwright                                                |

---

## Prerequisites

- **Node.js:** `>= 22.12.0` (or `^20.19.0`; tested locally on Node `v22.11.0`)
- **npm:** `>= 10.x`
- **Docker Desktop:** Required to run the local Supabase stack (`supabase start`, migrations, Mailpit email testing, and `supabase test db` pgTAP tests).
- **Supabase CLI:** Included locally as a project devDependency (`supabase` v3.5.0) and invoked through `npm run ...` scripts or `npx supabase`.

---

## Installation

```bash
npm install
```

---

## Local Supabase Setup & Database Commands

Start Docker Desktop first, then run the local Supabase workflow:

```bash
# 1. Start the local Supabase stack (API, PostgreSQL, Auth, Studio, Mailpit)
npm run supabase:start

# 2. Inspect local URLs and publishable key
npm run supabase:status

# 3. Apply migrations and idempotent seed data
npm run db:reset

# 4. Run database and RLS pgTAP tests
npm run db:test

# 5. Regenerate TypeScript database types after schema changes
npm run db:types

# 6. Stop local Supabase when finished
npm run supabase:stop
```

### Knowledge Dataset Validation, Verification & Import (Milestone M12)

The version-controlled 30-domain curriculum lives under `data/knowledge/v1/`. After starting local Supabase, granting a registered local administrator account (`user_roles`), and populating `.env.local`, run:

```bash
# 1. Validate dataset schemas, hierarchy DAG, relationship cycles, and ledger status
npm run dataset:validate

# 2. Probe external resource URLs live with SSRF checks and update verifications ledger
npm run dataset:verify -- --only-missing --confirm-curated

# 3. Preview or apply idempotent import as an authenticated local administrator
npm run dataset:import -- --dry-run --email="your-admin@example.com" --password="your-password"
npm run dataset:import -- --email="your-admin@example.com" --password="your-password"
```

### Assigning the Initial Local Administrator Role

New accounts automatically receive the `learner` role via `private.handle_new_user()`. The first registered user is **never** automatically promoted to `administrator`.

After registering a local owner account, assign `administrator` explicitly via local SQL (`psql` or local Supabase Studio SQL Editor):

```sql
INSERT INTO public.user_roles (user_id, role_id, assigned_by)
SELECT u.id, r.id, NULL
FROM auth.users u
CROSS JOIN public.roles r
WHERE u.email = 'your-local-owner-email@example.com'
  AND r.key = 'administrator'
ON CONFLICT (user_id, role_id) DO NOTHING;
```

### Testing Local Email Verification & Password Recovery

Local Supabase runs a local SMTP capture UI (Mailpit) at `http://127.0.0.1:54324` (`supabase/config.jsonc` has `auth.email.enable_confirmations = true`).

1. **Registration & verification:** Register at `/register`, then open Mailpit (`http://127.0.0.1:54324`) and click the confirmation link before signing in at `/login`.
2. **Password recovery & reset:** Submit your email at `/forgot-password`, open the recovery email in Mailpit (`http://127.0.0.1:54324`), follow the link to `/reset-password`, and set a new password.

Do not configure production SMTP credentials in local environment files.

---

## Environment Configuration

Copy `.env.example` to `.env.local` and populate values from `npm run supabase:status`:

```bash
cp .env.example .env.local
```

Public variables validated at startup via Zod (`src/app/config/env.ts`):

- `VITE_APP_NAME` — Display name (default: `CyberNexus`)
- `VITE_APP_ENV` — Logical environment: `development | preview | production | test` (default: `development`)
- `VITE_APP_VERSION` — Application version label (default: `0.1.0`)
- `VITE_SUPABASE_URL` — Local Supabase API URL (e.g. `http://127.0.0.1:54321`)
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Local Supabase publishable/anon client key

If Supabase variables are omitted, public routes continue to load gracefully and authentication views display a clear configuration notice.

**Security rule:** Never commit `.env` files or place `service_role` keys, secret keys, SMTP credentials, or hosted AI API keys in `VITE_*` variables.

---

## Local Development

Start the Vite development server:

```bash
npm run dev
```

Preview the production build locally:

```bash
npm run preview
```

---

## Quality, Testing, and Build Commands

```bash
# Strict TypeScript type checking
npm run typecheck

# ESLint check
npm run lint

# Prettier formatting check / auto-format
npm run format:check
npm run format

# Unit and React Testing Library component tests
npm test

# Database & RLS tests (requires running Docker + local Supabase)
npm run db:test

# End-to-end tests (Playwright)
npm run test:e2e

# Production build (type-checks then bundles via Vite)
npm run build
```

> **Playwright browser note:** If Chromium has not yet been installed locally for Playwright, install it with `npx playwright install chromium` before running `npm run test:e2e`.

---

## Project Documentation

- Development rules: [AGENTS.md](AGENTS.md)
- Implementation status: [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md)
- Implementation plan: [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)
- Requirements traceability: [docs/TRACEABILITY.md](docs/TRACEABILITY.md)
- Decisions & conflict log: [docs/DECISIONS.md](docs/DECISIONS.md)
- Changelog: [CHANGELOG.md](CHANGELOG.md)
- Original reference specifications: `DOCS/*.docx` (Markdown working copies in `docs/reference/`)

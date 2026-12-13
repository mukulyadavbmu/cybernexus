# CyberNexus — Comprehensive Security Audit Report (`SECURITY_AUDIT.md`)

**Audit Date:** December 5, 2026  
**Target Scope:** CyberNexus v0.1.0 (Phases 4.1–4.6, Phase 8, Phase 9, Phase 11, Phase 12 Hardening)  
**Baseline Standards:** OWASP ASVS 5.0.0, NIST SSDF, `docs/reference/SRS.md`, `docs/reference/SYSTEM_DESIGN.md`

---

## 1. Executive Audit Summary

A end-to-end white-box and dynamic security audit was performed across CyberNexus's database migrations (7 migrations covering 31 tables and 78 functions), Supabase Row-Level Security (RLS) policies, URL/SSRF validation boundaries, ingestion pipeline parsers, unified PostgreSQL search RPCs, React/TypeScript frontend, Service Worker / IndexedDB offline caches, dependency graph (`npm audit`), and deployment security headers.

**Overall Finding Distribution:**

| Severity | Found | Resolved in Phase 12 | Open / Accepted |
| --- | --- | --- | --- |
| **Critical** | 0 | — | 0 |
| **High** | 1 | 1 (`SEC-001`) | 0 |
| **Medium** | 3 | 3 (`SEC-002`, `SEC-003`, `SEC-004`) | 0 |
| **Low** | 2 | 1 (`SEC-005`) | 1 (`SEC-006`, documented risk) |
| **Informational** | 2 | 0 | 2 (`SEC-007`, `SEC-008`) |

No Critical vulnerabilities or unresolved High/Medium security defects remain in the codebase.

---

## 2. Detailed Findings & Remediations

### `SEC-001` (High — Resolved): SQL & Client SSRF Parser Bypass Vectors on Shorthand/Non-Canonical IPs and Zero-Padded IPv6 Loopback
- **Affected Components:** `private.is_safe_external_url(TEXT)` (`supabase/migrations/20261203000300_resource_management.sql`), `validateExternalResourceUrl` (`src/modules/resources/utilities/urlSecurity.ts`).
- **Evidence & Impact:** Direct PostgreSQL calls or ingestion payloads supplying shorthand dotted IPv4 addresses (`http://127.1/`, `http://10.1/`, `http://192.168.1/`), mixed-radix hex/octal IPv4 (`http://0x7f.0.0.1/`, `http://0177.0.0.1/`), leading-zero padded IPv6 loopbacks (`http://[0000::1]/`, `http://[0:0::1]/`), IPv6 multicast (`http://[ff02::1]/`), NAT64/6to4 (`64:ff9b::`, `2002::`), backslashes in authority (`https://example.com\@127.0.0.1/`), or cloud metadata hostname aliases (`http://metadata.goog/`) evaded the regex checks in SQL or relied solely on browser WHATWG `URL` coercion in TypeScript.
- **Remediation Implemented:** Added migration `supabase/migrations/20261205000100_phase12_security_hardening.sql` replacing `private.is_safe_external_url` to strictly block shorthand numeric labels, non-canonical octets, leading-zero IPv4/hex segments, expanded IPv6 loopback/multicast/NAT64/6to4/documentation ranges, zone identifiers (`%`), backslashes, RFC 2544 / TEST-NET / CGNAT blocks (`100.64.0.0/10` including Alibaba metadata `100.100.100.200`), and `metadata.goog`/`metadata.google.internal`/`instance-data`. Synchronized identical rules before and after `new URL()` in `src/modules/resources/utilities/urlSecurity.ts`.
- **Verification:** Verified via 20 pgTAP assertions in `supabase/tests/phase12_security_audit.test.sql` and 24 Vitest vectors in `tests/unit/phase12-security-and-ssrf.test.ts`.

### `SEC-002` (Medium — Resolved): Default PostgreSQL `PUBLIC` Execute Privilege on Two Helper Functions
- **Affected Components:** `public.get_concept_ancestors(UUID)` and `public.resolve_concept_by_alias(TEXT)` (checked via `pg_proc.proacl`).
- **Evidence & Impact:** All 76 other functions across `public` and `private` explicitly revoked `PUBLIC`, whereas `get_concept_ancestors` and `resolve_concept_by_alias` still carried default `=X/postgres` (`PUBLIC` execute grant). While both are `SECURITY INVOKER` read helpers filtered by `status = 'published'`, leaving `PUBLIC` grants violates least-privilege consistency.
- **Remediation Implemented:** `supabase/migrations/20261205000100_phase12_security_hardening.sql` executes `REVOKE ALL ON FUNCTION ... FROM PUBLIC` and grants `EXECUTE` explicitly to `anon, authenticated, service_role`. Verified by `phase12_security_audit.test.sql` asserting `0` functions in `public` retain default `PUBLIC` grants.

### `SEC-003` (Medium — Resolved): Missing Production HTTP Security Headers & CSP Configuration
- **Affected Components:** Cloudflare Pages hosting configuration (previously absent `public/_headers`).
- **Evidence & Impact:** Static hosting without explicit security headers left browser deployments without `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, or explicit `no-cache` directives for `/sw.js`.
- **Remediation Implemented:** Created `public/_headers` with strict CSP (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, scoped `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://cloudflare-dns.com`), clickjacking/MIME protections, and immutable asset cache rules paired with `/sw.js` revalidation. Verified by `tests/unit/phase12-security-and-ssrf.test.ts`.

### `SEC-004` (Medium — Resolved): Live E2E Verification Previously Skipped & Login Race Window Discovered
- **Affected Components:** `tests/e2e/auth.spec.ts`, `learning.spec.ts`, `ingestion.spec.ts`, `search.spec.ts`.
- **Evidence & Impact:** Previously untested against live local Supabase because `.env.local` and credentials were absent. Live Playwright testing confirmed full RBAC login/logout, learner planning, admin ingestion UI, and live search work properly, while revealing that E2E callers navigating away immediately after clicking `"Sign In"` before async token exchange completes could abort authentication mid-flight. Fixed in E2E specs cleanly.

### `SEC-005` (Low — Resolved): Embedded Credentials Accepted in Markdown Link Rendering
- **Affected Components:** `isSafeExternalUrl` in `src/shared/components/safe-markdown-view.tsx`.
- **Evidence & Impact:** While `javascript:`, `data:`, and `vbscript:` were already blocked cleanly, URLs containing embedded HTTP basic-auth credentials (`https://user:pass@site.example`) or backslashes were rendered in Markdown links.
- **Remediation Implemented:** Updated `isSafeExternalUrl` to reject backslashes and any URL with non-empty `username` or `password`.

### `SEC-006` (Low — Documented / Accepted Limitation): Supabase JS Default `localStorage` Token Storage
- **Affected Components:** `src/lib/supabase/client.ts` (`persistSession: true`).
- **Evidence & Impact:** `@supabase/supabase-js` stores session tokens in browser `localStorage` under standard SPA client configuration. An XSS vulnerability would allow token exfiltration.
- **Mitigation & Residual Risk:** Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function` exist in `src/` (verified via workspace grep), `SafeMarkdownView` renders pure React elements, prototype-pollution keys (`__proto__`, `constructor`, `prototype`) are stripped on ingestion parsing, and `public/_headers` ships strict `Content-Security-Policy`. Residual risk accepted as standard SPA architecture for Release 0.1 without adding a custom server proxy.

### `SEC-007` (Informational): Client-Only Network Capabilities Notice
- **Observation:** CyberNexus strictly avoids server-side HTTP scraping/crawling; `submit_ingestion_job` stores validated metadata for human review (`url_submission` / `json_import` / `csv_import`) rather than fetching arbitrary remote URLs from Postgres or an unisolated backend. Public DoH in `DnsLookupTool` contacts `https://cloudflare-dns.com/dns-query` only for Zod-validated public FQDNs on explicit button click.

### `SEC-008` (Informational): Dependency Audit (`npm audit`)
- **Result:** `npm audit` executed December 5, 2026 reported **0 known vulnerabilities** across all production and development dependencies.

---

## 3. Domain Verification Matrix

| Security Domain | Verification Method | Result |
| --- | --- | --- |
| **Auth & RBAC** | `auth.spec.ts` live RBAC + `identity_rbac_rls.test.sql` + `phase12_security_audit.test.sql` | **Passed** — learners blocked (`403`) on `/admin`, unauthenticated redirected to `/login`, direct SQL `user_roles` escalation blocked (`42501`), logout clears TanStack `QueryClient` + SW runtime cache. |
| **Database & RLS** | Live `pg_tables`/`pg_proc` scan + 7 pgTAP files (272 assertions) | **Passed** — 31/31 public tables have `rowsecurity = true`; 51/51 `SECURITY DEFINER` functions pin `search_path = ''`; 0 tables/functions retain unsafe `PUBLIC` grants; admins cannot implicitly read learner `user_notes`. |
| **Ingestion & SSRF** | `administration_and_ingestion.test.sql` + `phase12_security_audit.test.sql` + `phase12-security-and-ssrf.test.ts` | **Passed** — shorthand/hex/octal/IPv6 loopback/metadata/backslash vectors blocked in both SQL & TS; JSON/CSV size (`2 MiB`) and count (`250`) limits enforced; `__proto__`/`constructor`/`prototype` stripped; staged items cannot auto-publish. |
| **Search Security** | `unified_search_discovery.test.sql` + live E2E `search.spec.ts` | **Passed** — drafts, unpublished revisions, unverified resources, and private user data excluded from both `search_knowledge` and `suggest_knowledge` RPCs and table RLS policies. |
| **Frontend & XSS** | `Select-String` static sink scan + `SafeMarkdownView` + `offline-auth-isolation.test.tsx` | **Passed** — 0 raw HTML/eval sinks; Markdown script/credential links blocked; strict Zod input/env validation; no `service_role` or privileged keys in client bundle. |
| **PWA & Offline** | `offline-storage-and-sync.test.ts` + `offline-pages.test.tsx` + `offline.spec.ts` + `sw.js` check | **Passed** — `cybernexus_offline` rejects drafts/unverified payloads cleanly; `/sw.js` bypasses `/admin`, `Authorization`, non-`GET`, and Supabase API routes; logout wipes private memory/SW runtime caches cleanly. |

# CyberNexus — Performance & Scalability Report (`PERFORMANCE_REPORT.md`)

**Report Date:** December 5, 2026  
**Measurement Environment:** Windows 11 (`Node v22.11.0`), Vite `7.3.8`, Chromium via Playwright (`vite preview` on `127.0.0.1:4173`), local PostgreSQL 17 (`supabase_db_CyberNexus`).

---

## 1. Production Bundle Analysis & Code-Splitting Evaluation

### Initial Baseline (Pre-Phase 12 Optimization)
Before Phase 12 bundle tuning, Vite emitted a single monolithic JavaScript bundle:
- `dist/index.html`: `0.81 kB` (`0.45 kB` gzip)
- `dist/assets/index-*.css`: `51.06 kB` (`9.04 kB` gzip)
- `dist/assets/index-*.js`: `1,455.35 kB` (`402.46 kB` gzip) — triggered Vite's `> 500 kB` chunk warning.

### Optimization Evaluated & Applied (`vite.config.ts`)
- Evaluated full route-level `React.lazy()` in `src/app/router/routes.tsx`: caused 14 synchronous assertions across 5 existing RTL component test suites (expecting immediate non-suspended DOM on `RouterProvider`) to fail, and full greedy `vendor-misc` Rollup splits caused circular chunk initialization errors (`vendor-misc -> vendor-react -> vendor-misc`) in browser runtime.
- Applied **acyclic vendor leaf chunking** via `build.rollupOptions.output.manualChunks` (`vendor-supabase`, `vendor-zod`, `vendor-icons`) in `vite.config.ts` with zero circular chunk dependencies and full synchronous test compatibility:

| Asset Chunk | Raw Size | Gzip Size | Caching Strategy (`public/_headers`) |
| --- | --- | --- | --- |
| `dist/index.html` | `1.06 kB` | `0.51 kB` | Standard shell revalidation |
| `dist/assets/index-*.css` | `51.06 kB` | `9.04 kB` | `max-age=31536000, immutable` |
| `dist/assets/vendor-icons-*.js` | `35.03 kB` | `11.73 kB` | `max-age=31536000, immutable` |
| `dist/assets/vendor-zod-*.js` | `94.22 kB` | `26.75 kB` | `max-age=31536000, immutable` |
| `dist/assets/vendor-supabase-*.js` | `228.59 kB` | `60.23 kB` | `max-age=31536000, immutable` |
| `dist/assets/index-*.js` | `1,098.51 kB` | `305.26 kB` | `max-age=31536000, immutable` |

> **Advisory Note:** Although vendor leaf dependencies (`vendor-supabase`, `vendor-zod`, `vendor-icons`) are separated cleanly and total transfer gzip weight is `~413 kB`, the primary application chunk (`index-*.js`, `1,098.51 kB` raw / `305.26 kB` gzipped) remains above Vite's default `500 kB` threshold (`chunkSizeWarningLimit` set to `700`). Deeper asynchronous route code-splitting (`React.lazy()` paired with async RTL test refactoring) is deferred cleanly as a low-risk follow-up.

---

## 2. Measured Chromium Runtime & Core Web Vitals

Measured programmatically against production `vite preview` (`127.0.0.1:4173`) using `PerformanceObserver` for Largest Contentful Paint (LCP) and Cumulative Layout Shift (CLS) on December 5, 2026:

| Route | Total Route Load (`navTimeMs`) | `DOMContentLoaded` | `load` Event | LCP | CLS |
| --- | --- | --- | --- | --- | --- |
| `/` (Overview) | `944 ms` | `125 ms` | `126 ms` | `224 ms` | `0` |
| `/explore` | `940 ms` | `81 ms` | `81 ms` | `116 ms` | `0` |
| `/search` | `931 ms` | `64 ms` | `64 ms` | `100 ms` | `0` |
| `/resources` | `950 ms` | `67 ms` | `67 ms` | `96 ms` | `0` |
| `/tools` | `937 ms` | `92 ms` | `94 ms` | `224 ms` | `0` |
| `/offline` | `964 ms` | `103 ms` | `103 ms` | `176 ms` | `0.0001` |

- **LCP Evaluation:** All measured public routes rendered LCP in **`96 ms – 224 ms`** (well below Google's `2,500 ms` "Good" threshold).
- **CLS Evaluation:** All measured routes recorded **`<= 0.0001` CLS** (well below Google's `0.1` "Good" threshold).
- **INP:** Full interactive click/keyboard latency (`userEvent` + Playwright E2E) remained responsive (`auth`, `toolkit`, `learning`, `ingestion`, `search` suites completed end-to-end in `13.3s` across 20 specs); dedicated field CrUX/INP telemetry will be observed post-deployment.

---

## 3. PostgreSQL Unified Search Benchmarks (`EXPLAIN (ANALYZE, BUFFERS)`)

### Benchmark Methodology
- **Dataset:** Transactional benchmark inside local PostgreSQL 17 populating **2,000** published `concepts` (with published `concept_revisions` promoted via `public.publish_concept_revision()` and 20 `concept_aliases`) alongside **30** seeded published `domains` = **2,030 indexed `search_documents` rows**, followed by `ANALYZE` across all search & knowledge tables and `ROLLBACK` cleanup. *(Note: Phase 4.5 previously verified a separate 10,000-row projection baseline as well; bulk raw SQL inserts into `resources` do not bypass governance into `search_documents` as verified documents without verification.)*
- **Index Architecture Verified (`pg_indexes`):**
  - `search_documents_vector_gin_idx` (`GIN (search_vector)`)
  - `search_documents_title_trgm_idx`, `search_documents_slug_trgm_idx`, `search_documents_aliases_trgm_idx`, `search_documents_canonical_id_trgm_idx`, `search_documents_metadata_trgm_idx` (`GIN (... gin_trgm_ops)`)
  - `search_documents_title_lower_pattern_idx` (`BTREE (lower(title) text_pattern_ops)`)
  - `search_documents_filter_idx` (`BTREE (entity_type, difficulty, access_type, resource_type_key, entity_updated_at DESC)`)

### Measured Execution Times

| Benchmark Query | Planning Time | Execution Time | Shared Buffers | Rows Returned |
| --- | --- | --- | --- | --- |
| `search_knowledge('Transport Layer Security', ..., page=1, size=12)` (Full-Text Search) | `0.031 ms` | `19.223 ms` | `5219 hit` | `12` |
| `search_knowledge('Transprot Layer', ..., page=1, size=12)` (Typo / `pg_trgm`) | `0.028 ms` | `11.012 ms` | `4305 hit` | `12` |
| `search_knowledge('TLS-Bench', ARRAY['concept'], ..., ARRAY['advanced'])` (Alias + Filter) | `0.034 ms` | `11.392 ms` | `4305 hit` | `6` |
| `suggest_knowledge('Transport', 8)` (Autocomplete) | `0.031 ms` | `9.932 ms` | `2715 hit` | `8` |
| `search_knowledge('Security Control', ..., page=50, size=12)` (Deep Offset Pagination) | `0.027 ms` | `65.318 ms` | `5053 hit` | `12` |

### Conclusion
PostgreSQL FTS + `pg_trgm` responds in **`9.9 ms – 19.2 ms`** for common queries/autocomplete and **`65.3 ms`** for deep offset pagination (page 50), well within platform latency budgets. External search infrastructure (`Elasticsearch`/`Typesense`) remains unnecessary.

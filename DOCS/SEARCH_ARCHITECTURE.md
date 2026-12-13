# CyberNexus — Phase 4.5 Unified Search & Discovery Architecture

This document records the implemented architecture, database projection schema, relevance ranking model, safety guarantees, query-plan measurements, and provider abstraction for **Phase 4.5 — Unified Search and Discovery** (`supabase/migrations/20261204000100_unified_search_discovery.sql` and `src/modules/search/`).

---

## 1. Search Provider Abstraction (`src/modules/search/`)

To keep CyberNexus decoupled from SQL and RPC implementation details (`CONF-005`, `DD-04`, `SYSTEM_DESIGN.md` §11), all search consumers depend on the `SearchProvider` interface (`src/modules/search/types/search.types.ts`) via `getSearchProvider()` (`src/modules/search/services/searchService.ts`):

- **`id` / `label`**: Identifies the active provider (`"postgres-fts-trgm"` / `"PostgreSQL FTS & pg_trgm"`).
- **`search(input: SearchQuery): Promise<SearchResponse>`**: Validates queries and filters via Zod (`searchQuerySchema`), calls `public.search_knowledge(...)`, parses structured `domain_labels` and `aliases_list` JSON payloads defensively, and returns server-paginated results.
- **`suggest(query: string, limit?: number): Promise<SearchSuggestion[]>`**: Validates autocomplete queries (`suggestQuerySchema`, minimum 2 characters) and calls `public.suggest_knowledge(...)`.
- **`getFilterFacets(): Promise<SearchFilterFacets>`**: Queries `published` domains and active `resource_categories` for filter dropdowns without reaching into other feature modules' internal state.
- **`rebuildIndex(): Promise<number>`**: Optional administrative hook calling `public.rebuild_search_documents()` from `AdminDashboardPage` (`Search Index` tab).

### Swapping Providers in the Future

Calling `setSearchProvider(customProvider)` replaces the PostgreSQL implementation at runtime without altering `GlobalSearchInput`, `SearchPage`, `SearchResultCard`, `HighlightedSnippet`, or React Query hooks (`useSearchQueries.ts`). Dedicated future engines (such as external full-text/hybrid backends) can be adapted strictly behind this interface once formally approved.

---

## 2. Database Projection & Normalized Schema (`20261204000100_unified_search_discovery.sql`)

- **`extensions.pg_trgm` (`v1.6`)**: Installed inside PostgreSQL's `extensions` schema alongside existing extensions.
- **`public.search_documents`**: Rebuildable search projection table storing one row per discoverable published `domain`, published `concept` (with its active `published_revision_id` and non-secret metadata/aliases), or `verified` `resource`. Unique constraint on `(entity_type, entity_id)` prevents duplicate rows regardless of multi-domain memberships or multiple aliases.
- **`public.search_document_domains` (`CONF-005` Resolution)**: Normalized many-to-many join table `(search_document_id, domain_id)` referencing `search_documents(id)` and `domains(id)` (`ON DELETE CASCADE`) instead of a denormalized `UUID[]` column, preserving clean cascading updates and indexed domain filtering.
- **`public.search_ranking_config`**: Parameterized ranking weight table (`config_key = 'default'`), allowing administrators to tune boost constants cleanly without rewriting RPC SQL:
  - `exact_title_weight = 1000.0`
  - `exact_identifier_or_slug_weight = 900.0`
  - `exact_alias_weight = 850.0`
  - `title_prefix_weight = 450.0`
  - `title_substring_weight = 250.0`
  - `fts_weight = 120.0`
  - `trigram_title_weight = 90.0`
  - `trigram_alias_weight = 80.0`
  - `min_trigram_similarity = 0.25`
  - `recency_tiebreaker_weight = 1.0`

---

## 3. Weighting, Tokenization, Technical Queries & Indexing

`private.build_search_vector(...)` builds weighted `TSVECTOR` vectors combining both `'simple'` (to preserve technical identifiers, casing-normalized punctuation tokens, slugs, and acronyms) and `'english'` stemming:

- **Weight `A`**: Title + slug + `canonical_identifier` (`'simple'`), plus title (`'english'`).
- **Weight `B`**: Canonical aliases concatenated (`'simple'` + `'english'`).
- **Weight `C`**: Short summary + metadata text (resource author, publisher, category label, DOI, ISBN, repository key, domain names/slugs).
- **Weight `D`**: Markdown-stripped published body content (`private.strip_markdown_for_search`).

### Indexes

- `search_documents_vector_gin_idx`: `GIN (search_vector)` for weighted FTS (`@@`).
- `search_documents_title_trgm_idx`: `GIN (lower(title) extensions.gin_trgm_ops)`
- `search_documents_slug_trgm_idx`: `GIN (lower(slug) extensions.gin_trgm_ops)`
- `search_documents_canonical_id_trgm_idx`: `GIN (lower(canonical_identifier) extensions.gin_trgm_ops)`
- `search_documents_aliases_trgm_idx`: `GIN (lower(aliases_text) extensions.gin_trgm_ops)`
- `search_documents_metadata_trgm_idx`: `GIN (lower(metadata_text) extensions.gin_trgm_ops)`
- `search_documents_title_lower_pattern_idx`: B-tree `text_pattern_ops` for prefix queries.
- `search_documents_slug_lower_idx` & `search_documents_canonical_id_lower_idx`: B-tree exact lookups.
- `search_documents_filter_idx` & `search_document_domains_domain_idx`: Filtered sorting and domain facet joins.
- `concept_aliases_normalized_trgm_idx`: `GIN (normalized_alias extensions.gin_trgm_ops)` for alias substring/fuzzy resolution.

---

## 4. Synchronous Projection Maintenance & Visibility Security

- **Triggers (`AFTER INSERT OR UPDATE OR DELETE`)**: Attached to `domains`, `concepts`, `concept_domain_memberships`, `concept_aliases`, `resources`, and `concept_resources`, synchronously refreshing or deleting affected `search_documents` and `search_document_domains` entries cleanly inside the same transaction.
- **Draft & Unpublished Isolation**:
  - Draft/archived domains, draft/under-review/verified-unpublished/archived concepts, unverified/needs_review/broken/archived resources, and aliases or concept-resource links pointing to non-published concepts are excluded from `search_documents`.
  - Direct table grants on `search_documents` and `search_document_domains` are revoked from `PUBLIC, anon, authenticated` (`REVOKE ALL`), allowing reads strictly through visibility-checked `search_knowledge` and `suggest_knowledge` RPCs (`SECURITY INVOKER` with defense-in-depth `EXISTS` checks against canonical tables).
- **XSS-Safe Highlighting**: `ts_headline` emits explicit plain-text delimiter tags (`<<HL>>...<</HL>>`) after `private.sanitize_search_text(...)` strips any literal occurrences from source text. `parseHighlightedSegments` (`src/modules/search/utilities/snippetParser.ts`) and `HighlightedSnippet` render alternating React text nodes and `<mark>` elements with zero `dangerouslySetInnerHTML`.
- **SQL Injection & Technical Punctuation**: Queries pass exclusively as typed RPC parameters (`p_query TEXT`) and use `websearch_to_tsquery` / `plainto_tsquery` with escaped `LIKE` wildcards (`\`, `%`, `_`) plus local `statement_timeout = '3000ms'`, supporting `C++`, `C#`, `.NET`, `CVE-2026-9999`, `HTTP/2`, `../`, `--`, and `&&` safely.

---

## 5. Local PostgreSQL Query Plan & Benchmark Evidence (`EXPLAIN (ANALYZE, BUFFERS)`)

Measured locally on Docker PostgreSQL inside a rolled-back transaction populated with **10,030 active searchable documents** (30 seeded domains + 10,000 synthetic published concepts & revisions indexed through real governance triggers, followed by `ANALYZE`), after moving `ts_headline` post-`LIMIT` and indexing all `matched_doc_ids` branches:

- **Seeded 30-domain baseline (`search_knowledge('cryptography')`)**: **7.222 ms** (`Planning Time: 0.029 ms`, `shared hit=1661`).
- **10,030 docs — specific FTS (`'Symmetric Cryptography'`, filtered to concepts)**: **36.190 ms** (`shared hit=7726`).
- **10,030 docs — exact identifier (`'CVE-2026-9999'`)**: **24.312 ms** (`shared hit=6573`).
- **10,030 docs — typo-tolerant trigram (`'cryptograpy'`)**: **23.337 ms** (`shared hit=6574`).
- **10,030 docs — autocomplete (`suggest_knowledge('crypt', 8)`)**: **10.214 ms** (`shared hit=2437`).
- **10,030 docs — worst-case broad match (`'C++'` matching all 10,000 synthetic rows)**: **109.252 ms** (`shared hit=10887`).
- **GIN / Trigram `BitmapOr` verification (`enable_seqscan = off`)**: Confirmed PostgreSQL uses `BitmapOr` combining `Bitmap Index Scan` across `search_documents_title_trgm_idx`, `search_documents_slug_trgm_idx`, `search_documents_canonical_id_trgm_idx`, `search_documents_metadata_trgm_idx`, `search_documents_vector_gin_idx`, and trigram similarity (`21.571 ms` total for inner candidate selection).

All measured queries run well inside the PRD `< 500 ms` p95 target at 10,000 documents.

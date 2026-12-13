# CyberNexus — Phase 4.4 Resource Management Architecture & Security

This document records the implemented architecture, database schema, security controls, and deferred capabilities for **Phase 4.4 — Resource Management** (`supabase/migrations/20261203000300_resource_management.sql` and `src/modules/resources/`).

---

## 1. Resource Schema (`20261203000300_resource_management.sql`)

| Table | Purpose | Key Invariants |
| --- | --- | --- |
| `public.resource_categories` | Extensible controlled catalog of resource types (`official_documentation`, `book`, `research_paper`, `online_course`, `video_lecture`, `article_blog`, `tutorial`, `interactive_lab`, `repository`, `tool_reference`, `standard_specification`, `rfc_document`, `cve_reference`, `security_advisory`, `other`) | Allows adding new categories without table DDL changes; public read for `is_active = true`; writes restricted to `administrator`. |
| `public.resources` | Canonical external learning resource identity & filterable projection (`slug`, `url`, `canonical_url`, `resource_type_key`, `current_revision_id`, `publisher`, `author`, `difficulty`, `access_type`, `language`, `estimated_minutes`, `publication_date`, `source_updated_at`, `license`, `thumbnail_url`, `type_metadata`, `status`, verification summary columns) | New resources ALWAYS default to `unverified`; `url` & `thumbnail_url` constrained by `private.is_safe_external_url(...)`; unique indexes on `slug`, `canonical_url`, `normalized_doi`, `normalized_isbn`, and repository `normalized_repo_key`. |
| `public.resource_revisions` | Append-only metadata snapshot revisions (`revision_number`, `change_summary`, metadata copy) | Strictly immutable (`BEFORE UPDATE OR DELETE` trigger blocks mutations). |
| `public.concept_resources` | Many-to-many link to canonical `public.concepts` (`association_type`, `relevance_description`, `display_order`) | Composite primary key `(concept_id, resource_id)` prevents duplicates; deleting an association preserves the canonical resource. |
| `public.resource_verifications` | Append-only history of lifecycle/verification checks (`from_status`, `to_status`, `verification_method`, `checked_by`, `checked_at`, `verification_notes`, `http_status`, `check_outcome`, `next_review_at`) | Strictly immutable (`BEFORE UPDATE OR DELETE`); readable ONLY by `administrator`. |

---

## 2. Resource Types & Structured `type_metadata` Validation

To avoid cluttering `public.resources` with sparse nullable columns per media format while maintaining strict validation:

- Core attributes (`title`, `url`, `publisher`, `author`, `difficulty`, `access_type`, `language`, `estimated_minutes`, `publication_date`, `source_updated_at`, `license`) live on typed columns of `public.resources` and `public.resource_revisions`.
- Category-specific fields live in `type_metadata` (`JSONB` object constraint at PostgreSQL layer) and are validated per `resourceTypeKey` in `src/modules/resources/schemas/resource.schemas.ts` (`validateResourceTypeMetadata`):
  - `book`: `isbn`, `edition`, `series`, `page_count`
  - `research_paper`: `doi`, `venue`, `volume`, `issue`, `pages`, `arxiv_id`
  - `online_course`: `platform`, `instructor`, `duration_hours`, `certificate_available`
  - `repository`: `host`, `owner`, `repository_name`, `primary_language`, `default_branch`
  - `tool_reference`: SSRF-validated `official_website`, `documentation_url`, `installation_url`, `supported_platforms`
  - `standard_specification` / `rfc_document`: `issuing_organization`, `standard_identifier`, `version`
- Unverified optional metadata fields remain `null` or omitted rather than fabricated.

---

## 3. Concept & Domain Association Architecture

- `public.concept_resources` supports linking one canonical resource to multiple concepts across multiple knowledge domains with `association_type` (`primary_reference`, `supplemental`, `deep_dive`, `hands_on_lab`, `specification`, `tutorial`), `relevance_description`, and `display_order`.
- **Unpublished Concept Protection:** Learner/anonymous RLS (`concept_resources_select_public`) requires BOTH `concepts.status = 'published' AND concepts.published_revision_id IS NOT NULL` AND `resources.status = 'verified'`.
- Domain resource listings execute through `public.list_domain_resources(p_domain_id, ...)` (`SECURITY INVOKER` with database-side filters & pagination), joining only `published` domains, `published` concepts, and `verified` resources.
- When a published concept has zero verified resources attached, `ConceptResourcesSection` displays an explicit notice (`SRS FR-042`).

---

## 4. Verification Workflow, Transitions & Duplicate Detection

- **Lifecycle States:** `unverified`, `verified`, `needs_review`, `broken`, `archived`.
- **Creation Invariant:** `private.enforce_resource_invariants()` forces `status = 'unverified'` on every `INSERT` regardless of caller input.
- **Direct Status Bypass Protection:** Direct SQL updates to `public.resources.status` outside `public.verify_resource(...)` are rejected; verification columns are preserved during normal metadata edits.
- **URL-Change Invalidation:** Modifying `url` or `canonical_url` on a `verified` resource via `update_resource_metadata` automatically resets `status` to `needs_review`, appends a `url_change_invalidation` entry to `public.resource_verifications`, and emits `resource.url_changed` to `public.audit_events`.
- **Archival & Restoration:** Archived resources retain full metadata/verification history for administrators; restoring from `archived` transitions only to `needs_review` or `unverified` (never directly to `verified`).
- **Notes Requirement:** Transitioning to `verified`, `broken`, or `needs_review` requires non-empty `verification_notes`.
- **Duplicate Prevention & Review:**
  - Conservative URL normalization (`private.normalize_canonical_url` and TypeScript `normalizeCanonicalUrl`) lowercases scheme & host, strips default `:80`/`:443` ports and redundant non-root trailing slashes, drops known tracking parameters (`utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid`, `ref_src`), and preserves all identifying query parameters.
  - Database unique indexes enforce uniqueness on `canonical_url`, `normalized_doi`, `normalized_isbn`, and repository `normalized_repo_key`.
  - `public.find_resource_duplicate_candidates` surfaces potential duplicates (`exact_canonical_url`, `same_doi`, `same_isbn`, `same_repository`, `same_host_path`, `similar_title`) to administrators for explicit disposition (`log_resource_duplicate_resolution`), never auto-merging records by title similarity.

---

## 5. RLS Policies, Permissions & Auditability

- Table grants follow least privilege (`REVOKE ALL ON TABLE ... FROM PUBLIC, anon, authenticated` followed by explicit role grants).
- **Learners & Anonymous:** Read-only `SELECT` on active `resource_categories`, `verified` rows in `public.resources`, and `concept_resources` rows joining published concepts and verified resources. No write privileges; zero read access to `resource_revisions`, `resource_verifications`, or `find_resource_duplicate_candidates`.
- **Administrators:** Full lifecycle management through `create_resource`, `update_resource_metadata`, `verify_resource`, `find_resource_duplicate_candidates`, `log_resource_duplicate_resolution`, and `concept_resources` association management.
- **Audit Events:** All mutations emit structured non-secret metadata events (`resource.created`, `resource.updated`, `resource.url_changed`, `resource.verified`, `resource.flagged_broken`, `resource.needs_review`, `resource.archived`, `resource.restored`, `resource.duplicate_resolved`, `concept_resource.associated`, `concept_resource.removed`) into `public.audit_events`.

---

## 6. External URL Security & Deferred Capabilities

- **SSRF Validation Baseline:** Both TypeScript (`validateExternalResourceUrl`) and PostgreSQL (`private.is_safe_external_url`) enforce `http`/`https` schemes and reject embedded credentials (`user:pass@`), `localhost`/`.local`/`.internal`/single-label hosts, obfuscated numeric/hex/octal hosts, IPv4 loopback (`127.0.0.0/8`), private RFC1918 (`10/8`, `172.16/12`, `192.168/16`), CGNAT (`100.64/10`), link-local / cloud metadata (`169.254/16`), and IPv6 loopback/ULA/link-local/IPv4-mapped addresses.
- **Deferred Automated HTTP Probing:** No unrestricted server URL fetcher is exposed in Phase 4.4. Automated background HTTP link probing (with server-side DNS resolution checking, per-hop redirect validation, response byte caps, and timeouts) is deferred to a hardened Edge verification worker in a subsequent phase. All Phase 4.4 verification transitions are explicit manual administrator reviews (`verification_method = 'manual_admin_review'`) that never claim HTTP reachability unless explicitly recorded.
- **Deferred Ingestion Pipeline:** Bulk JSON/CSV/URL ingestion jobs (`ingestion_jobs`, `ingestion_artifacts`) and full-text/trigram resource search remain deferred per Phase 4.4 scope boundaries.

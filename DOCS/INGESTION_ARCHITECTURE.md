# CyberNexus — Administration & Content Ingestion Architecture

**Last updated:** December 4, 2026  
**Milestone:** Roadmap Phase 8 — Administration & Content Ingestion  
**Migration:** `supabase/migrations/20261204000300_administration_and_ingestion.sql`

---

## 1. Overview & Architectural Principles

The CyberNexus ingestion and administration subsystem provides a strictly controlled, provenance-aware pipeline for staging knowledge concepts and external learning resources before they enter canonical public tables:

1. **Zero Automatic Publication:** Every staged item—whether imported from JSON, CSV, controlled URL submission, manual entry, or external AI-assisted output (`ai_generated`)—starts in `submitted -> validating -> awaiting_review` (or `failed` on validation error). No item can reach canonical published state or public `search_documents` without explicit administrator approval and publication.
2. **Reuse of Existing Governance & Search:** Publication calls Phase 4.3 (`concepts`, `concept_revisions`, `create_concept_revision`, `transition_revision_status`, `publish_concept_revision`) and Phase 4.4 (`create_resource`, `verify_resource`, `concept_resources`) directly, triggering Phase 4.5 synchronous `search_documents` index updates automatically.
3. **Administrator-Only Boundaries (`CONF-002`):** Following SRS v1.0 baseline roles (`learner`, `administrator`), all ingestion tables and RPCs enforce administrator-only access via PostgreSQL RLS and `SECURITY DEFINER` role checks (`private.current_user_has_role('administrator')`).
4. **No Unrestricted Server-Side Fetching:** Per `SYSTEM_DESIGN.md` §10.4, URL ingestion validates destinations with `private.is_safe_external_url` and `validateExternalResourceUrl` (blocking loopback, RFC 1918 private subnets, cloud link-local `169.254.0.0/16`, ULA/link-local IPv6, and non-HTTP(S) schemes) while capturing metadata cleanly without arbitrary server-side HTTP scraping.

---

## 2. Database Schema & Invariants

### Tables

- `public.ingestion_jobs`: Tracks batch/submission provenance (`source_type` IN `manual | json_import | csv_import | url_submission | ai_generated`, `target_entity_type` IN `concept | resource | mixed`, file MIME/byte size <= 5 MiB, SHA-256 checksum, `submitted_url`, `ai_provider_label`, derived `status`, itemized counters).
- `public.ingestion_items`: Tracks per-row staged content (`raw_payload`, `normalized_payload`, `validation_status`, `validation_errors`, `duplicate_candidates`, `has_duplicates`, `workflow_status`, reviewer notes, and resulting `published_concept_id` / `published_revision_id` / `published_resource_id` / `publish_error`).
- `public.ingestion_job_events`: Append-only event timeline (`job_submitted`, `validation_completed`, `duplicate_detected`, `item_approved`, `item_rejected`, `item_published`, `item_failed`, `item_returned_to_review`, `job_archived`) protected by trigger against `UPDATE`/`DELETE`.

### Guards & RPCs

- `private.enforce_ingestion_item_guards()`: Rejects direct table writes outside approved ingestion RPCs (`app.in_ingestion_rpc = '1'`), blocks approving/publishing invalid records, and freezes finalized `published` items.
- `public.check_ingestion_duplicates(p_items)`: Checks canonical `concepts` (`slug`, `canonical_id`, `name`), `concept_aliases` (`normalized_alias`), `resources` (`canonical_url`, `slug`, `normalized_doi`, `normalized_isbn`, `normalized_repo_key`, `title`), plus within-batch duplicates across earlier rows.
- `public.submit_ingestion_job(...)`: Validates and stages `1..250` items with per-row error isolation (`awaiting_review` for valid items, `failed` for invalid items) and writes `audit_events`.
- `public.review_ingestion_items(...)`: Supports individual or batch `approved`, `rejected`, and `awaiting_review` transitions with review notes.
- `public.publish_ingestion_items(...)`: Processes each approved item inside a per-item exception subtransaction (`draft_only` -> canonical concept draft revision or `unverified` resource; `published` -> live published concept revision or `verified` resource) so one failing item never silently aborts valid siblings (`partial_success`).
- `public.get_admin_activity_summary()`: Computes live counts across published concepts, pending revisions, resource verification queues, and staged ingestion queues.

---

## 3. Frontend Module (`src/modules/ingestion/`)

- `schemas/ingestion.schemas.ts`: Zod validation schemas for staged concept/resource payloads, controlled URL submission, file extension/MIME/2 MiB limits, and workflow labels.
- `utilities/fileParsers.ts`: Prototype-pollution-safe JSON parser, RFC-4180 CSV parser (with formula-prefix neutralization), and Web Crypto SHA-256 digest computation.
- `utilities/duplicateDetector.ts`: Instant in-browser duplicate preview combined with server canonical checks.
- `services/ingestionService.ts` & `hooks/useIngestionQueries.ts`: Typed RPC service and TanStack Query hooks.
- `components/IngestionAdminPanel.tsx`: Integrated into `/admin` as the **Ingestion & Staging** tab alongside **AdminActivitySummaryBar** without duplicating existing `/admin` Domain, Concept, Resource, Governance, Search, or Audit tabs.
